-- Personal hides stay private. Recall replaces the shared body, preserving the
-- timeline and reply references. Keep attachment paths reserved against reuse.
create table emis_inbox.chat_hidden (
  staff_id text references public.emis_staff(staff_id) on delete cascade,
  message_id uuid references public.emis_messages(id) on delete cascade,
  primary key (staff_id,message_id)
);
alter table emis_inbox.chat_hidden enable row level security;
revoke all on emis_inbox.chat_hidden from public,anon,authenticated;
alter table public.emis_messages add column recalled_at timestamptz;
alter table public.emis_notifications add column inbox_message_id uuid;
create index inbox_message_notification on public.emis_notifications(inbox_message_id)
  where inbox_message_id is not null;

create function emis_inbox.visible(mid uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select not exists(select from emis_inbox.chat_hidden
    where message_id=mid and staff_id=emis_inbox.me())
$$;
revoke all on function emis_inbox.visible(uuid) from public,anon;
grant execute on function emis_inbox.visible(uuid) to authenticated;
create policy inbox_personal_visibility on public.emis_messages as restrictive
  for select to authenticated using (emis_inbox.visible(id));
create policy inbox_no_pre_recall on public.emis_messages as restrictive
  for insert to authenticated with check (recalled_at is null);

create or replace function emis_inbox.notify_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and (new.sender_staff_id is distinct from emis_inbox.me() or not emis_inbox.active(new.recipient_staff_id)) then
   raise exception 'Active staff participants required';
 end if;
 insert into public.emis_notifications(recipient_staff_id,actor_staff_id,notification_type,message,record_type,record_id,inbox_message_id)
 select new.recipient_staff_id,new.sender_staff_id,'private_message',left(s.full_name||' sent you a message',500),'inbox_chat',new.sender_staff_id,new.id
 from public.emis_staff s where s.staff_id=new.sender_staff_id;
 return new;
end $$;
create or replace function public.emis_inbox_file(p_path text, p_upload boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select emis_inbox.me() is not null and case when p_upload then
   split_part(p_path,'/',1)=auth.uid()::text and p_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](pdf|doc|docx|xlsx|jpg|jpeg|png|webm|m4a|ogg)$'
   and not exists(select from emis_inbox.files where path=p_path)
 else exists (
   select from emis_inbox.files f left join public.emis_messages m on m.id=f.message_id
   left join emis_inbox.events e on e.id=f.event_id left join emis_inbox.reports r on r.id=e.report
   where f.path=p_path and ((m.recalled_at is null and emis_inbox.visible(m.id) and emis_inbox.me() in (m.sender_staff_id,m.recipient_staff_id)) or emis_inbox.me()=any(r.participants))
 ) end
$$;

create or replace function public.emis_inbox_action(op text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id text:=emis_inbox.me();
  peer text:=payload->>'peer';
  parent uuid;
  result jsonb;
  target public.emis_messages;
  scope text:=payload->>'scope';
  lim integer:=least(500,greatest(1,coalesce((payload->>'limit')::integer,60)));
begin
  if actor_id is null then raise exception 'An active staff account is required' using errcode='42501'; end if;

  if op='delete_message' then
    select * into target from public.emis_messages m
      where m.id=(payload->>'id')::uuid and actor_id in (m.sender_staff_id,m.recipient_staff_id)
      for update;
    if not found or scope is null or scope not in ('me','everyone')
      or (scope='everyone' and actor_id<>target.sender_staff_id) then
      raise exception 'You cannot delete this message' using errcode='42501';
    end if;
    if scope='me' then
      insert into emis_inbox.chat_hidden values(actor_id,target.id) on conflict do nothing;
    elsif target.recalled_at is null then
      update public.emis_messages set recalled_at=now(),body='This message was deleted'
        where id=target.id;
      delete from emis_inbox.chat_replies where message_id=target.id;
    end if;
    if scope='everyone' or actor_id=target.recipient_staff_id then
      -- Older notices used the same transaction timestamp as their message.
      delete from public.emis_notifications n where n.record_type='inbox_chat'
        and n.recipient_staff_id=target.recipient_staff_id and n.record_id=target.sender_staff_id
        and (n.inbox_message_id=target.id or
             (n.inbox_message_id is null and n.created_at=target.created_at));
    end if;
    return '{"ok":true}';
  end if;

  if op='chat' then
    update public.emis_messages set read_at=now() where recipient_staff_id=actor_id
      and sender_staff_id=peer and read_at is null and recalled_at is null and emis_inbox.visible(id);
    update public.emis_notifications set read_at=now() where recipient_staff_id=actor_id
      and record_type='inbox_chat' and record_id=peer and read_at is null;
    select coalesce(jsonb_agg(x order by x.created,x.id),'[]') into result from (
      select m.id,m.sender_staff_id actor,m.created_at created,m.read_at,m.body,
        m.recalled_at is not null as deleted,
        case when p.id is not null and m.recalled_at is null then
          jsonb_build_object('id',p.id,'actor',p.sender_staff_id,'body',left(p.body,180)) end as quote,
        case when m.recalled_at is null then
          (select jsonb_agg(jsonb_build_object('path',path,'filename',filename))
           from emis_inbox.files where message_id=m.id) end as files
      from public.emis_messages m
      left join emis_inbox.chat_replies r on r.message_id=m.id
      left join public.emis_messages p on p.id=r.parent_id and emis_inbox.visible(p.id)
        and p.recalled_at is null and ((p.sender_staff_id=actor_id and p.recipient_staff_id=peer)
          or (p.recipient_staff_id=actor_id and p.sender_staff_id=peer))
      where ((m.sender_staff_id=actor_id and m.recipient_staff_id=peer) or
        (m.recipient_staff_id=actor_id and m.sender_staff_id=peer))
        and emis_inbox.visible(m.id)
        and (payload->>'before' is null or (m.created_at,m.id)<((payload->>'before')::timestamptz,(payload->>'beforeId')::uuid))
      order by m.created_at desc,m.id desc limit lim
    ) x;
    return result;
  end if;
  if op='pin' then
    if peer=actor_id or not emis_inbox.active(peer) then raise exception 'Contact unavailable'; end if;
    if (payload->>'pinned')::boolean then
      insert into emis_inbox.chat_pins values(actor_id,peer) on conflict do nothing;
    else
      delete from emis_inbox.chat_pins where owner_id=actor_id and peer_id=peer;
    end if;
    return '{"ok":true}';
  end if;
  if op='send' and payload->>'replyTo' is not null then
    parent:=(payload->>'replyTo')::uuid;
    if not exists(select from public.emis_messages m where m.id=parent and m.recalled_at is null and emis_inbox.visible(m.id) and
      ((m.sender_staff_id=actor_id and m.recipient_staff_id=peer) or
       (m.recipient_staff_id=actor_id and m.sender_staff_id=peer))) then
      raise exception 'Reply must refer to this conversation';
    end if;
  end if;
  result:=emis_inbox.emis_inbox_action(op,payload);
  if parent is not null then
    insert into emis_inbox.chat_replies values((result->>'id')::uuid,parent);

  elsif op='summary' then
    result:=result || jsonb_build_object('messages',(select count(*) from public.emis_messages
      where recipient_staff_id=actor_id and read_at is null and recalled_at is null and emis_inbox.visible(id)));
  elsif op='list' then
    with mine as (
      select id,created_at,read_at,recalled_at,left(body,100) preview,
        sender_staff_id=actor_id as sent,
        case when sender_staff_id=actor_id then recipient_staff_id else sender_staff_id end person
      from public.emis_messages where actor_id in(sender_staff_id,recipient_staff_id) and emis_inbox.visible(id)
    ), latest as (
      select distinct on (person) person,created_at latest,sent as mine,preview,
        count(*) filter(where not sent and read_at is null and recalled_at is null) over(partition by person) unread
      from mine order by person,created_at desc,id desc
    )
    select result || jsonb_build_object(
      'canDelete',true,
      'activity',(select jsonb_build_object('sent',count(*) filter(where sent),
        'received',count(*) filter(where not sent)) from mine
        where recalled_at is null and created_at>=now()-interval '7 days'),
      'pins',array(select peer_id from emis_inbox.chat_pins where owner_id=actor_id),
      'chats',coalesce((select jsonb_agg(latest_row order by latest_row.latest desc) from latest latest_row),'[]'::jsonb))
    into result;
  end if;
  return result;
end $$;
notify pgrst, 'reload schema';
