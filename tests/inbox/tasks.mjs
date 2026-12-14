import assert from "node:assert/strict";
import { read, taskSchema, directoryLead } from "./task-db.mjs";
import { fixture } from "./database.mjs";

const { db, as } = await fixture();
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
  await taskSchema(db);
  const preferences = read("20261213170000_personal_history.sql");
  await admin(preferences);
  await admin(preferences);
  const view = async (person, op, keys = []) =>
    (
      await query(
        person,
        "select public.emis_personal_history('finance-requests',$1,$2::text[]) as result",
        [op, keys],
      )
    )[0].result;
  assert.deepEqual(await view("Val", "hide", ["A|Submitted", "A|Submitted"]), ["A|Submitted"]);
  assert.deepEqual(await view("Sam", "list"), []);
  await view("Sam", "restore", ["A|Submitted"]);
  assert.deepEqual(await view("Val", "list"), ["A|Submitted"]);
  await denied(query("Val", "select * from emis_history.hidden"));
  await view("Val", "hide", ["B|Approved"]);
  assert.deepEqual(await view("Val", "restore", ["B|Approved"]), ["A|Submitted"]);
  assert.deepEqual(await view("Val", "restore", ["A|Submitted"]), []);
  console.log(
    "PASS private history preferences, duplicate entries, selective restore and account isolation",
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
  // A named departmental lead can be enrolled without a separate role assignment.
  await directoryLead(db);
  const progress = read("20261213133000_task_progress_alerts.sql");
  await admin(progress);
  await admin(progress);
  await admin(
    "create table meal_data_forms(id uuid primary key default gen_random_uuid());create table emis_cross_dept_requests(status text constraint emis_cross_dept_requests_status_check check(status in ('Submitted','Approved by Executive Director')));",
  );
  await admin("create table if not exists emis_executive_decisions(assigned_to_staff_id text);");
  const repair = read("20261214093000_executive_meal.sql");
  await admin(repair);
  await admin(repair);
  await admin(
    "insert into emis_cross_dept_requests values ('Approved by Executive Director');update emis_cross_dept_requests set status='Invoice Requested';update emis_cross_dept_requests set status='Invoice Submitted';update emis_cross_dept_requests set status='Invoice Received';insert into meal_data_forms(assigned_collector_ids) values(array['Sam']);",
  );
  assert.deepEqual(
    (await db.query("select assigned_collector_ids from meal_data_forms")).rows[0]
      .assigned_collector_ids,
    ["Sam"],
  );
  await assert.rejects(admin("insert into emis_cross_dept_requests values ('invalid')"), {
    code: "23514",
  });
  await assert.rejects(assign("Eden", "Eden", "ADMIN"), /non-executive assignee/);
  await assert.rejects(
    admin("update emis_staff_tasks set assigned_to_staff_id='Eden' where title='Test'"),
    /non-executive assignee/,
  );
  await assert.rejects(
    admin("insert into emis_executive_decisions(assigned_to_staff_id) values('Eden')"),
    /non-executive assignee/,
  );
  console.log("PASS invoice transitions, collector IDs, executive task guard and migration replay");
  const cleanup = read("20261213160000_comment_notification_undo.sql");
  await admin(cleanup);
  await admin(cleanup);
  const [delegated] = await query(
    "Val",
    "insert into emis_staff_tasks(title,assigned_to_staff_id,department_code) values ('Attendance totals','Sam','VLCD') returning task_id,staff_id,created_by_staff_id",
  );
  assert.equal(delegated.staff_id, "Sam");
  assert.equal(delegated.created_by_staff_id, "Val");
  const alerts = async (id) => {
    await admin("");
    return (
      await db.query(
        "select recipient_staff_id,actor_staff_id,notification_type,message from emis_notifications where record_id=$1 order by created_at",
        [id],
      )
    ).rows;
  };
  const tracked = delegated.task_id;
  const comment = async (who, op, data) =>
    (
      await query(who, "select public.emis_task_comment($1,$2,$3::jsonb) as result", [
        tracked,
        op,
        JSON.stringify(data),
      ])
    )[0].result;
  const first = await comment("Val", "post", { text: "First", authorStaffId: "Sam" });
  assert.equal(first.item.authorStaffId, "Val");
  await comment("Sam", "post", { text: "Second" });
  await denied(comment("Other", "post", { text: "Third" }));
  await assert.rejects(comment("Sam", "delete", { id: first.item.id }), { code: "P0002" });
  await denied(
    query("Sam", "update emis_staff_tasks set comments='[]' where task_id=$1", [tracked]),
  );
  const removed = await comment("Val", "delete", { id: first.item.id });
  assert.deepEqual(
    removed.comments.map((c) => c.text),
    ["Second"],
  );
  await denied(comment("Sam", "undo", removed));
  await denied(comment("Val", "undo", { ...removed, item: { ...removed.item, text: "Changed" } }));
  assert.equal((await comment("Val", "undo", removed)).comments.length, 2);
  await denied(comment("Val", "undo", removed));
  console.log("PASS comment ownership, raw overwrite prevention, undo and replay protection");
  await admin(
    "alter table emis_notifications enable row level security; grant select on emis_notifications to authenticated; create policy test_read on emis_notifications for select to authenticated using (recipient_staff_id=public.emis_current_staff_id());",
  );
  const visible = () =>
    query("Sam", "select * from emis_notifications where record_id=$1", [tracked]);
  const [notice] = await visible();
  const alertAction = async (who, op, key = null, until = null) =>
    (
      await query(who, "select public.emis_notification_action($1,$2,$3) as result", [
        op,
        key,
        until,
      ])
    )[0].result;
  assert.equal(await alertAction("Val", "dismiss", notice.notification_id), null);
  const batch = await alertAction("Sam", "dismiss", notice.notification_id);
  assert.equal((await visible()).length, 0);
  assert.equal(await alertAction("Val", "undo", batch), null);
  await alertAction("Sam", "undo", batch);
  assert.equal((await visible()).length, 1);
  const all = await alertAction("Sam", "clear", null, "infinity");
  assert.equal((await visible()).length, 0);
  await assign("Val", "Sam", "VLCD");
  await alertAction("Sam", "undo", all);
  assert.equal((await visible()).length, 1);
  console.log("PASS scoped notification dismiss, clear and restore");

  assert.equal((await alerts(tracked))[0].recipient_staff_id, "Sam");
  await denied(move("Lea", tracked, "in_progress"));
  assert.equal((await move("Other", tracked, "in_progress")).length, 0);
  await denied(move("Val", tracked, "in_progress"));
  await denied(move("Sam", tracked, "done"));
  await move("Sam", tracked, "in_progress");
  await move("Sam", tracked, "in_progress");
  assert.equal(
    (await query("Val", "select progression from emis_staff_tasks where task_id=$1", [tracked]))[0]
      .progression,
    "in_progress",
  );
  assert.deepEqual(
    (await alerts(tracked)).map((n) => n.recipient_staff_id),
    ["Sam", "Val"],
  );
  assert.match((await alerts(tracked))[1].message, /Sam.*Attendance totals.*In Progress/);
  await move("Sam", tracked, "pending_review");
  const [reviewed] = await query(
    "Val",
    `update emis_staff_tasks set progression='in_progress',comments=comments || '[{"author":"VLC Lead","text":"Please revise"}]'::jsonb where task_id=$1 returning comments`,
    [tracked],
  );
  const feedback = reviewed.comments.at(-1);
  assert.equal(feedback.kind, "review");
  await assert.rejects(comment("Val", "delete", { id: feedback.id }), { code: "P0002" });
  await move("Sam", tracked, "pending_review");
  await move("Val", tracked, "done");
  await denied(move("Sam", tracked, "in_progress"));
  assert.deepEqual(
    (await alerts(tracked)).map((n) => n.recipient_staff_id),
    ["Sam", "Val", "Val", "Sam", "Val", "Sam"],
  );
  await denied(assign("Sam", "Lea", "VLCD"));
  await denied(assign("Val", "Other", "VLCD"));
  await denied(
    query(
      "Val",
      "insert into emis_staff_tasks(title,staff_id,assigned_to_staff_id,department_code,created_by_staff_id) values ('Spoof','Sam','Sam','VLCD','Lea')",
    ),
  );
  await admin("update emis_departments set status='archived'");
  await denied(assign("Val", "Sam", "VLCD"));
  await admin("update emis_departments set status='active'");
  for (const [actor, person, dept] of [
    ["Finn", "Other", "FD"],
    ["Eden", "Val", "VLCD"],
  ]) {
    const [task] = await assign(actor, person, dept);
    await move(person, task.task_id, "in_progress");
    assert.deepEqual(
      (await alerts(task.task_id)).map((n) => n.recipient_staff_id),
      [person, actor],
    );
  }
  console.log(
    "PASS directory lead without role, assignment, progress, review, no duplicate notices, finance and executive",
  );
  await denied(assign("Val", "Other", "VLCD"));
  await denied(assign("Val", "Other", "FD"));
  assert.equal((await assign("Lea", "Sam", "VLCD")).length, 1);
  await admin(
    "update emis_reporting_relationships set is_active=false where reporter_staff_id='Sam' and recipient_staff_id='Lea'",
  );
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
  await denied(assign("Lea", "Finn", "FD"));
  await denied(assign("Hari", "Sam", "VLCD"));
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
