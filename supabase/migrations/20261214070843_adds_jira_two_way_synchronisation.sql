alter table public.emis_jira_config
  add column if not exists inbound_enabled boolean not null default true,
  add column if not exists webhook_last_event_at timestamptz,
  add column if not exists webhook_last_status text,
  add column if not exists webhook_last_message text,
  add column if not exists webhook_failures integer not null default 0;

alter table public.emis_jira_webhook_events
  add column if not exists payload jsonb,
  add column if not exists attempts integer not null default 0,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists emis_jira_webhook_retry
  on public.emis_jira_webhook_events (status, received_at)
  where status in ('failed', 'received');

create table if not exists public.emis_jira_user_map (
  staff_id text primary key references public.emis_staff(staff_id) on delete cascade,
  jira_account_id text,
  jira_email text,
  updated_at timestamptz not null default now()
);

create unique index if not exists emis_jira_user_map_account
  on public.emis_jira_user_map (jira_account_id)
  where jira_account_id is not null;

create index if not exists emis_jira_user_map_email
  on public.emis_jira_user_map (lower(jira_email))
  where jira_email is not null;

alter table public.emis_jira_user_map enable row level security;
revoke all on public.emis_jira_user_map from public, anon, authenticated;
grant all on public.emis_jira_user_map to service_role;

drop function if exists public.emis_jira_apply_inbound(text, jsonb, timestamptz, text);

create function public.emis_jira_apply_inbound(
  p_issue_key text,
  p_fields jsonb,
  p_remote_updated timestamptz default null,
  p_event_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  link public.emis_jira_task_links;
  target uuid;
  assignee text := nullif(btrim(coalesce(p_fields->>'assignee_staff_id', '')), '');
  dept text;
  note text := nullif(btrim(coalesce(p_fields->>'comment', '')), '');
  watermark timestamptz;
begin
  select * into link from public.emis_jira_task_links where jira_issue_key = p_issue_key;
  if not found then
    return jsonb_build_object('task_id', null, 'applied', false, 'reason', 'unmapped');
  end if;

  if p_event_id is not null and link.last_event_id = p_event_id then
    return jsonb_build_object('task_id', link.task_id, 'applied', false, 'reason', 'duplicate');
  end if;

  watermark := coalesce(link.remote_updated_at, link.last_synced_at);
  if p_remote_updated is not null and watermark is not null and p_remote_updated <= watermark then
    return jsonb_build_object('task_id', link.task_id, 'applied', false, 'reason', 'stale');
  end if;

  if assignee is not null then
    select s.department_code into dept
      from public.emis_staff s
      where s.staff_id = assignee and s.status = 'active';
    if not found then
      assignee := null;
      dept := null;
    end if;
  end if;

  perform set_config('emis.jira_inbound', '1', true);

  update public.emis_staff_tasks t set
    title = coalesce(nullif(btrim(p_fields->>'title'), ''), t.title),
    description = coalesce(p_fields->>'description', t.description),
    priority = coalesce(nullif(p_fields->>'priority', ''), t.priority),
    progression = coalesce(nullif(p_fields->>'progression', ''), t.progression),
    due_date = case when p_fields ? 'due_date'
                    then nullif(p_fields->>'due_date', '')::date else t.due_date end,
    start_date = case when p_fields ? 'start_date'
                      then nullif(p_fields->>'start_date', '')::date else t.start_date end,
    assigned_to_staff_id = coalesce(assignee, t.assigned_to_staff_id),
    staff_id = coalesce(assignee, t.staff_id),
    department_code = coalesce(dept, t.department_code),
    comments = case when note is null then t.comments else
      coalesce(t.comments, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', gen_random_uuid(),
        'author', 'Jira',
        'authorStaffId', null,
        'text', note,
        'kind', 'jira',
        'createdAt', clock_timestamp())) end,
    updated_at = now()
  where t.task_id = link.task_id
  returning t.task_id into target;

  if target is null then
    return jsonb_build_object('task_id', null, 'applied', false, 'reason', 'task_removed');
  end if;

  update public.emis_jira_task_links set
    last_direction = 'inbound',
    last_event_id = coalesce(p_event_id, last_event_id),
    remote_updated_at = coalesce(p_remote_updated, now()),
    sync_state = 'synced',
    last_synced_at = now(),
    last_error = null,
    updated_at = now()
  where task_id = target;

  return jsonb_build_object('task_id', target, 'applied', true, 'reason', 'applied');
end $function$;

revoke all on function public.emis_jira_apply_inbound(text, jsonb, timestamptz, text) from public, anon, authenticated;
grant execute on function public.emis_jira_apply_inbound(text, jsonb, timestamptz, text) to service_role;

notify pgrst, 'reload schema';