create table if not exists public.emis_assistant_chats (
  id uuid primary key default gen_random_uuid(),
  staff_id text not null default public.emis_current_staff_id()
    references public.emis_staff(staff_id) on delete cascade,
  title text not null default 'New chat' check (length(title) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists emis_assistant_chats_owner
  on public.emis_assistant_chats(staff_id, updated_at desc);

create table if not exists public.emis_assistant_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.emis_assistant_chats(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  body text not null check (length(body) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index if not exists emis_assistant_messages_chat
  on public.emis_assistant_messages(chat_id, created_at);

grant select, insert, update, delete on public.emis_assistant_chats to authenticated;
grant select, insert, update, delete on public.emis_assistant_messages to authenticated;
grant all on public.emis_assistant_chats to service_role;
grant all on public.emis_assistant_messages to service_role;

alter table public.emis_assistant_chats enable row level security;
alter table public.emis_assistant_messages enable row level security;

drop policy if exists assistant_chats_owner on public.emis_assistant_chats;
create policy assistant_chats_owner on public.emis_assistant_chats
  for all to authenticated
  using (staff_id = public.emis_current_staff_id())
  with check (staff_id = public.emis_current_staff_id());

drop policy if exists assistant_messages_owner on public.emis_assistant_messages;
create policy assistant_messages_owner on public.emis_assistant_messages
  for all to authenticated
  using (exists (
    select 1 from public.emis_assistant_chats c
    where c.id = chat_id and c.staff_id = public.emis_current_staff_id()
  ))
  with check (exists (
    select 1 from public.emis_assistant_chats c
    where c.id = chat_id and c.staff_id = public.emis_current_staff_id()
  ));

notify pgrst, 'reload schema';