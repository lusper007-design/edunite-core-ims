import { readFileSync } from "node:fs";
export const read = (file) =>
  readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
export async function taskSchema(db) {
  const admin = async (sql) => db.exec("reset role;" + sql);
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
}
export async function directoryLead(db) {
  await db.exec("reset role");
  await db.exec(read("20261213102212_fix_task_assignment_permissions_so.sql"));
  await db.exec(read("20261213102346_repairs_task_assignment_permissions_so.sql"));
  const admin = async (sql) => db.exec("reset role;" + sql);
  await admin(`
    create table emis_departments(code text primary key,lead_staff_id text,status text);
    insert into emis_departments values ('VLCD','Val','active'),('FD',null,'active');
    create table emis_operational_reports(id uuid primary key,author_staff_id text,status text,reviewed_by text);
    alter table emis_staff_tasks add column linked_report_id uuid;
    delete from emis_staff_role_assignments where staff_id='Val';
  `);
}
