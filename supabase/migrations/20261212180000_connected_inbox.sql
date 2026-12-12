-- All writes derive identity from the authenticated session. No service key in clients.
begin;
create schema if not exists emis_inbox;
revoke all on schema emis_inbox from public, anon, authenticated;
create table emis_inbox.reports (
 id uuid primary key default gen_random_uuid(),
 author text not null references public.emis_staff(staff_id),
 reviewer text not null references public.emis_staff(staff_id),
 channel text not null check(channel in ('operational','hr','executive')),
 kind text not null check(length(kind) between 1 and 70),
 title text not null check(length(title) between 2 and 180),
 from_date date not null, to_date date not null check(to_date>=from_date),
 state text not null default 'draft' check(state in ('draft','submitted','reviewing','returned','resubmitted','accepted','forwarded','approved','rejected')),
 participants text[] not null,
 copied text references public.emis_staff(staff_id), sources uuid[] not null default array[]::uuid[],
 updated timestamptz not null default now(),
 check(author<>reviewer)
);
create index on emis_inbox.reports using gin(participants);
create table emis_inbox.events (
 id uuid primary key default gen_random_uuid(),
 report uuid not null references emis_inbox.reports,
 actor text not null references public.emis_staff(staff_id),
 action text not null, target text, body text not null check(length(body)<=8000),
 created timestamptz not null default now()
);
create index on emis_inbox.events(report,created);
create table emis_inbox.files (
 path text primary key, filename text not null check(length(filename) between 1 and 180),
 event_id uuid references emis_inbox.events, message_id uuid references public.emis_messages,
 check(num_nonnulls(event_id,message_id)=1)
);
create index on emis_inbox.files(message_id);
create index on emis_inbox.files(event_id);
alter table emis_inbox.reports enable row level security;
alter table emis_inbox.events enable row level security;
alter table emis_inbox.files enable row level security;
revoke all on all tables in schema emis_inbox from public,anon,authenticated;
create index if not exists emis_msg_pair on public.emis_messages(sender_staff_id,recipient_staff_id,created_at desc);

create function emis_inbox.active(p_id text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.emis_staff s join public.emis_staff_auth_bindings b using(staff_id)
 where s.staff_id=p_id and s.status='active' and coalesce(s.dashboard_key,'') not in ('suspended','partner','auditor','unassigned') and b.is_active)
