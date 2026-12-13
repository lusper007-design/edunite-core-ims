-- Scope delegation to the recipient. Dashboard labels and job titles are
-- presentation settings, not authorization. Keep the existing RLS policies.
create or replace function emis_task_access.allowed(
  operation text, owner_uid uuid, staff text, assignee text, dept text, creator text
) returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  me text:=public.emis_current_staff_id();
  target text:=coalesce(assignee,staff);
  target_dept text;
  personal boolean;
begin
  if not exists(select from public.emis_staff s where s.staff_id=me and s.status='active')
    then return false; end if;
  personal:=coalesce(target=me or (target is null and owner_uid=auth.uid()),false);
  if operation<>'insert' and personal then
    return operation in ('read','update') or (operation='delete' and assignee is null);
  end if;

  select s.department_code into target_dept from public.emis_staff s
    where s.staff_id=target and s.status='active';
  if not found then return false; end if;
  if operation='insert' then
    if creator is distinct from me or (staff is not null and staff<>target)
      or (owner_uid is not null and not exists (
        select from public.emis_staff_auth_bindings b where b.staff_id=target
          and b.auth_user_id=owner_uid and b.is_active
      )) then return false; end if;
    if personal and assignee is null and dept is null then return true; end if;
    if dept is distinct from target_dept then return false; end if;
    if personal then return true; end if;
    if assignee is null then return false; end if;
  end if;
  if nullif(target_dept,'') is null or dept is distinct from target_dept then return false; end if;

  -- Direct supervisors receive operational reports from the assignee.
  -- HR routing by itself does not confer authority over personal tasks.
  if assignee is not null and operation in ('insert','read','update') and (
    exists(select from public.emis_departments d where d.code=target_dept
        and d.status='active' and d.lead_staff_id=me)
    or exists(select from public.emis_reporting_relationships rel
        where rel.reporter_staff_id=target and rel.recipient_staff_id=me
          and rel.category='operational' and rel.is_active)
  ) then return true; end if;

  return exists (
    select from public.emis_staff_role_assignments r
    where r.staff_id=me and r.is_active and (
      (lower(r.role_code) in ('executive_director','executive_lead','executive-dashboard')
        and (operation='insert' or (creator=me and operation in ('read','update'))))
      or ((r.scope_type='organization' or (r.scope_type='department' and
           coalesce(nullif(r.scope_id,''),(select department_code from public.emis_staff where staff_id=me))=target_dept))
        and (lower(r.role_code) in ('department_lead','team_lead','vlc_lead','meal_lead',
          'finance_lead','finance-lead','hr_lead','operations_lead','coo','super_admin',
          'system_admin','enterprise_lead','farm_stew_national_overview')
          or (lower(r.role_code)='vlc_overview' and upper(target_dept) in ('VLC','VLCD'))
          or (lower(r.role_code) in ('finance_overview_review','management_finance')
              and upper(target_dept) in ('FD','FINANCE'))))
    )
    union all
    select from public.emis_access_grants g where g.staff_id=me
      and (g.expires_at is null or g.expires_at>now())
      and (g.scope_type='organization' or (g.scope_type='department' and g.scope_id=target_dept))
      and (g.permission='work.assign' or (operation in ('read','update') and g.permission='work.review')
        or (g.scope_type='organization' and g.permission='system.super_admin.access'))
  );
end $$;
revoke all on function emis_task_access.allowed(text,uuid,text,text,text,text) from public,anon;
grant execute on function emis_task_access.allowed(text,uuid,text,text,text,text) to authenticated;

-- Legacy clients only supplied assigned_to_staff_id. Resolve missing fields
-- before RLS checks, without replacing an explicitly conflicting identity.
create or replace function emis_task_access.prepare_task() returns trigger
language plpgsql set search_path='' as $$
begin
  if current_user='authenticated' and new.assigned_to_staff_id is not null then
    new.staff_id:=coalesce(new.staff_id,new.assigned_to_staff_id);
    new.created_by_staff_id:=coalesce(new.created_by_staff_id,public.emis_current_staff_id());
    if new.created_by_staff_id is distinct from new.assigned_to_staff_id and new.progression<>'todo' then
      raise exception 'Assigned tasks must start in To Do' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists prepare_assigned_task on public.emis_staff_tasks;
create trigger prepare_assigned_task before insert on public.emis_staff_tasks
  for each row execute function emis_task_access.prepare_task();

-- Insert the alert in the task transaction. No client-supplied recipient,
-- no work_id (that FK belongs to emis_work_items), no alert for a no-op.
create or replace function emis_task_access.notify_progress() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  actor text:=public.emis_current_staff_id();
  assignee text:=new.assigned_to_staff_id;
  creator text:=new.created_by_staff_id;
  recipient text;
  actor_name text;
  kind text;
  detail text;
begin
  if assignee is null or actor is null then return new; end if;
  if tg_op='UPDATE' then
    if old.progression=new.progression then return new; end if;
    if actor=assignee then
      if old.progression='done' or (new.progression='done' and not exists (
        select from public.emis_operational_reports r where r.id=old.linked_report_id
          and new.linked_report_id=old.linked_report_id and r.author_staff_id=actor
          and r.status='reviewed' and r.reviewed_by<>actor
      )) then
        raise exception 'Only a reviewer can complete assigned work' using errcode='42501';
      end if;
      recipient:=creator;
      kind:='task_progress';
      detail:=case new.progression
        when 'in_progress' then 'In Progress'
        when 'pending_review' then 'Pending Review'
        when 'todo' then 'To Do'
        when 'done' then 'Done' end;
    else
      if old.progression<>'pending_review' or new.progression not in ('done','in_progress') then
        raise exception 'Only the assignee can move work before review' using errcode='42501';
      end if;
      recipient:=assignee;
      kind:='task_review';
      detail:=case new.progression when 'done' then 'Done'
        else 'In Progress — check the feedback' end;
    end if;
  else
    recipient:=assignee;
    kind:='task_assigned';
  end if;
  if recipient is null or recipient=actor then return new; end if;
  select full_name into actor_name from public.emis_staff where staff_id=actor;
  insert into public.emis_notifications
    (recipient_staff_id,actor_staff_id,notification_type,record_type,record_id,message)
  select recipient,actor,kind,'task',new.task_id::text,
    left(coalesce(actor_name,'A colleague'),100) ||
    case when kind='task_assigned' then ' assigned you “'||left(new.title,240)||'”.'
    else ' moved “'||left(new.title,240)||'” to '||detail||'.' end
  where exists (select from public.emis_staff s where s.staff_id=recipient and s.status='active');
  return new;
end $$;
revoke all on function emis_task_access.notify_progress() from public,anon,authenticated;
drop trigger if exists notify_assigned_task on public.emis_staff_tasks;
create trigger notify_assigned_task after insert or update of progression on public.emis_staff_tasks
  for each row execute function emis_task_access.notify_progress();

do $$
declare tbl text;
begin
  if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
    foreach tbl in array array['emis_staff_tasks','emis_notifications'] loop
      if not exists(select from pg_publication_tables where pubname='supabase_realtime'
          and schemaname='public' and tablename=tbl) then
        execute format('alter publication supabase_realtime add table public.%I',tbl);
      end if;
    end loop;
  end if;
end $$;
notify pgrst,'reload schema';
