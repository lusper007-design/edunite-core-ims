create or replace function emis_task_access.allowed(
  operation text, owner_uid uuid, staff text, assignee text, dept text, creator text
) returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  me text:=public.emis_current_staff_id();
  target text:=coalesce(assignee,staff);
  my_dept text;
  target_dept text;
  personal boolean;
  authority boolean;
begin
  select s.department_code into my_dept from public.emis_staff s
    where s.staff_id=me and s.status='active';
  if not found then return false; end if;
  personal:=coalesce(target=me or (target is null and owner_uid=auth.uid()),false);

  if operation='insert' then
    -- The row's identity must come from the session; assignment cannot be forged.
    if (creator is not null and creator<>me)
      or (owner_uid is not null and owner_uid<>auth.uid())
      or (staff is not null and target is not null and staff<>target)
      or (target is null and owner_uid is null)
    then return false; end if;

    if target is null then return true; end if;

    select s.department_code into target_dept from public.emis_staff s
      where s.staff_id=target and s.status='active';
    if not found then return false; end if;

    if personal then
      return dept is null or dept='' or dept in (my_dept,target_dept);
    end if;
    -- A task may carry either the assigner's or the assignee's department label.
    if dept is not null and dept<>'' and dept not in (my_dept,target_dept) then
      return false;
    end if;
  elsif personal then
    return operation in ('read','update') or (operation='delete' and assignee is null);
  end if;

  if target is null then return false; end if;
  select s.department_code into target_dept from public.emis_staff s
    where s.staff_id=target and s.status='active';
  if not found then return false; end if;

  -- Executive authority covers the whole organisation.
  if exists(select 1 from public.emis_staff_role_assignments r
    where r.staff_id=me and r.is_active
      and lower(r.role_code) in ('executive_director','executive_lead','executive-dashboard')) then
    return true;
  end if;

  -- A configured reporting relationship makes the actor the assignee's supervisor.
  if exists(select 1 from public.emis_reporting_relationships a
    where a.reporter_staff_id=me and a.recipient_staff_id=target and a.is_active) then
    return true;
  end if;

  -- Any active leadership role whose configured scope covers the assignee's
  -- department. Pure self-service roles never grant authority over others.
  select exists(
    select 1 from public.emis_staff_role_assignments r
    where r.staff_id=me and r.is_active
      and lower(r.role_code) not in ('staff-dashboard','staff','employee','learner','applicant')
      and (r.scope_type='organization'
        or (r.scope_type='department' and coalesce(r.scope_id,'') in ('',target_dept)))
    union all
    select 1 from public.emis_access_grants g
    where g.staff_id=me and (g.expires_at is null or g.expires_at>now())
      and (g.scope_type='organization' or (g.scope_type='department' and g.scope_id=target_dept))
      and (g.permission='work.assign'
        or (operation in ('read','update') and g.permission='work.review')
        or (g.scope_type='organization' and g.permission='system.super_admin.access'))
  ) into authority;
  if authority then return true; end if;

  -- Whoever issued the work keeps access to it.
  if creator=me and operation in ('read','update') then return true; end if;
  return false;
end $$;
revoke all on function emis_task_access.allowed(text,uuid,text,text,text,text) from public,anon;
grant execute on function emis_task_access.allowed(text,uuid,text,text,text,text) to authenticated;
notify pgrst,'reload schema';