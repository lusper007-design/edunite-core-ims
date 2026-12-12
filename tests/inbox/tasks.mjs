import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture } from "./database.mjs";

const { db, as } = await fixture();
const read = (file) =>
  readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
const admin = async (sql) => db.exec("reset role;" + sql);
const query = async (person, sql, args = []) => {
  await as(person);
  return (await db.query(sql, args)).rows;
};
const assign = (actor, target, dept) =>
  query(
    actor,
    "insert into emis_staff_tasks(title,staff_id,assigned_to_staff_id,department_code) values ('Test',$1,$1,$2) returning task_id",
    [target, dept],
  );
const denied = async (promise) => assert.rejects(promise, { code: "42501" });
const move = (actor, id, stage) =>
  query(
    actor,
    "update emis_staff_tasks set progression=$1 where task_id=$2 returning progression",
    [stage, id],
  );
try {
  await admin(`
 create table auth.users(id uuid primary key);
 insert into auth.users select auth_user_id from emis_staff_auth_bindings;
 alter table emis_staff add column department_code text;
 update emis_staff set department_code=case when staff_id in ('Val','Sam','Lea') then 'VLCD'
 when staff_id in ('Finn','Other') then 'FD' else 'ADMIN' end;
 create table emis_access_grants(staff_id text, permission text,scope_type text,scope_id text,expires_at timestamptz);
 create table emis_staff_role_assignments(staff_id text,role_code text,scope_type text,scope_id text,is_active boolean);
 insert into emis_staff_role_assignments values
 ('Val','vlc_overview','department','VLCD',true),('Finn','finance-lead','department','FD',true),
 ('Eden','executive_director','organization','',true),('Lea','vlc_lead','department','VLCD',false);
 grant select on emis_staff,emis_staff_role_assignments,emis_access_grants to authenticated;
 create function public.ops_is_manager() returns boolean language sql as $$select false$$;
`);
  const roles = read("20261211190000_ims_authorization_hardening.sql");
  await db.exec(
    roles.slice(
      roles.indexOf("CREATE OR REPLACE FUNCTION public.emis_verified_role_any"),
      roles.indexOf("REVOKE ALL ON FUNCTION public.emis_verified_role_any"),
    ),
  );
  const permissions = read("20261211192000_ims_permissions_and_retention.sql");
  await db.exec(
    permissions.slice(
      permissions.indexOf("CREATE OR REPLACE FUNCTION public.emis_has_permission"),
      permissions.indexOf("REVOKE ALL ON FUNCTION public.emis_has_permission"),
    ),
  );
  await db.exec(read("20261201102959_create_emis_staff_tasks_table_for_staff.sql"));
  await db.exec(
    read("20261201115842_adds_assignment_department_scoping_and.sql").split(
      'DROP POLICY IF EXISTS "Leads read own department staff"',
    )[0],
  );
  const older = read("20261202130000_fix_hr_finance_reporting_cross_dept_and_rls.sql");
  await db.exec(
    older.slice(
      older.indexOf("-- 5. Tighten emis_staff_tasks"),
      older.indexOf("-- 6. Policies & Acknowledgements"),
    ),
  );
  await admin(
    "insert into emis_staff_tasks(title,assigned_to_staff_id,department_code) values ('Legacy','Sam','VLCD')",
  );
  await denied(assign("Val", "Sam", "VLC"));
  await denied(assign("Val", "Sam", "VLCD"));
  await denied(assign("Eden", "Val", "VLCD"));
  console.log("PASS reproduced original department, role and executive assignment failures");
  const migration = read("20261213001500_staff_task_access.sql");
  await admin(migration);
  await admin(migration);
  assert.equal(
    (
      await query(
        "Sam",
        "update emis_staff_tasks set progression='in_progress' where title='Legacy' returning task_id",
      )
    ).length,
    1,
  );
  const [{ task_id: id }] = await assign("Val", "Sam", "VLCD");
  assert.equal((await move("Sam", id, "pending_review")).length, 1);
  assert.equal((await move("Val", id, "done")).length, 1);
  assert.equal((await move("Other", id, "in_progress")).length, 0);
  assert.equal((await assign("Finn", "Other", "FD")).length, 1);
  const [executive] = await assign("Eden", "Val", "VLCD");
  assert.equal((await query("Eden", "select * from emis_staff_tasks")).length, 1);
  assert.equal((await move("Val", executive.task_id, "in_progress")).length, 1);
  assert.equal(
    (
      await query(
        "Sam",
        "insert into emis_staff_tasks(title,user_id,staff_id) values ('Mine',auth.uid(),'Sam') returning task_id",
      )
    ).length,
    1,
  );
  console.log(
    "PASS personal task, legacy assignee, VLC assignment and review, Finance, executive RETURNING",
  );
  await denied(assign("Val", "Other", "VLCD"));
  await denied(assign("Val", "Other", "FD"));
  await denied(assign("Lea", "Sam", "VLCD"));
  await denied(
    query(
      "Sam",
      "insert into emis_staff_tasks(title,user_id,staff_id,assigned_to_staff_id,department_code) values ('Test',auth.uid(),'Sam','Other','FD')",
    ),
  );
  await denied(
    query("Sam", "update emis_staff_tasks set assigned_to_staff_id='Other' where task_id=$1", [id]),
  );
  await admin(
    "insert into emis_access_grants values ('Lea','work.assign','department','VLCD',now()-interval '1 hour')",
  );
  await denied(assign("Lea", "Sam", "VLCD"));
  await admin("update emis_access_grants set expires_at=null");
  assert.equal((await assign("Lea", "Sam", "VLCD")).length, 1);
  await denied(assign("Lea", "Other", "FD"));
  await admin("update emis_staff_auth_bindings set is_active=false where staff_id='Val'");
  await denied(assign("Val", "Sam", "VLCD"));
  assert.equal((await query("Val", "select * from emis_staff_tasks")).length, 0);
  await admin("update emis_staff set status='inactive' where staff_id='Other'");
  await denied(assign("Finn", "Other", "FD"));
  console.log(
    "PASS department isolation, expired grants, inactive roles and accounts, ownership protection",
  );
} finally {
  await db.close();
}
