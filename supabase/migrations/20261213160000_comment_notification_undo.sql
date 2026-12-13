-- Dismissals affect the recipient's list only. Keep underlying workflow records intact.
alter table public.emis_notifications add column if not exists dismissed_batch uuid;
drop policy if exists notification_visible on public.emis_notifications;
create policy notification_visible on public.emis_notifications as restrictive
  for select to authenticated using (dismissed_batch is null);

create or replace function public.emis_notification_action(p_action text, p_id uuid default null, p_before timestamptz default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor text:=public.emis_current_staff_id();
  batch uuid:=gen_random_uuid();
begin
  if not exists(select from public.emis_staff where staff_id=actor and status='active') then raise exception 'Active account required' using errcode='42501'; end if;
  if p_action='undo' and p_id is not null then
    update public.emis_notifications set dismissed_batch=null
      where recipient_staff_id=actor and dismissed_batch=p_id;
  elsif (p_action='dismiss' and p_id is not null) or (p_action='clear' and p_before is not null) then
    update public.emis_notifications set dismissed_batch=batch
      where recipient_staff_id=actor and dismissed_batch is null and
        ((p_action='dismiss' and notification_id=p_id)
         or (p_action='clear' and created_at<=least(p_before,now())));
  else
    raise exception 'Invalid notification action';
  end if;
  if not found then return null; end if;
  return batch;
end $$;
revoke all on function public.emis_notification_action(text,uuid,timestamptz) from public,anon;
grant execute on function public.emis_notification_action(text,uuid,timestamptz) to authenticated;

-- Existing review clients append feedback with a status change. Reject attempts to
-- overwrite another comment or to resurrect a stale copy of the whole discussion.
create or replace function emis_task_access.protect_comments() returns trigger
language plpgsql set search_path='' as $$
declare
  prior jsonb:='[]';
  item jsonb;
begin
  if current_user<>'authenticated' then return new; end if;
  if tg_op='UPDATE' then prior:=coalesce(old.comments,'[]'); end if;
  if coalesce(new.comments,'[]')=prior then return new; end if;
  item:=new.comments->-1;
  if tg_op='INSERT' or jsonb_typeof(item) is distinct from 'object'
    or (new.comments - (-1)) is distinct from prior
    or old.progression<>'pending_review' or new.progression<>'in_progress'
    or old.assigned_to_staff_id=public.emis_current_staff_id()
  then raise exception 'Use task comment controls' using errcode='42501'; end if;
  new.comments:=prior || jsonb_build_array(item || jsonb_build_object(
     'id',gen_random_uuid(),'authorStaffId',public.emis_current_staff_id(),'kind','review','createdAt',now()));
  return new;
end $$;
drop trigger if exists protect_task_comments on public.emis_staff_tasks;
create trigger protect_task_comments before insert or update of comments on public.emis_staff_tasks
  for each row execute function emis_task_access.protect_comments();

-- Only a short-lived receipt is retained. The browser supplies the unmodified
-- deleted comment for undo, so the database need not retain its text in trash.
create table if not exists emis_task_access.comment_undo (
  receipt uuid primary key, task_id uuid not null references public.emis_staff_tasks on delete cascade,
  owner_id text not null, fingerprint bytea not null, expires_at timestamptz not null
);
create index if not exists comment_undo_expiry on emis_task_access.comment_undo(expires_at);
alter table emis_task_access.comment_undo enable row level security;
revoke all on emis_task_access.comment_undo from public,anon,authenticated;

create or replace function public.emis_task_comment(p_task uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor text:=public.emis_current_staff_id();
  task public.emis_staff_tasks;
  items jsonb;
  item jsonb;
  receipt uuid;
  author_name text;
begin
  select * into task from public.emis_staff_tasks where task_id=p_task for update;
  if not found or actor is null or not emis_task_access.allowed('update',task.user_id,
    task.staff_id,task.assigned_to_staff_id,task.department_code,task.created_by_staff_id)
  then raise exception 'Task unavailable' using errcode='42501'; end if;
  items:=coalesce(task.comments,'[]');
  if p_action='post' then
    if length(btrim(coalesce(p_data->>'text',''))) not between 1 and 8000 then
      raise exception 'Enter a comment of up to 8000 characters';
    end if;
    select full_name into author_name from public.emis_staff where staff_id=actor;
    item:=jsonb_build_object('id',gen_random_uuid(),'author',author_name,'authorStaffId',actor,
      'text',btrim(p_data->>'text'),'createdAt',clock_timestamp());
    items:=items || jsonb_build_array(item);
  elsif p_action='delete' then
    select value into strict item from jsonb_array_elements(items)
      where value->>'id'=p_data->>'id' and value->>'authorStaffId'=actor
        and coalesce(value->>'kind','')<>'review';
    select coalesce(jsonb_agg(value order by n),'[]') into items
      from jsonb_array_elements(items) with ordinality as t(value,n) where value<>item;
    delete from emis_task_access.comment_undo where expires_at<now();
    receipt:=gen_random_uuid();
    insert into emis_task_access.comment_undo values
      (receipt,p_task,actor,sha256(convert_to(item::text,'UTF8')),now()+interval '1 minute');
  elsif p_action='undo' then
    item:=p_data->'item';
    delete from emis_task_access.comment_undo where task_id=p_task and owner_id=actor
      and comment_undo.receipt=(p_data->>'receipt')::uuid and expires_at>now()
      and fingerprint=sha256(convert_to(item::text,'UTF8'));
    if not found then raise exception 'Undo unavailable' using errcode='42501'; end if;
    items:=items || jsonb_build_array(item);
  else raise exception 'Invalid comment action';
  end if;
  update public.emis_staff_tasks set comments=items,updated_at=now() where task_id=p_task;
  return jsonb_build_object('comments',items,'receipt',receipt,'item',item);
end $$;
revoke all on function public.emis_task_comment(uuid,text,jsonb) from public,anon;
grant execute on function public.emis_task_comment(uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