$$;
create function emis_inbox.me() returns text language sql stable security definer set search_path='' as $$
 select s.staff_id from public.emis_staff s where s.staff_id=public.emis_current_staff_id() and s.status='active' and coalesce(s.dashboard_key,'') not in ('suspended','partner','auditor','unassigned')
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('emis-inbox','emis-inbox',false,15728640,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png']);

create function public.emis_inbox_file(p_path text, p_upload boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select emis_inbox.me() is not null and case when p_upload then
   split_part(p_path,'/',1)=auth.uid()::text and p_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](pdf|doc|docx|xlsx|jpg|jpeg|png)$'
   and not exists(select from emis_inbox.files where path=p_path)
 else exists (
   select from emis_inbox.files f left join public.emis_messages m on m.id=f.message_id
   left join emis_inbox.events e on e.id=f.event_id left join emis_inbox.reports r on r.id=e.report
   where f.path=p_path and (emis_inbox.me() in (m.sender_staff_id,m.recipient_staff_id) or emis_inbox.me()=any(r.participants))
 ) end
$$;
create policy inbox_upload on storage.objects for insert to authenticated
 with check(bucket_id='emis-inbox' and public.emis_inbox_file(name,true));
create policy inbox_read on storage.objects for select to authenticated
 using(bucket_id='emis-inbox' and (public.emis_inbox_file(name) or public.emis_inbox_file(name,true)));
-- Restrictive policies also cover installations with older broad bucket grants.
create policy inbox_read_guard on storage.objects as restrictive for select to public
 using(bucket_id<>'emis-inbox' or public.emis_inbox_file(name) or public.emis_inbox_file(name,true));
create policy inbox_insert_guard on storage.objects as restrictive for insert to public
 with check(bucket_id<>'emis-inbox' or public.emis_inbox_file(name,true));
create policy inbox_immutable on storage.objects as restrictive for update to public
 using(bucket_id<>'emis-inbox') with check(bucket_id<>'emis-inbox');
create policy inbox_keep on storage.objects as restrictive for delete to public using(bucket_id<>'emis-inbox');

create function emis_inbox.attach(files jsonb,ev uuid,msg uuid) returns void
language plpgsql security definer set search_path='' as $$
declare f jsonb;
begin
 if jsonb_array_length(files)>5 then raise exception 'Maximum five files'; end if;
 for f in select value from jsonb_array_elements(files) loop
   if lower(substring(f->>'filename' from '[.][A-Za-z0-9]+$')) is distinct from substring(f->>'path' from '[.][a-z0-9]+$') or (f->>'filename') ~ '[[:cntrl:]/]' then raise exception 'Invalid attachment name'; end if;
   if not public.emis_inbox_file(f->>'path',true) or not exists(
     select from storage.objects where bucket_id='emis-inbox' and name=f->>'path' and owner_id=auth.uid()::text
   ) then raise exception 'Upload is missing or unavailable'; end if;
   insert into emis_inbox.files values (f->>'path',f->>'filename',ev,msg);
 end loop;
end $$;

-- Keep the existing conversation history and notify on writes from legacy apps too.
create function emis_inbox.notify_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and (new.sender_staff_id is distinct from emis_inbox.me() or not emis_inbox.active(new.recipient_staff_id)) then
   raise exception 'Active staff participants required';
 end if;
 insert into public.emis_notifications(recipient_staff_id,actor_staff_id,notification_type,message,record_type,record_id)
 select new.recipient_staff_id,new.sender_staff_id,'private_message',left(s.full_name||' sent you a message',500),'inbox_chat',new.sender_staff_id
 from public.emis_staff s where s.staff_id=new.sender_staff_id;
 return new;
end $$;
create trigger emis_message_arrived after insert on public.emis_messages for each row execute function emis_inbox.notify_message();
create policy inbox_message_guard on public.emis_messages as restrictive for select to authenticated
 using (exists (select from public.emis_staff_auth_bindings b where b.auth_user_id=auth.uid() and b.is_active and b.staff_id in (sender_staff_id,recipient_staff_id)));

create function public.emis_inbox_action(op text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 cc text:=nullif(payload->>'cc',''); sources uuid[]:=array(select distinct value::uuid from jsonb_array_elements_text(payload->'sources'));
 me text:=emis_inbox.me(); peer text:=payload->>'peer'; ch text:=payload->>'channel';
 rid uuid:=(payload->>'id')::uuid; ev uuid; msg uuid; r emis_inbox.reports;
 note text:=btrim(coalesce(payload->>'body','')); files jsonb:=coalesce(payload->'files','[]');
 next_state text; dest text; my_name text; res jsonb; lim integer:=least(500,greatest(1,coalesce((payload->>'limit')::integer,60)));
begin
 if me is null then raise exception 'An active staff account is required' using errcode='42501'; end if;
 select full_name into my_name from public.emis_staff where staff_id=me;
 if length(note)>8000 then raise exception 'Maximum 8000 characters'; end if;

 if op='summary' then
   return jsonb_build_object('reports',(select count(*) from emis_inbox.reports where
     (reviewer=me and state in ('submitted','resubmitted','forwarded','reviewing')) or (author=me and state='returned')),
     'messages',(select count(*) from public.emis_messages where recipient_staff_id=me and read_at is null));
 elsif op='list' then
   return jsonb_build_object('me',me,
    'people',coalesce((select jsonb_agg(jsonb_build_object('id',s.staff_id,'name',s.full_name,'position',s.position,'department',s.department_name,
      'routes',array(select distinct a.category from public.emis_reporting_relationships a where a.reporter_staff_id=me and a.recipient_staff_id=s.staff_id and a.is_active))
      order by s.full_name) from public.emis_staff s where emis_inbox.active(s.staff_id)),'[]'),
    'chats',coalesce((select jsonb_agg(z order by z.latest desc) from (
      select case when sender_staff_id=me then recipient_staff_id else sender_staff_id end as person,
      max(created_at) latest,count(*) filter(where recipient_staff_id=me and read_at is null) unread
      from public.emis_messages where me in (recipient_staff_id,sender_staff_id) group by 1) z),'[]'),
    'reports',coalesce((select jsonb_agg((to_jsonb(t)-'participants'-'sources')||jsonb_build_object('included',cardinality(t.sources)) order by t.updated desc) from emis_inbox.reports t where t.participants @> array[me]),'[]'));
 elsif op='chat' then
   update public.emis_messages set read_at=now() where recipient_staff_id=me and sender_staff_id=peer and read_at is null;
   update public.emis_notifications set read_at=now() where recipient_staff_id=me and record_type='inbox_chat' and record_id=peer and read_at is null;
   select jsonb_agg(x order by x.created,x.id) into res from (
     select m.id,m.sender_staff_id actor,m.created_at created,m.read_at,m.body,
     (select jsonb_agg(jsonb_build_object('path',path,'filename',filename)) from emis_inbox.files where message_id=m.id) files
     from public.emis_messages m where ((m.sender_staff_id=me and m.recipient_staff_id=peer) or
       (m.recipient_staff_id=me and m.sender_staff_id=peer)) and (payload->>'before' is null or (m.created_at,m.id)<((payload->>'before')::timestamptz,(payload->>'beforeId')::uuid))
     order by m.created_at desc,m.id desc limit lim) x;
   return coalesce(res,'[]');
 elsif op='send' then
   if peer=me or not emis_inbox.active(peer) or (note='' and files='[]') then raise exception 'Choose an active contact and add a message or file'; end if;
   insert into public.emis_messages(conversation_id,sender_staff_id,recipient_staff_id,body)
   values(least(me,peer)||'::'||greatest(me,peer),me,peer,note) returning id into msg;
   perform emis_inbox.attach(files,null,msg);
   return jsonb_build_object('id',msg);
 elsif op='history' then
   if not exists(select from emis_inbox.reports t where t.id=rid and me=any(t.participants)) then raise exception 'Report unavailable'; end if;
   update public.emis_notifications set read_at=now() where recipient_staff_id=me and record_type='inbox_report' and record_id=rid::text and read_at is null;
   select jsonb_agg(to_jsonb(e)||jsonb_build_object('files',(select jsonb_agg(jsonb_build_object('path',path,'filename',filename)) from emis_inbox.files where event_id=e.id)) order by e.created,e.id)
    into res from emis_inbox.events e where e.report=rid;
   return coalesce(res,'[]');
 end if;

 if op in ('draft','submit','forward') and (op='forward' or rid is null) then
   if peer=me or not emis_inbox.active(peer) or not exists(select from public.emis_reporting_relationships a
    where a.reporter_staff_id=me and a.recipient_staff_id=peer and a.is_active and a.category=ch)
   then raise exception 'No active reporting relationship for this recipient'; end if;
 end if;
 if op in ('draft','submit') and rid is null then
   if cc is not null and (cc in (me,peer) or not emis_inbox.active(cc) or not exists(
      select from public.emis_reporting_relationships where reporter_staff_id=me and recipient_staff_id=cc and category=ch and is_active
   )) then raise exception 'Invalid additional recipient'; end if;
   -- Consolidation preserves source references without extending access to originals.
   if cardinality(sources)>0 and (ch<>'executive' or cardinality(sources)>50 or exists (
      select from unnest(sources) src where not exists(select from emis_inbox.reports t
         where t.id=src and t.reviewer=me and t.state in ('approved','accepted') and t.channel='operational')
   )) then raise exception 'Invalid source report'; end if;
   insert into emis_inbox.reports(author,reviewer,channel,kind,title,from_date,to_date,participants,copied,sources)
    values(me,peer,ch,btrim(payload->>'kind'),btrim(payload->>'title'),(payload->>'from')::date,(payload->>'to')::date,array[me],cc,sources) returning id into rid;
 end if;
 select * into r from emis_inbox.reports t where t.id=rid and me=any(t.participants) for update;
 if not found then raise exception 'Report unavailable'; end if;
 if me=r.reviewer and not exists(select from public.emis_reporting_relationships a
     where a.reporter_staff_id=coalesce((select e.actor from emis_inbox.events e where e.report=rid and e.action='forward' order by e.created desc limit 1),r.author)
       and a.recipient_staff_id=me and a.category=r.channel and a.is_active) then raise exception 'Review permission withdrawn'; end if;
 if op in ('draft','submit','resubmit') and me=r.author and
    ((r.state='draft' and op in ('draft','submit')) or (r.state='returned' and op='resubmit')) then
   if not emis_inbox.active(r.reviewer) or not exists(select from public.emis_reporting_relationships a
     where a.reporter_staff_id=coalesce((select e.actor from emis_inbox.events e where e.report=rid and e.action='forward' order by e.created desc limit 1),r.author)
     and a.recipient_staff_id=r.reviewer and a.category=r.channel and a.is_active)
    then raise exception 'The review route is no longer active'; end if;
   if r.copied is not null and (not emis_inbox.active(r.copied) or not exists(
     select from public.emis_reporting_relationships where reporter_staff_id=me and recipient_staff_id=r.copied and category=r.channel and is_active
   )) and r.state='draft' then raise exception 'Additional recipient no longer available'; end if;
   if op='resubmit' and note='' and files='[]' then raise exception 'Add a correction'; end if;
   if note='' and files='[]' and not exists(select from emis_inbox.events e where e.report=rid and e.action='draft') then raise exception 'Add a report or attachment'; end if;
   next_state:=case op when 'draft' then 'draft' when 'submit' then 'submitted' else 'resubmitted' end;
   if op<>'draft' then dest:=r.reviewer; end if;
 elsif op='comment' and r.state not in ('draft','approved','accepted','rejected') and me in (r.author,r.reviewer) then
   if note='' and files='[]' then raise exception 'Enter a comment'; end if;
   next_state:=r.state; dest:=case when me=r.author then r.reviewer else r.author end;
 elsif me=r.reviewer and r.state in ('submitted','resubmitted','forwarded','reviewing') then
   if op='review' and r.state<>'reviewing' then next_state:='reviewing';
   elsif op='return' then next_state:='returned';
   elsif op='accept' then next_state:='accepted';
   elsif op='approve' then next_state:='approved';
   elsif op='reject' then next_state:='rejected';
   elsif op='forward' and not peer=any(r.participants) and (r.channel<>'hr' or ch in ('hr','executive')) then
     next_state:='forwarded'; r.reviewer:=peer; r.channel:=ch;
   else raise exception 'Invalid review action'; end if;
   if op in ('return','reject') and note='' then raise exception 'Please provide feedback'; end if;
   dest:=r.author;
 else raise exception 'This action is not available'; end if;
 if op='submit' and r.copied is not null then r.participants:=array_append(r.participants,r.copied); end if;
 if op<>'draft' and not r.reviewer=any(r.participants) then r.participants:=array_append(r.participants,r.reviewer); end if;
 update emis_inbox.reports set state=next_state,participants=r.participants,reviewer=r.reviewer,channel=r.channel,updated=clock_timestamp() where id=rid;
 insert into emis_inbox.events(report,actor,action,target,body) values(rid,me,op,case when op='forward' then peer else dest end,note) returning id into ev;
 perform emis_inbox.attach(files,ev,null);
 if dest is not null then
   insert into public.emis_notifications(recipient_staff_id,actor_staff_id,notification_type,message,record_type,record_id)
    select distinct recipient,me,'report_'||case when op='comment' then 'comment' else next_state end,
      left(my_name||' · '||r.title,500),'inbox_report',rid::text
    from unnest(case when op='comment' then array[dest] else r.participants end) recipient where recipient<>me;
 end if;
 return jsonb_build_object('id',rid);
end $$;
revoke all on function public.emis_inbox_file(text,boolean),public.emis_inbox_action(text,jsonb) from public,anon;
grant execute on function public.emis_inbox_file(text,boolean),public.emis_inbox_action(text,jsonb) to authenticated;
grant execute on function public.emis_inbox_file(text,boolean) to anon;
commit;
