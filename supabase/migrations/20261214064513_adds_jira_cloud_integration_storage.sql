create table if not exists public.emis_jira_config (
  id text primary key default 'default',
  site_url text,
  account_email text,
  api_token text,
  webhook_secret text,
  default_project_key text,
  default_issue_type text default 'Task',
  sync_enabled boolean not null default false,
  status_map jsonb not null default '{}'::jsonb,
  last_tested_at timestamptz,
  last_test_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.emis_jira_department_map (
  department_code text primary key references public.emis_departments(code) on delete cascade,
  project_key text not null,
  issue_type text not null default 'Task',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.emis_jira_task_links (
  task_id uuid primary key references public.emis_staff_tasks(task_id) on delete cascade,
  jira_issue_id text,
  jira_issue_key text unique,
  jira_project_key text,
  jira_status text,
  sync_state text not null default 'pending'
    check (sync_state in ('pending','synced','failed','skipped')),
  last_error text,
  attempts integer not null default 0,
  next_retry_at timestamptz,
  last_synced_at timestamptz,
  last_source text check (last_source is null or last_source in ('ims','jira')),
  synced_comment_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists emis_jira_links_state on public.emis_jira_task_links(sync_state, next_retry_at);

create table if not exists public.emis_jira_sync_events (
  event_id text primary key,
  task_id uuid,
  direction text not null check (direction in ('outbound','inbound')),
  action text not null,
  outcome text not null,
  message text,
  created_at timestamptz not null default now()
);
create index if not exists emis_jira_events_recent on public.emis_jira_sync_events(created_at desc);

create table if not exists public.emis_jira_outbox (
  id bigserial primary key,
  task_id uuid not null references public.emis_staff_tasks(task_id) on delete cascade,
  reason text not null default 'task_change',
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists emis_jira_outbox_pending on public.emis_jira_outbox(processed_at, created_at);

alter table public.emis_jira_config enable row level security;
alter table public.emis_jira_department_map enable row level security;
alter table public.emis_jira_task_links enable row level security;
alter table public.emis_jira_sync_events enable row level security;
alter table public.emis_jira_outbox enable row level security;

revoke all on public.emis_jira_config from public, anon, authenticated;
revoke all on public.emis_jira_department_map from public, anon, authenticated;
revoke all on public.emis_jira_task_links from public, anon, authenticated;
revoke all on public.emis_jira_sync_events from public, anon, authenticated;
revoke all on public.emis_jira_outbox from public, anon, authenticated;
grant all on public.emis_jira_config to service_role;
grant all on public.emis_jira_department_map to service_role;
grant all on public.emis_jira_task_links to service_role;
grant all on public.emis_jira_sync_events to service_role;
grant all on public.emis_jira_outbox to service_role;
grant usage, select on sequence public.emis_jira_outbox_id_seq to service_role;

create or replace function public.emis_jira_enqueue_task()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.emis_jira_outbox(task_id, reason)
  values (new.task_id, case when tg_op='INSERT' then 'created' else 'updated' end);
  return new;
end $$;
revoke all on function public.emis_jira_enqueue_task() from public, anon, authenticated;

drop trigger if exists emis_jira_task_changed on public.emis_staff_tasks;
create trigger emis_jira_task_changed
  after insert or update of title, description, progression, priority, due_date,
    start_date, assigned_to_staff_id, comments, department_code
  on public.emis_staff_tasks
  for each row execute function public.emis_jira_enqueue_task();