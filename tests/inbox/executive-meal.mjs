import assert from "node:assert/strict";
import { chromium } from "playwright";
import { start } from "./server.mjs";
const srv = await start();
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage({
  viewport: { width: 360, height: 760 },
  isMobile: true,
  hasTouch: true,
});
page.setDefaultTimeout(3400);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const go = (person, app) => page.goto(srv.url + "/?mealQA&person=" + person + "&app=" + app);
const click = (name) => page.getByRole("button", { name, exact: true }).first().click();
const fill = (name, text) => page.locator('[name="' + name + '"]').fill(text);
const see = (text) => page.getByText(text, { exact: false }).first().waitFor();
const dates = async () => {
  await fill("periodStart", "2026-12-01");
  await fill("periodEnd", "2026-12-31");
};
try {
  await go("Eden", "staff-dashboard&section=tasks");
  await see("Tasks assigned to leads");
  assert.doesNotMatch(await page.locator("body").innerText(), /Staff Workspace/i);
  await click("Applications");
  await see("Leave approvals");
  assert.doesNotMatch(await page.locator("body").innerText(), /My Tasks|Attendance|New report/);
  await click("Overview");
  await see("Tasks assigned to leads");
  await go("Eden", "exec-lead-reports");
  await see("January through December");
  for (const width of [320, 360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "report overflow " + width,
    );
  }
  await page.setViewportSize({ width: 360, height: 760 });
  await page
    .getByText(/Annual report/)
    .first()
    .click();
  await see("Complete narrative");
  console.log("PASS executive routing, report widths and detail");
  await go("Mia", "meal-programme");
  await see("MEAL records connect");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  const contrast = await page.getByText(/MEAL records connect/).evaluate((el) => {
    const ctx = document.createElement("canvas").getContext("2d");
    function luminance(color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (x) => x / 255).map((v) =>
        v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return (
      (luminance(getComputedStyle(el).color) + 0.05) /
      (luminance(getComputedStyle(el.parentElement).backgroundColor) + 0.05)
    );
  });
  assert.ok(contrast >= 4.5, "Dark mode contrast " + contrast);
  console.log("PASS MEAL dark mode callout contrast", contrast.toFixed(2));
  await click("Data Collection");
  await click("New form");
  await fill("title", "Survey");
  await click("short answer");
  await page.getByPlaceholder("Question text").fill("Village");
  await page.getByLabel("Field Collector").check();
  assert.equal(await page.getByLabel("Executive Reviewer").count(), 0);
  await click("Save form");
  await see("Survey");
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(sessionStorage.forms)[0].assigned_collector_ids),
    ["Sam"],
  );
  console.log("PASS programme collector assignments");
  await go("Mia", "meal-module");
  await click("Monitoring");
  await see("No approved plans yet");
  await click("View planning");
  await click("New Plan");
  await fill("title", "Quarterly visits");
  await dates();
  await click("Create Plan");
  await click("Submit for Review");
  await click("Approve");
  await click("Monitoring");
  await page.locator("select[name=planId]").selectOption({ index: 1 });
  await fill("activityName", "Field visit");
  await fill("activityDate", "2026-12-11");
  await page.locator("form button[type=submit]").click();
  await see("Field visit");
  console.log("PASS MEAL planning, approval and monitoring");
  await click("Reports");
  await click("New Report");
  await fill("reportTitle", "Annual results");
  await dates();
  await fill("summary", "Annual evidence");
  await click("Save draft");
  await click("Submit");
  await click("Approve");
  await click("Publish");
  await click("Customization");
  await click("Create Form");
  await page.locator("#meal-form-title").fill("Field survey");
  await page.locator('button[title*="Short" i]').first().click();
  await click("Save Draft");
  await see("Field survey");
  await page.reload();
  await click("Customization");
  await see("Field survey");
  await click("Reports");
  await see("Annual evidence");
  await see("Published");
  assert.deepEqual(errors, []);
  console.log("PASS inline report lifecycle, custom draft and reload");
} catch (e) {
  console.log(errors, (await page.locator("body").innerText()).slice(-800));
  throw e;
} finally {
  await browser.close();
  await srv.close();
}
