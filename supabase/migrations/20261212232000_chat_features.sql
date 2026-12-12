-- Extend the existing inbox without changing the report workflow or historical messages.
create table emis_inbox.chat_pins (
  owner_id text references public.emis_staff(staff_id) on delete cascade,
  peer_id text references public.emis_staff(staff_id) on delete cascade,
  primary key(owner_id,peer_id), check(owner_id<>peer_id)
);
create table emis_inbox.chat_replies (
  message_id uuid primary key references public.emis_messages(id) on delete cascade,
  parent_id uuid not null references public.emis_messages(id) on delete cascade
);
alter table emis_inbox.chat_pins enable row level security;
alter table emis_inbox.chat_replies enable row level security;
revoke all on emis_inbox.chat_pins, emis_inbox.chat_replies from public,anon,authenticated;

update storage.buckets set allowed_mime_types=allowed_mime_types || array['audio/webm','audio/mp4','audio/ogg']
where id='emis-inbox' and not public;

create or replace function public.emis_inbox_file(p_path text, p_upload boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select emis_inbox.me() is not null and case when p_upload then
   split_part(p_path,'/',1)=auth.uid()::text and p_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](pdf|doc|docx|xlsx|jpg|jpeg|png|webm|m4a|ogg)$'
   and not exists(select from emis_inbox.files where path=p_path)
 else exists (
   select from emis_inbox.files f left join public.emis_messages m on m.id=f.message_id
   left join emis_inbox.events e on e.id=f.event_id left join emis_inbox.reports r on r.id=e.report
   where f.path=p_path and (emis_inbox.me() in (m.sender_staff_id,m.recipient_staff_id) or emis_inbox.me()=any(r.participants))
 ) end
$$;

-- Keep one public entry point and delegate the original operations to the private schema.
alter function public.emis_inbox_action(text,jsonb) set schema emis_inbox;
revoke all on function emis_inbox.emis_inbox_action(text,jsonb) from public,anon,authenticated;
create function public.emis_inbox_action(op text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id text:=emis_inbox.me();
  peer text:=payload->>'peer';
  parent uuid;
  result jsonb;
begin
  if actor_id is null then raise exception 'An active staff account is required' using errcode='42501'; end if;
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
    if not exists(select from public.emis_messages m where m.id=parent and
      ((m.sender_staff_id=actor_id and m.recipient_staff_id=peer) or
       (m.recipient_staff_id=actor_id and m.sender_staff_id=peer))) then
      raise exception 'Reply must refer to this conversation';
    end if;
  end if;
  result:=emis_inbox.emis_inbox_action(op,payload);
  if parent is not null then
    insert into emis_inbox.chat_replies values((result->>'id')::uuid,parent);
  elsif op='list' then
    result:=result || jsonb_build_object(
      'activity',(select jsonb_build_object(
        'sent', count(*) filter(where sender_staff_id=actor_id),
        'received', count(*) filter(where recipient_staff_id=actor_id))
        from public.emis_messages where actor_id in(sender_staff_id,recipient_staff_id)
          and created_at>=now()-interval '7 days'),
      'pins',array(select peer_id from emis_inbox.chat_pins where owner_id=actor_id),
      'chats',coalesce((select jsonb_agg(c || jsonb_build_object('preview',left(m.body,100),'mine',m.sender_staff_id=actor_id)
        order by c->>'latest' desc)
        from jsonb_array_elements(result->'chats') c
        cross join lateral (
          select x.body,x.sender_staff_id from public.emis_messages x where
            (x.sender_staff_id=actor_id and x.recipient_staff_id=c->>'person') or
            (x.recipient_staff_id=actor_id and x.sender_staff_id=c->>'person')
          order by x.created_at desc,x.id desc limit 1
        ) m),'[]'::jsonb));
  elsif op='chat' then
    select coalesce(jsonb_agg(case when m.id is null then item else item || jsonb_build_object('quote',
      jsonb_build_object('id',m.id,'actor',m.sender_staff_id,'body',left(m.body,180))) end order by n),'[]'::jsonb)
    into result from jsonb_array_elements(result) with ordinality as page(item,n)
    left join emis_inbox.chat_replies r on r.message_id=(item->>'id')::uuid
    left join public.emis_messages m on m.id=r.parent_id and
      ((m.sender_staff_id=actor_id and m.recipient_staff_id=peer) or
       (m.recipient_staff_id=actor_id and m.sender_staff_id=peer));
  end if;
  return result;
end $$;
revoke all on function public.emis_inbox_action(text,jsonb) from public,anon;
grant execute on function public.emis_inbox_action(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
