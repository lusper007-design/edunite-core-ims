import assert from "node:assert/strict";
import { chromium } from "playwright";
import { start } from "./server.mjs";
import { taskSchema, read } from "./task-db.mjs";

const srv = await start(0, async (db) => {
  await taskSchema(db);
  await db.exec(read("20261213170000_personal_history.sql"));
  return async (op, args) => {
    assert.equal(op, "personalHistory");
    return {
      data: (
        await db.query("select public.emis_personal_history($1,$2,$3::text[]) as result", [
          args.p_section,
          args.p_action,
          args.p_entries,
        ])
      ).rows[0].result,
    };
  };
});
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage({ isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(8500);
const button = (name) => page.getByRole("button", { name, exact: true });
const go = (app) => page.goto(srv.url + "/?historyQA&person=Val&app=" + app);
try {
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await go("vlc-finance");
    await button("Remove from history: Trip Money").waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "overflow " + width,
    );
  }
  await page.setViewportSize({ width: 360, height: 740 });
  await button("Remove from history: Trip Money").click();
  await button("Restore (1)").waitFor();
  await button("Undo").click();
  await button("Remove from history: Trip Money").waitFor();
  await button("Clear all").click();
  await button("Cancel").click();
  await button("Clear all").click();
  await button("Yes, clear all").click();
  await button("Restore (2)").waitFor();
  await page.reload();
  await button("Restore (2)").waitFor();
  assert.equal(await page.getByText("Trip Money", { exact: true }).count(), 0);
  await go("vlc-attendance");
  await button("Clear all").click();
  await button("Yes, clear all").click();
  await button("Restore (1)").waitFor();
  await go("vlc-finance");
  await button("Restore (2)").click();
  await button("Remove from history: Trip Money").waitFor();
  await go("vlc-attendance");
  await button("Restore (1)").waitFor();
  for (const width of [320, 360, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    const fit = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        page.url() + " overflow " + width,
      );
    for (const [person, app] of [
      ["Finn", "finance-lead"],
      ["Eden", "exec-finance-requisitions"],
    ]) {
      await page.goto(srv.url + "/?historyQA&person=" + person + "&app=" + app);
      await page
        .getByText(person === "Finn" ? "Recent Requisitions" : "Forwarded Financial Requisitions", {
          exact: true,
        })
        .waitFor();
      await page.getByRole("button", { name: /Trip Money/ }).click();
      const reader = page.locator("article").filter({ has: button("Back to requests") });
      await reader.getByText("We need money for transport.").waitFor();
      await reader.getByRole("button", { name: /Download Transport/ }).waitFor();
      assert.equal(
        await reader.evaluate((el) => Boolean(el.closest("[role=dialog],.fixed"))),
        false,
      );
      await fit();
      await reader.getByText("Activity (1)").click();
      await reader.getByText("Checking the budget").waitFor();
      await reader.locator("summary").filter({ hasText: "Message" }).click();
      await reader
        .getByRole("textbox", {
          name: person === "Finn" ? "Message requester" : "Message Finance Lead",
        })
        .fill("Please clarify");
      await button(person === "Finn" ? "Send update" : "Send to CFO").click({ trial: true });
      await fit();
      assert.equal(await button("Return").isDisabled(), true);
      await reader
        .getByPlaceholder(/Notes for the requester|Add decision notes/)
        .fill("Revise this");
      await button("Return").click({ trial: true });
      await button(person === "Finn" ? "Forward to ED" : "Approve").click({ trial: true });
      await button("Back to requests").click();
      await page.getByText("Trip Money", { exact: true }).waitFor();
    }
    await page.goto(srv.url + "/?historyQA&person=Eden&app=exec-decisions");
    await button("New decision").waitFor();
    await fit();
    assert.equal(
      (await button("New decision").boundingBox()).height,
      (await button("Refresh decisions").boundingBox()).height,
    );
    await button("New decision").click();
    await page.getByPlaceholder("Decision title").waitFor();
    await fit();
    console.log("PASS request readers and decision actions", width);
  }
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(srv.url + "/?historyQA&person=Ada&app=admin-invitations");
  await button("Invite Staff").waitFor();
  assert.equal(await page.getByText(/Configured Invitation Sender/).count(), 0);
  await button("Invite Staff").click({ trial: true });
  assert.deepEqual(errors, []);
  console.log(
    "PASS finance widths 320-1280, remove, undo, cancel, clear, reload, restore, independent attendance",
  );
} catch (e) {
  console.log(errors, (await page.locator("body").innerText()).slice(-650));
  throw e;
} finally {
  await browser.close();
  await srv.close();
}
