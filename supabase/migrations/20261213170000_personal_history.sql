-- Personal view settings only. Never update the source records or workflow state.
create schema if not exists emis_history;
revoke all on schema emis_history from public, anon, authenticated;
create table if not exists emis_history.hidden (
  account uuid not null references auth.users(id) on delete cascade,
  section text not null check (length(section) between 1 and 80),
  entry text not null check (length(entry) between 1 and 512),
  primary key (account, section, entry)
);
alter table emis_history.hidden enable row level security;
revoke all on emis_history.hidden from public, anon, authenticated;

create or replace function public.emis_personal_history(
  p_section text, p_action text default 'list', p_entries text[] default '{}'
) returns text[] language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or public.emis_current_staff_id() is null then
    raise exception 'Sign in required' using errcode='42501';
  end if;
  if p_action='hide' then
    insert into emis_history.hidden(account,section,entry)
    select owner_id,p_section,k from unnest(p_entries) as k on conflict do nothing;
  elsif p_action='restore' then
    delete from emis_history.hidden
    where account=owner_id and section=p_section and entry=any(p_entries);
  elsif p_action is distinct from 'list' then
    raise exception 'Invalid history action';
  end if;
  return array(select entry from emis_history.hidden where account=owner_id and section=p_section);
end $$;
revoke all on function public.emis_personal_history(text,text,text[]) from public,anon;
grant execute on function public.emis_personal_history(text,text,text[]) to authenticated;
notify pgrst,'reload schema';
