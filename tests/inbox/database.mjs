import { identities } from "./identities.mjs";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export async function fixture() {
  const db = new PGlite();
  const read = (file) =>
    readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
  await db.exec(`
create role authenticated;
create role anon;
create role service_role;
create schema auth;
create schema storage;
create function auth.uid() returns uuid stable language sql as $$select current_setting('test.uid')::uuid$$;
create table public.emis_staff(staff_id text primary key,full_name text,status text,department_name text,position text);
create table public.emis_staff_auth_bindings(staff_id text,auth_user_id uuid,is_active boolean);
create table public.emis_reporting_relationships(reporter_staff_id text,recipient_staff_id text,category text,is_active boolean default true);
create table public.emis_notifications(notification_id uuid primary key default gen_random_uuid(),recipient_staff_id text,notification_type text,message text,created_at timestamptz default now(),read_at timestamptz,record_id text,record_type text,actor_staff_id text);
create function public.emis_current_staff_id() returns text language sql stable security definer as $$select staff_id from public.emis_staff_auth_bindings where auth_user_id=auth.uid() and is_active limit 1$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner_id text default auth.uid()::text,primary key(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
grant select on public.emis_staff_auth_bindings to authenticated;
insert into public.emis_staff select person,person,'active',dept,position_name from (values
 ('Sam','Learning','Assistant'),('Lea','Learning','Lead'),('Val','VLC','Department lead'),('Eden','Executive','Executive director'),('Hari','HR','HR lead'),('Mia','MEAL','MEAL lead'),('Finn','Finance','Finance lead'),('Tess','Field','Trainer'),('Noel','Field','National coordinator'),('Pat','Executive','Assistant'),('Other','IT','Staff')) v(person,dept,position_name);
alter table public.emis_staff add column dashboard_key text;
insert into public.emis_staff_auth_bindings select staff_id,md5(staff_id)::uuid,true from public.emis_staff;
insert into public.emis_reporting_relationships values
 ('Sam','Lea','operational',true),('Lea','Val','operational',true),('Val','Eden','executive',true),
 ('Sam','Hari','hr',true),('Lea','Hari','hr',true),('Hari','Eden','executive',true),
 ('Val','Mia','operational',true),('Mia','Eden','executive',true),('Lea','Finn','operational',true),('Finn','Eden','executive',true),
 ('Tess','Noel','operational',true),('Noel','Val','operational',true),('Pat','Eden','executive',true);
`);
  await db.exec(read("20261202155509_create_emis_messages_table_for_private.sql"));
  await db.exec(read("20261212162314_applies_the_connected_inbox_migration.sql"));
  await db.exec(read("20261212180000_connected_inbox.sql"));
  await db.exec(read("20261212232000_chat_features.sql"));
  await db.exec(read("20261213123000_chat_deletion.sql"));
  for (const [id, [role, title]] of Object.entries(identities)) {
    await db.query(
      "insert into emis_staff values($1,$1,'active','Test',$2,$3) on conflict(staff_id) do update set dashboard_key=$3",
      [id, title, role],
    );
    await db.query(
      "insert into emis_staff_auth_bindings select $1,md5($1)::uuid,true where not exists(select from emis_staff_auth_bindings where staff_id=$1)",
      [id],
    );
  }
  await db.exec(
    "insert into emis_reporting_relationships values ('Ola','Eden','executive',true),('Grant','Finn','operational',true),('Priya','Finn','operational',true),('Cam','Eden','executive',true),('Ivy','Val','operational',true),('Enzo','Val','operational',true),('Ada','Hari','hr',true),('Other','Lea','operational',true),('Val','Hari','hr',true),('Val','Eden','operational',true)",
  );
  async function as(person) {
    await db.query("select set_config('test.uid',md5($1)::uuid::text,false)", [person]);
    await db.exec("set role authenticated");
  }
  async function rpc(person, op, payload = {}) {
    await as(person);
    return (
      await db.query("select public.emis_inbox_action($1,$2::jsonb) as result", [
        op,
        JSON.stringify(payload),
      ])
    ).rows[0].result;
  }
  return { db, as, rpc };
}
