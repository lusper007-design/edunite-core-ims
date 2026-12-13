import assert from "node:assert/strict";
import { start } from "./server.mjs";
import { chromium } from "playwright";
const srv = await start();
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage({ isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(5000);
const button = (name) => page.getByRole("button", { name, exact: true });
const go = async (app, person = "Val") =>
  page.goto(srv.url + "/?mobileQA=1&person=" + person + "&app=" + app);
async function fit(width) {
  await page.evaluate(
    () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    page.url() + " overflow " + width,
  );
}
async function pair(name) {
  const a = await button(name).boundingBox();
  const b = await button("Refresh").boundingBox();
  assert.ok(
    a.height === b.height && a.y === b.y && a.height >= 44 && a.height < 56,
    JSON.stringify({ a, b }),
  );
}
try {
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await go("vlc-tasks");
    await button("Budget review").waitFor();
    await fit(width);
    if (width < 768) {
      await pair("Assign");
      await page.getByRole("button", { name: /Review 1/i }).click();
      assert.equal(await button("Monthly report").count(), 0);
      await button("Return").click();
      await page.getByPlaceholder("What needs correcting?").fill("Check totals");
      await button("Cancel return").click();
      await button("Show all").click();
      await button("Monthly report").click();
      const box = page.getByLabel("Comment", { exact: true });
      await box.fill("Please review this report");
      assert.ok((await box.boundingBox()).width > width * 0.55);
      await button("Post").click({ trial: true });
      assert.equal(await button("Open EMIS chat").isVisible(), false);
      await fit(width);
      await button("Close").click();
      await button("Assign").click();
      await page.getByRole("dialog").waitFor();
      await fit(width);
      await button("Cancel").click();
      await go("vlc-attendance");
      await button("Scan QR code").waitFor();
      await pair("Scan QR code");
      await fit(width);
      await go("finance-lead", "Finn");
      await page.getByText("Tasks Pending Review", { exact: true }).click();
      await button("Assign").waitFor();
      await pair("Assign");
      await button("Assign").click();
      await page.getByRole("dialog").waitFor();
      await button("Cancel").click({ trial: true });
      await fit(width);
    }
    await go("exec-tasks", "Eden");
    await button("Assign").waitFor();
    await fit(width);
    const dates = page.locator('input[type="date"]');
    assert.equal(await dates.count(), 2);
    for (const date of await dates.all()) {
      await date.fill("2027-01-30");
      assert.ok((await date.boundingBox()).width >= 155);
    }
    console.log("PASS", width);
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(errors, (await page.locator("body").innerText()).slice(0, 650));
  throw e;
} finally {
  await browser.close();
  await srv.close();
}
