-- ============================================================
-- Jira Cloud integration: configuration, mapping, links, audit
-- All tables are server-only (no authenticated grants or policies).
-- ============================================================

create table if not exists public.emis_jira_config (
  id text primary key default 'default',
  site_url text,
  account_email text,
  api_token text,
  webhook_secret text,
  default_project_key text,
  default_issue_type text not null default 'Task',
  sync_enabled boolean not null default false,
  status_map jsonb not null default '{"todo":"To Do","in_progress":"In Progress","pending_review":"In Review","done":"Done"}'::jsonb,
  last_test_at timestamptz,
  last_test_ok boolean,
  last_test_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint emis_jira_config_singleton check (id = 'default')
);

insert into public.emis_jira_config (id) values ('default') on conflict (id) do nothing;

create table if not exists public.emis_jira_department_map (
  department_code text primary key,
  project_key text not null,
  issue_type text not null default 'Task',
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.emis_jira_task_links (
  task_id uuid primary key references public.emis_staff_tasks(task_id) on delete cascade,
  jira_issue_id text,
  jira_issue_key text,
  jira_project_key text,
  sync_state text not null default 'pending'
    check (sync_state in ('pending','synced','failed','skipped')),
  retry_count integer not null default 0,
  next_retry_at timestamptz,
  last_error text,
  last_direction text,
  last_event_id text,
  last_synced_at timestamptz,
  remote_updated_at timestamptz,
  pushed_comment_ids text[] not null default '{}',
  pushed_attachment_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists emis_jira_task_links_issue_key
  on public.emis_jira_task_links (jira_issue_key) where jira_issue_key is not null;
create index if not exists emis_jira_task_links_queue
  on public.emis_jira_task_links (sync_state, next_retry_at);

create table if not exists public.emis_jira_sync_log (
  id uuid primary key default gen_random_uuid(),
  task_id uuid,
  direction text not null check (direction in ('outbound','inbound','bulk','config')),
  action text not null,
  status text not null check (status in ('ok','failed','skipped')),
  message text,
  event_id text,
  actor_staff_id text,
  created_at timestamptz not null default now()
);
create index if not exists emis_jira_sync_log_created
  on public.emis_jira_sync_log (created_at desc);

create table if not exists public.emis_jira_webhook_events (
  event_id text primary key,
  issue_key text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  status text not null default 'received',
  message text
);

alter table public.emis_jira_config enable row level security;
alter table public.emis_jira_department_map enable row level security;
alter table public.emis_jira_task_links enable row level security;
alter table public.emis_jira_sync_log enable row level security;
alter table public.emis_jira_webhook_events enable row level security;

revoke all on public.emis_jira_config from public, anon, authenticated;
revoke all on public.emis_jira_department_map from public, anon, authenticated;
revoke all on public.emis_jira_task_links from public, anon, authenticated;
revoke all on public.emis_jira_sync_log from public, anon, authenticated;
revoke all on public.emis_jira_webhook_events from public, anon, authenticated;

grant all on public.emis_jira_config to service_role;
grant all on public.emis_jira_department_map to service_role;
grant all on public.emis_jira_task_links to service_role;
grant all on public.emis_jira_sync_log to service_role;
grant all on public.emis_jira_webhook_events to service_role;

-- ------------------------------------------------------------
-- Outbound queue: any IMS task change is queued for Jira while
-- sync is enabled. Inbound webhook writes set a transaction flag
-- so they never re-queue (loop prevention).
-- ------------------------------------------------------------
create or replace function public.emis_jira_enqueue_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.emis_jira_config;
begin
  if coalesce(current_setting('emis.jira_inbound', true), '') = '1' then
    return new;
  end if;
  select * into cfg from public.emis_jira_config where id = 'default';
  if not found or not cfg.sync_enabled or coalesce(btrim(cfg.site_url), '') = '' then
    return new;
  end if;
  if tg_op = 'UPDATE' and
     (old.title, old.description, old.priority, old.progression, old.assigned_to_staff_id,
      old.due_date, old.start_date, old.department_code, old.comments, old.attachments)
     is not distinct from
     (new.title, new.description, new.priority, new.progression, new.assigned_to_staff_id,
      new.due_date, new.start_date, new.department_code, new.comments, new.attachments)
  then
    return new;
  end if;
  insert into public.emis_jira_task_links (task_id, sync_state, next_retry_at)
  values (new.task_id, 'pending', now())
  on conflict (task_id) do update
    set sync_state = 'pending', next_retry_at = now(), updated_at = now();
  return new;
end $$;

drop trigger if exists emis_jira_queue_task on public.emis_staff_tasks;
create trigger emis_jira_queue_task
  after insert or update of title, description, priority, progression, assigned_to_staff_id,
    due_date, start_date, department_code, comments, attachments
  on public.emis_staff_tasks
  for each row execute function public.emis_jira_enqueue_task();

revoke all on function public.emis_jira_enqueue_task() from public, anon, authenticated;

-- ------------------------------------------------------------
-- Worker support: atomically claim due queue rows.
-- ------------------------------------------------------------
create or replace function public.emis_jira_claim_pending(p_limit integer default 10)
returns table (task_id uuid, jira_issue_key text, retry_count integer)
language sql security definer set search_path = '' as $$
  with claimed as (
    select l.task_id
    from public.emis_jira_task_links l
    where l.sync_state in ('pending', 'failed')
      and (l.next_retry_at is null or l.next_retry_at <= now())
    order by l.updated_at
    limit greatest(1, least(50, coalesce(p_limit, 10)))
    for update skip locked
  ), bumped as (
    update public.emis_jira_task_links l
      set next_retry_at = now() + interval '2 minutes', updated_at = now()
      from claimed c
      where l.task_id = c.task_id
      returning l.task_id, l.jira_issue_key, l.retry_count
  )
  select * from bumped;
$$;

create or replace function public.emis_jira_mark_synced(
  p_task uuid, p_issue_id text, p_issue_key text, p_project text, p_event text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.emis_jira_task_links
    (task_id, jira_issue_id, jira_issue_key, jira_project_key, sync_state,
     last_direction, last_event_id, last_synced_at, last_error, retry_count, next_retry_at, updated_at)
  values
    (p_task, p_issue_id, p_issue_key, p_project, 'synced',
     'outbound', p_event, now(), null, 0, null, now())
  on conflict (task_id) do update set
    jira_issue_id = excluded.jira_issue_id,
    jira_issue_key = excluded.jira_issue_key,
    jira_project_key = excluded.jira_project_key,
    sync_state = 'synced',
    last_direction = 'outbound',
    last_event_id = excluded.last_event_id,
    last_synced_at = now(),
    last_error = null,
    retry_count = 0,
    next_retry_at = null,
    updated_at = now();
  update public.emis_staff_tasks
    set jira_key = p_issue_key
    where task_id = p_task and jira_key is distinct from p_issue_key;
end $$;

create or replace function public.emis_jira_mark_failed(
  p_task uuid, p_error text, p_max integer default 6
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.emis_jira_task_links
    set retry_count = retry_count + 1,
        last_error = left(coalesce(p_error, 'Unknown Jira error'), 1000),
        sync_state = case when retry_count + 1 >= greatest(1, coalesce(p_max, 6))
                          then 'failed' else 'pending' end,
        next_retry_at = now() + (interval '1 minute' * power(2, least(retry_count, 6))),
        updated_at = now()
    where task_id = p_task;
end $$;

-- ------------------------------------------------------------
-- Inbound apply: Jira -> IMS. Sets the loop-prevention flag.
-- ------------------------------------------------------------
create or replace function public.emis_jira_apply_inbound(
  p_issue_key text,
  p_fields jsonb,
  p_remote_updated timestamptz default null,
  p_event_id text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  link public.emis_jira_task_links;
  target uuid;
  assignee text := nullif(btrim(coalesce(p_fields->>'assignee_staff_id', '')), '');
  dept text;
  note text := nullif(btrim(coalesce(p_fields->>'comment', '')), '');
begin
  select * into link from public.emis_jira_task_links where jira_issue_key = p_issue_key;
  if not found then
    return null;
  end if;
  -- Ignore echoes of our own most recent push.
  if p_remote_updated is not null and link.last_synced_at is not null
     and p_remote_updated <= link.last_synced_at then
    return link.task_id;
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
    return null;
  end if;

  update public.emis_jira_task_links set
    last_direction = 'inbound',
    last_event_id = p_event_id,
    remote_updated_at = coalesce(p_remote_updated, now()),
    sync_state = 'synced',
    last_synced_at = now(),
    last_error = null,
    updated_at = now()
  where task_id = target;

  return target;
end $$;

revoke all on function public.emis_jira_claim_pending(integer) from public, anon, authenticated;
revoke all on function public.emis_jira_mark_synced(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.emis_jira_mark_failed(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.emis_jira_apply_inbound(text, jsonb, timestamptz, text) from public, anon, authenticated;

grant execute on function public.emis_jira_claim_pending(integer) to service_role;
grant execute on function public.emis_jira_mark_synced(uuid, text, text, text, text) to service_role;
grant execute on function public.emis_jira_mark_failed(uuid, text, integer) to service_role;
grant execute on function public.emis_jira_apply_inbound(text, jsonb, timestamptz, text) to service_role;

notify pgrst, 'reload schema';