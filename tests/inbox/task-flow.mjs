import assert from "node:assert/strict";
import { chromium } from "playwright";
import { start } from "./server.mjs";
import { taskSchema, directoryLead, read } from "./task-db.mjs";
const srv = await start(0, async (db) => {
  await taskSchema(db);
  await db.exec(read("20261213001500_staff_task_access.sql"));
  await directoryLead(db);
  await db.exec(read("20261213133000_task_progress_alerts.sql"));
  await db.exec(read("20261213160000_comment_notification_undo.sql"));
  return async (op, args) => {
    if (op === "team")
      return {
        data: (await db.query("select * from emis_staff where department_code='VLCD'")).rows,
      };
    if (op === "taskRead") return { data: (await db.query("select * from emis_staff_tasks")).rows };
    const t = args.insert;
    const result = t
      ? await db.query(
          "insert into emis_staff_tasks(title,staff_id,assigned_to_staff_id,department_code,progression) values ($1,$2,$3,$4,$5) returning task_id",
          [t.title, t.staff_id, t.assigned_to_staff_id, t.department_code, t.progression],
        )
      : await db.query(
          "update emis_staff_tasks set progression=$1 where task_id=$2 and progression=$3 returning task_id",
          [args.update.progression, args.task_id, args.progression],
        );
    assert.equal(result.rows.length, 1);
    return { data: result.rows[0] };
  };
});
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const context = await browser.newContext({
  viewport: { width: 1400, height: 900 },
  hasTouch: true,
});
const lead = await context.newPage(),
  staff = await context.newPage();
const errors = [];
for (const p of [lead, staff]) {
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(e.message));
}
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const lane = (status) => staff.locator('[data-task-stage="' + status + '"]');
async function assign(title) {
  await btn(lead, "Assign").click();
  const dlg = lead.getByRole("dialog");
  await dlg.getByPlaceholder(/Prepare VLC/).fill(title);
  await dlg.locator("select").first().selectOption("Sam");
  await btn(dlg, "Assign").click();
  await dlg.waitFor({ state: "hidden" });
  await lane("todo").getByText(title, { exact: true }).waitFor();
}
try {
  await lead.goto(srv.url + "/?taskQA&person=Val&app=vlc-tasks");
  await staff.goto(srv.url + "/?taskQA&person=Sam&app=staff-dashboard&section=my-tasks");
  await lane("todo").waitFor();
  const title = "Weekly learner totals";
  await assign(title);
  await lane("todo").locator("[draggable=true]").dragTo(lane("in_progress"));
  await lane("in_progress").getByText(title).waitFor();
  await lead
    .getByText("In Progress", { exact: true })
    .locator("../..")
    .locator("..")
    .getByText(title)
    .waitFor();
  await btn(lead, "Notifications").click();
  await lead
    .getByRole("button", { name: /Sam moved.*Weekly learner totals.*In Progress/i })
    .first()
    .click();
  await staff.reload();
  await lane("in_progress").getByText(title).waitFor();
  console.log(
    "PASS two open accounts, real RLS, live assignment, drag, lead board and bell, reload",
  );
  await staff.setViewportSize({ width: 360, height: 790 });
  await assign("Attendance summary");
  await btn(staff, "Start task").click();
  await lane("in_progress").getByText("Attendance summary").waitFor();
  await assign("Review totals");
  const handle = lane("todo").getByTitle("Drag to move");
  await handle.scrollIntoViewIfNeeded();
  const cdp = await context.newCDPSession(staff);
  async function touch(type, locator) {
    const rect = locator && (await locator.boundingBox());
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: rect ? [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }] : [],
    });
  }
  await touch("touchStart", handle);
  const drop = staff.locator('[data-touch-stage="in_progress"]');
  await drop.waitFor();
  await touch("touchMove", drop);
  await touch("touchEnd");
  await lane("in_progress").getByText("Review totals").waitFor();
  await lead.locator("[data-sonner-toast]").first().waitFor({ state: "hidden", timeout: 12000 });
  await lead.setViewportSize({ width: 360, height: 790 });
  await lead.getByText(title, { exact: true }).first().click();
  const drawer = lead.getByRole("dialog", { name: "Task and comments" });
  await drawer.getByLabel("Comment", { exact: true }).fill("Needs a correction");
  await btn(drawer, "Post").click();
  await btn(drawer, "Delete comment").click();
  await drawer.getByText("No comments yet").waitFor();
  await btn(lead, "Undo").first().click();
  await drawer.getByText("Needs a correction").waitFor();
  await btn(drawer, "Delete comment").click();
  await drawer.getByText("No comments yet").waitFor();
  await btn(drawer, "Close").click();
  await lead.reload();
  await lead.getByText(title, { exact: true }).first().click();
  await drawer.getByText("No comments yet").waitFor();
  await btn(drawer, "Close").click();
  console.log("PASS mobile comment deletion, undo and reload");
  await btn(lead, "Notifications").click();
  const trash = btn(lead, "Delete notification");
  await trash.first().waitFor();
  const n = await trash.count();
  assert.ok(n >= 3);
  await trash.first().click();
  await trash.nth(n - 1).waitFor({ state: "hidden" });
  await btn(lead, "Undo").first().click();
  if (!(await trash.first().isVisible())) await btn(lead, "Notifications").click();
  await trash.nth(n - 1).waitFor();
  await lead.getByText("View all notifications").click();
  await btn(lead, "Clear all").click();
  await btn(lead, "Cancel").click();
  assert.equal(await trash.count(), n);
  await btn(lead, "Clear all").click();
  await btn(lead, "Yes, clear all").click();
  await lead.getByText("You're all caught up.").waitFor();
  await lead.reload();
  await btn(lead, "Notifications").click();
  await lead.getByText("You're all caught up.").first().waitFor();
  console.log("PASS mobile notification delete, undo, full list, clear, reload");
  assert.deepEqual(errors, []);
  console.log("PASS mobile Start task and touch drag");
} catch (error) {
  console.log(errors);
  for (const p of [lead, staff]) console.log((await p.locator("main").innerText()).slice(-480));
  throw error;
} finally {
  await browser.close();
  await srv.close();
}
