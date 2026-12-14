-- In-document signatures for documents routed to the Executive Director.
-- A signature is captured on the document itself and stays with the record.
alter table public.emis_executive_reports
  add column if not exists signature_image text,
  add column if not exists signature_name text,
  add column if not exists signature_title text,
  add column if not exists signature_provider text,
  add column if not exists signature_reference text,
  add column if not exists signature_hash text,
  add column if not exists signed_at timestamptz,
  add column if not exists signed_by_staff_id text;

alter table public.emis_cross_dept_requests
  add column if not exists signature_image text,
  add column if not exists signature_name text,
  add column if not exists signature_title text,
  add column if not exists signature_provider text,
  add column if not exists signature_reference text,
  add column if not exists signature_hash text,
  add column if not exists signed_at timestamptz,
  add column if not exists signed_by_staff_id text;

create table if not exists public.emis_document_signatures (
  id uuid primary key default gen_random_uuid(),
  record_type text not null check (record_type in ('executive_report','finance_requisition')),
  record_id uuid not null,
  record_reference text,
  signer_staff_id text not null references public.emis_staff(staff_id),
  signer_name text not null,
  signer_title text,
  signature_image text not null,
  signature_type text not null default 'drawn' check (signature_type in ('drawn','typed')),
  provider text not null default 'emis' check (provider in ('emis','docusign')),
  provider_reference text,
  document_hash text,
  decision text,
  signed_at timestamptz not null default now(),
  unique (record_type, record_id)
);
create index if not exists emis_document_signatures_record
  on public.emis_document_signatures(record_type, record_id);

grant select on public.emis_document_signatures to authenticated;
grant all on public.emis_document_signatures to service_role;
alter table public.emis_document_signatures enable row level security;

create or replace function public.emis_can_read_signed_document(p_type text, p_id uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare me text:=public.emis_current_staff_id();
begin
  if me is null then return false; end if;
  if p_type='executive_report' then
    return exists(select 1 from public.emis_executive_reports r where r.id=p_id
        and (r.author_staff_id=me or r.recipient_staff_id=me or r.reviewed_by=me))
      or exists(select 1 from public.emis_staff_role_assignments a where a.staff_id=me and a.is_active
        and lower(a.role_code) in ('executive_director','executive_lead','executive-dashboard','personal_assistant'));
  elsif p_type='finance_requisition' then
    return exists(select 1 from public.emis_cross_dept_requests q where q.id=p_id
        and (q.created_by_staff_id=me or q.requesting_employee=me
             or q.assigned_reviewer=me or q.ed_decided_by_staff_id=me))
      or exists(select 1 from public.emis_staff_role_assignments a where a.staff_id=me and a.is_active
        and lower(a.role_code) in ('executive_director','executive_lead','executive-dashboard',
          'finance_lead','finance-lead','finance_manager','finance_overview_review','management_finance'));
  end if;
  return false;
end $$;
revoke all on function public.emis_can_read_signed_document(text,uuid) from public, anon;
grant execute on function public.emis_can_read_signed_document(text,uuid) to authenticated;

drop policy if exists "Signed documents readable by authorised staff" on public.emis_document_signatures;
create policy "Signed documents readable by authorised staff" on public.emis_document_signatures
  for select to authenticated
  using (public.emis_can_read_signed_document(record_type, record_id));

create or replace function public.emis_document_signature(p_type text, p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(s) from public.emis_document_signatures s
  where s.record_type=p_type and s.record_id=p_id
    and public.emis_can_read_signed_document(p_type,p_id)
$$;
revoke all on function public.emis_document_signature(text,uuid) from public, anon;
grant execute on function public.emis_document_signature(text,uuid) to authenticated;

-- Only an approval is signed. Rejections and returns are never signed.
create or replace function public.emis_sign_document(
  p_type text, p_id uuid, p_image text,
  p_name text default null, p_title text default null,
  p_signature_type text default 'drawn', p_provider text default 'emis',
  p_provider_reference text default null, p_hash text default null,
  p_decision text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me text:=public.emis_current_staff_id();
  my_name text; my_title text;
  signer text; signer_title text;
  ref text; already timestamptz; exec_ok boolean;
begin
  if me is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_type not in ('executive_report','finance_requisition') then
    raise exception 'Unsupported document';
  end if;
  if p_image is null or length(p_image)<60 or length(p_image)>400000
     or p_image not like 'data:image/%' then
    raise exception 'A signature is required';
  end if;
  if p_signature_type not in ('drawn','typed') then raise exception 'Unsupported signature type'; end if;
  if p_provider not in ('emis','docusign') then raise exception 'Unsupported signing provider'; end if;

  select s.full_name, s.position into my_name, my_title
    from public.emis_staff s where s.staff_id=me and s.status='active';
  if my_name is null then raise exception 'Active staff account required' using errcode='42501'; end if;
  signer:=coalesce(nullif(btrim(p_name),''),my_name);
  signer_title:=coalesce(nullif(btrim(p_title),''),my_title);

  if p_type='executive_report' then
    select r.signed_at, r.reference into already, ref
      from public.emis_executive_reports r
      where r.id=p_id and r.recipient_staff_id=me for update;
    if not found then
      raise exception 'Only the Executive recipient can sign this report' using errcode='42501';
    end if;
    if already is not null then raise exception 'This document is already signed'; end if;
    update public.emis_executive_reports set
      signature_image=p_image, signature_name=signer, signature_title=signer_title,
      signature_provider=p_provider, signature_reference=p_provider_reference,
      signature_hash=p_hash, signed_at=now(), signed_by_staff_id=me
      where id=p_id;
  else
    select q.signed_at, q.reference into already, ref
      from public.emis_cross_dept_requests q where q.id=p_id for update;
    if not found then raise exception 'Requisition not found'; end if;
    if already is not null then raise exception 'This document is already signed'; end if;
    select exists(select 1 from public.emis_staff_role_assignments a
        where a.staff_id=me and a.is_active
          and lower(a.role_code) in ('executive_director','executive_lead','executive-dashboard'))
      or exists(select 1 from public.emis_staff s where s.staff_id=me
        and lower(trim(s.position)) in ('executive director','executive lead','ceo','chief executive officer'))
      into exec_ok;
    if not exec_ok then
      raise exception 'Only an authorised Executive can sign a requisition' using errcode='42501';
    end if;
    if coalesce((select q.status from public.emis_cross_dept_requests q where q.id=p_id),'')
       not in ('Forwarded to Executive Director','Approved by Executive Director') then
      raise exception 'This requisition is not awaiting an Executive signature';
    end if;
    update public.emis_cross_dept_requests set
      signature_image=p_image, signature_name=signer, signature_title=signer_title,
      signature_provider=p_provider, signature_reference=p_provider_reference,
      signature_hash=p_hash, signed_at=now(), signed_by_staff_id=me
      where id=p_id;
  end if;

  insert into public.emis_document_signatures(
    record_type, record_id, record_reference, signer_staff_id, signer_name, signer_title,
    signature_image, signature_type, provider, provider_reference, document_hash, decision)
  values (p_type, p_id, ref, me, signer, signer_title, p_image, p_signature_type,
    p_provider, p_provider_reference, p_hash, p_decision)
  on conflict (record_type, record_id) do nothing;

  return jsonb_build_object('signed',true,'signedAt',now(),'signer',signer,
    'signerTitle',signer_title,'provider',p_provider,'reference',ref);
end $$;
revoke all on function public.emis_sign_document(text,uuid,text,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.emis_sign_document(text,uuid,text,text,text,text,text,text,text,text) to authenticated;

notify pgrst,'reload schema';