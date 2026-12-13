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
  await move("Val", tracked, "in_progress");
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
