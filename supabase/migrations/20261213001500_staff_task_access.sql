-- Keep personal ownership, delegated assignment and review separate. Existing rows
-- retain their original identifiers, including legacy assigned_to-only tasks.
alter table public.emis_staff_tasks enable row level security;
alter table public.emis_staff_tasks add column if not exists created_by_staff_id text;
alter table public.emis_staff_tasks alter column created_by_staff_id set default public.emis_current_staff_id();

create schema if not exists emis_task_access;
revoke all on schema emis_task_access from public, anon, authenticated;
grant usage on schema emis_task_access to authenticated;

-- Resolve the actor from the session. Never infer authority from job titles,
-- dashboard labels, caller-supplied ownership or a department prefix.
create or replace function emis_task_access.allowed(
  operation text, owner_uid uuid, staff text, assignee text, dept text, creator text
) returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  me text:=public.emis_current_staff_id();
  target text:=coalesce(assignee,staff);
  my_dept text;
  target_dept text;
  personal boolean;
  team boolean;
  executive boolean;
begin
  select s.department_code into my_dept from public.emis_staff s
  where s.staff_id=me and s.status='active';
  if not found then return false; end if;
  personal:=coalesce(target=me or (target is null and owner_uid=auth.uid()),false);

  if operation='insert' then
    if creator is distinct from me or target is null
      or (staff is not null and staff<>target)
      or (owner_uid is not null and (owner_uid<>auth.uid() or target<>me))
    then return false; end if;
    select s.department_code into target_dept from public.emis_staff s
      where s.staff_id=target and s.status='active';
    if not found then return false; end if;
    if personal and assignee is null and dept is null then return true; end if;
    if dept is distinct from target_dept then return false; end if;
    if personal then return true; end if;
  elsif personal then
    return operation in ('read','update') or (operation='delete' and assignee is null);
  end if;

  if nullif(dept,'') is null then return false; end if;
  select exists(select 1 from public.emis_staff_role_assignments r
    where r.staff_id=me and r.is_active and lower(r.role_code) in
      ('executive_director','executive_lead','executive-dashboard')) into executive;
  if executive and (operation='insert' or (operation='read' and creator=me)) then
    return true;
  end if;

  select exists(
    select 1 from public.emis_staff_role_assignments r
    where r.staff_id=me and r.is_active and my_dept=dept
      and (r.scope_type='organization' or (r.scope_type='department' and r.scope_id in ('',dept)))
      and (lower(r.role_code) in ('department_lead','team_lead','vlc_lead','meal_lead',
        'finance_lead','finance-lead','hr_lead','operations_lead','coo','super_admin',
        'system_admin','executive_director','executive_lead','executive-dashboard')
        or (lower(r.role_code)='vlc_overview' and upper(dept) in ('VLC','VLCD'))
        or (lower(r.role_code) in ('finance_overview_review','management_finance')
            and upper(dept) in ('FD','FINANCE')))
    union all
    select 1 from public.emis_access_grants g where g.staff_id=me
      and (g.expires_at is null or g.expires_at>now())
      and (g.scope_type='organization' or (g.scope_type='department' and g.scope_id=dept))
      and (g.permission='work.assign' or (operation in ('read','update') and g.permission='work.review')
        or (g.scope_type='organization' and g.permission='system.super_admin.access'))
  ) into team;
  return team;
end $$;
revoke all on function emis_task_access.allowed(text,uuid,text,text,text,text) from public,anon;
grant execute on function emis_task_access.allowed(text,uuid,text,text,text,text) to authenticated;

-- A status or comment edit cannot redirect a task or change who owns it.
create or replace function emis_task_access.freeze_assignment() returns trigger
language plpgsql set search_path='' as $$
begin
  if current_user='authenticated' and
    (old.user_id,old.staff_id,old.assigned_to_staff_id,old.department_code,old.created_by_staff_id)
    is distinct from
    (new.user_id,new.staff_id,new.assigned_to_staff_id,new.department_code,new.created_by_staff_id)
  then raise exception 'Task assignment cannot be changed by an edit' using errcode='42501';
  end if;
  return new;
end $$;
drop trigger if exists protect_task_assignment on public.emis_staff_tasks;
create trigger protect_task_assignment before update on public.emis_staff_tasks
  for each row execute function emis_task_access.freeze_assignment();

drop policy if exists "Users can insert own tasks" on public.emis_staff_tasks;
drop policy if exists "Users can read own tasks" on public.emis_staff_tasks;
drop policy if exists "Users can update own tasks" on public.emis_staff_tasks;
drop policy if exists "Users can delete own tasks" on public.emis_staff_tasks;
drop policy if exists "Department leads insert department tasks" on public.emis_staff_tasks;
drop policy if exists "Department leads read department tasks" on public.emis_staff_tasks;
drop policy if exists "Department leads update department tasks" on public.emis_staff_tasks;
drop policy if exists "Department leads delete department tasks" on public.emis_staff_tasks;

drop policy if exists task_insert on public.emis_staff_tasks;
create policy task_insert on public.emis_staff_tasks for insert to authenticated with check
 (emis_task_access.allowed('insert',user_id,staff_id,assigned_to_staff_id,department_code,created_by_staff_id));
drop policy if exists task_read on public.emis_staff_tasks;
create policy task_read on public.emis_staff_tasks for select to authenticated using
 (emis_task_access.allowed('read',user_id,staff_id,assigned_to_staff_id,department_code,created_by_staff_id));
drop policy if exists task_update on public.emis_staff_tasks;
create policy task_update on public.emis_staff_tasks for update to authenticated using
 (emis_task_access.allowed('update',user_id,staff_id,assigned_to_staff_id,department_code,created_by_staff_id))
 with check (emis_task_access.allowed('update',user_id,staff_id,assigned_to_staff_id,department_code,created_by_staff_id));
drop policy if exists task_delete on public.emis_staff_tasks;
create policy task_delete on public.emis_staff_tasks for delete to authenticated using
 (emis_task_access.allowed('delete',user_id,staff_id,assigned_to_staff_id,department_code,created_by_staff_id));
notify pgrst,'reload schema';
