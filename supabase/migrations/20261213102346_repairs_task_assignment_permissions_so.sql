-- Repair task access so authorised assignment works from every dashboard.
-- Fixed: (1) a supplied owner had to equal the caller's auth uid, so a task
-- created for another person was rejected; (2) authority was recognised only
-- through a short role-code list, so most configured dashboards could not
-- assign; (3) department scope was compared to the caller's department only,
-- so executives and coordinators could not delegate across departments.
create or replace function emis_task_access.allowed(
  operation text, owner_uid uuid, staff text, assignee text, dept text, creator text
) returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  me text:=public.emis_current_staff_id();
  target text:=coalesce(assignee,staff);
  my_dept text;
  my_dash text;
  target_dept text;
  personal boolean;
  executive boolean;
  orgwide boolean;
  related boolean;
  scoped boolean;
  granted boolean;
begin
  select s.department_code, lower(coalesce(s.dashboard_key,'')) into my_dept, my_dash
    from public.emis_staff s where s.staff_id=me and s.status='active';
  if not found then return false; end if;
  personal:=coalesce(target=me or (target is null and owner_uid=auth.uid()),false);

  if operation='insert' then
    -- The creator must be the session actor; an omitted value falls back to the
    -- column default, which is also the session actor.
    if (creator is not null and creator<>me) or target is null
      or (staff is not null and staff<>target) then return false; end if;
    select s.department_code into target_dept
      from public.emis_staff s where s.staff_id=target and s.status='active';
    if not found then return false; end if;
    -- A supplied owner must belong to the assignee, never to an unrelated user.
    if owner_uid is not null and not exists(
      select 1 from public.emis_staff_auth_bindings b
      where b.staff_id=target and b.auth_user_id=owner_uid and b.is_active
    ) then return false; end if;
    if personal and assignee is null and dept is null then return true; end if;
    if personal then return true; end if;
  elsif personal then
    return operation in ('read','update') or (operation='delete' and assignee is null);
  end if;

  select s.department_code into target_dept
    from public.emis_staff s where s.staff_id=target and s.status='active';
  if not found then return false; end if;

  executive:=my_dash in ('executive-dashboard','super_admin','superadmin')
    or exists(
      select 1 from public.emis_staff_role_assignments r
      where r.staff_id=me and r.is_active
        and (lower(r.role_code) in ('executive_director','executive_lead','executive-dashboard','coo')
          or (r.scope_type='organization' and lower(r.role_code) in ('super_admin','system_admin')))
    );

  orgwide:=executive
    or my_dash in ('hr-module','personal_assistant','give_hope_operations','operations_lead','super_admin')
    or exists(
      select 1 from public.emis_staff_role_assignments r
      where r.staff_id=me and r.is_active
        and lower(r.role_code) in ('super_admin','system_admin','coo','hr_lead','operations_lead',
          'personal_assistant','management_finance','finance_overview_review')
    );

  related:=exists(
    select 1 from public.emis_reporting_relationships a
    where a.reporter_staff_id=me and a.recipient_staff_id=target and a.is_active
  );

  scoped:=my_dash in ('enterprise_lead','enterprise_overview','farm_stew_national_overview',
      'regional_field_trainer','recruitment_ict_marketing_overview','finance_processing','finance-lead',
      'vlc_lead','vlc_overview','meal_lead','meal_overview','operations_lead')
    or exists(
      select 1 from public.emis_staff_role_assignments r
      where r.staff_id=me and r.is_active
        and lower(r.role_code) not in ('staff-dashboard','staff','employee','learner','applicant')
        and (r.scope_type='organization'
          or (r.scope_type='department'
            and upper(coalesce(r.scope_id,'')) in
              (upper(coalesce(target_dept,'')), upper(coalesce(my_dept,'')))))
    );

  granted:=exists(
    select 1 from public.emis_access_grants g
    where g.staff_id=me and (g.expires_at is null or g.expires_at>now())
      and (g.scope_type='organization'
        or (g.scope_type='department' and upper(coalesce(g.scope_id,'')) in
              (upper(coalesce(target_dept,'')), upper(coalesce(my_dept,'')))))
      and (g.permission='work.assign'
        or (operation in ('read','update') and g.permission='work.review')
        or (g.scope_type='organization' and g.permission='system.super_admin.access'))
  );

  return executive or orgwide or related or scoped or granted;
end $$;

revoke all on function emis_task_access.allowed(text,uuid,text,text,text,text) from public,anon;
grant execute on function emis_task_access.allowed(text,uuid,text,text,text,text) to authenticated;

grant select, insert, update, delete on public.emis_staff_tasks to authenticated;
grant all on public.emis_staff_tasks to service_role;

notify pgrst,'reload schema';