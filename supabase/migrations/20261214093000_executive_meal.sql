-- Add missing collector assignments without resetting existing forms.
alter table public.meal_data_forms add column if not exists assigned_collector_ids text[] not null default '{}';

-- Retain locally configured workflow states while permitting all invoice steps.
do $$
declare old_rule text;
begin
  select pg_get_expr(conbin,conrelid) into old_rule from pg_constraint
  where conrelid='public.emis_cross_dept_requests'::regclass
    and conname='emis_cross_dept_requests_status_check' and contype='c';
  if old_rule is null then
    old_rule := $rule$status in ('Draft','Submitted','Under Review','Under CFO Review','CFO Reviewed',
      'Returned for Correction','Resubmitted','Forwarded to Executive Director','Approved',
      'Approved by Executive Director','Rejected','Returned by Executive Director','In Progress',
      'Completed','Verified','Assigned','Cancelled','Closed','ED Approved','Staff Recommended',
      'Admin Recommended','Management Recommended')$rule$;
  end if;
  if not (old_rule like '%Invoice Requested%' and old_rule like '%Invoice Submitted%'
    and old_rule like '%Invoice Received%' and old_rule like '%Rejected by Executive Director%') then
    alter table public.emis_cross_dept_requests drop constraint if exists emis_cross_dept_requests_status_check;
    execute format($sql$alter table public.emis_cross_dept_requests add constraint emis_cross_dept_requests_status_check
      check ((%s) or status in ('Rejected by Executive Director','Invoice Requested','Invoice Submitted','Invoice Received'))$sql$,old_rule);
  end if;
end $$;

-- A director can delegate work and review it but cannot be a staff task recipient.
create or replace function public.emis_executive_task_exclusions() returns text[]
language sql stable security definer set search_path='' as $$
 select array(select s.staff_id from public.emis_staff s where
   lower(trim(s.position)) in ('executive director','executive lead','ceo','chief executive officer')
   or lower(to_jsonb(s)->>'dashboard_key') in ('exec-overview','executive-dashboard','executive_director','executive_lead')
   or exists(select 1 from public.emis_staff_role_assignments a where a.staff_id=s.staff_id
     and coalesce((to_jsonb(a)->>'is_active')::boolean,true)
     and lower(a.role_code) in ('executive_director','executive_lead','executive-dashboard','exec-overview')))
$$;
revoke all on function public.emis_executive_task_exclusions() from public,anon;
grant execute on function public.emis_executive_task_exclusions() to authenticated;

create or replace function public.emis_check_task_recipient() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  excluded text[]:=public.emis_executive_task_exclusions();
  target text:=new.assigned_to_staff_id;
begin
  if tg_table_name='emis_staff_tasks' then
    target:=coalesce(target,new.staff_id);
    if target is null then
      select b.staff_id into target from public.emis_staff_auth_bindings b
      where b.auth_user_id=new.user_id and b.is_active limit 1;
    end if;
  end if;
  if target=any(excluded) then
    raise exception 'Choose a non-executive assignee.' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function public.emis_check_task_recipient() from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['emis_staff_tasks','emis_executive_actions','emis_executive_decisions'] loop
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name=t and column_name='assigned_to_staff_id') then
    execute format('drop trigger if exists zz_check_recipient on public.%I',t);
    execute format('create trigger zz_check_recipient before insert or update of assigned_to_staff_id%s on public.%I for each row execute function public.emis_check_task_recipient()',
      case when t='emis_staff_tasks' then ', staff_id, user_id' else '' end,t);
  end if;
 end loop;
end $$;
notify pgrst,'reload schema';
