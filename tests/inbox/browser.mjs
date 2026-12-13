import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { readFileSync } from "node:fs";
import { start } from "./server.mjs";
import { chromium } from "playwright";
import { identities } from "./identities.mjs";
const srv = await start();
const b = await chromium.launch({ executablePath: process.env.CHROME });
const context = await b.newContext();
const p = await context.newPage();
p.setDefaultTimeout(6000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const main = p.locator("main");
const text = (t) => main.getByText(t, { exact: true }).first();
const btn = (name) => p.getByRole("button", { name }).first();
const select = (name, value) =>
  main.getByRole("combobox", { name, exact: true }).selectOption(value);
const width = async (w) => {
  await p.setViewportSize({ width: w, height: 850 });
  await p.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    p.url() + " overflows " + w,
  );
};
async function home(id) {
  await p.goto(srv.url + "/?person=" + id);
  await btn(/Reports Awaiting action ·/).waitFor();
}
async function sentReport(id, title) {
  await home(id);
  await btn(/Reports Awaiting action/).click();
  await text(title).click();
  await main.getByRole("log").waitFor();
}
async function route(channel, peer) {
  await select("Channel", channel);
  await select("Send to", peer);
}
await p.setContent("<p>Local EMIS report</p>");
const pdf = { name: "activity.pdf", mimeType: "application/pdf", buffer: await p.pdf() };
const word = {
  name: "notes.docx",
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  buffer: Buffer.from(
    zipSync({
      "[Content_Types].xml": strToU8(
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ),
      "_rels/.rels": strToU8(
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ),
      "word/document.xml": strToU8(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Local test</w:t></w:r></w:p></w:body></w:document>',
      ),
    }),
  ),
};
const attach = (file) => main.locator("input[type=file]").setInputFiles(file);
async function download(file) {
  const [dl] = await Promise.all([p.waitForEvent("download"), btn(file.name).click()]);
  assert.equal(dl.suggestedFilename(), file.name);
  assert.deepEqual(readFileSync(await dl.path()), file.buffer);
}
async function post(action, body) {
  if (body) await main.locator("textarea").fill(body);
  await main.getByRole("button", { name: action, exact: true }).click();
  if (body) await main.getByRole("log").getByText(body, { exact: true }).waitFor();
}
try {
  await p.goto(srv.url + "/?person=Ada&app=admin-users");
  const rows = main.locator(".staff-row");
  await rows.nth(2).waitFor();
  for (const w of [320, 390, 768, 1024, 1440]) {
    await width(w);
    assert.ok(
      await main
        .locator(".emis-directory")
        .evaluate((table) => table.scrollWidth <= table.parentElement.clientWidth),
    );
  }
  assert.deepEqual(await main.locator(".account-label").allTextContents(), [
    "Active",
    "Pending",
    "Suspended",
  ]);
  await select("Account status", "PENDING");
  await rows.first().getByTitle("Resend Invitation").waitFor();
  assert.equal(await rows.count(), 1);
  await p.evaluate(() => {
    window.testActivated = true;
    window.dispatchEvent(new Event("focus"));
  });
  await rows.first().waitFor({ state: "detached" });
  await select("Account status", "ACTIVE");
  const activated = rows.filter({ hasText: "Casey Test" });
  await activated.getByTitle("Suspend account").waitFor();
  assert.equal(await activated.getByTitle("Resend Invitation").count(), 0);
  console.log("PASS staff refresh, status filters, responsive directory and actions");
  const homes = {
    Ola: "Operations Management",
    Grant: "Projects, Grants & Assets",
    Priya: "Procurement Management",
    Cam: "Compliance & Audit",
    Sam: "Welcome, Sam",
    Lea: "Welcome, Lea",
    Other: "Welcome, Other",
    Val: "Learning & engagement",
    Eden: "Executive Director",
    Hari: "People & attendance",
    Finn: "Finance activity",
    Mia: "Monitoring & evaluation",
    Tess: "Field activity",
    Noel: "Field activity",
    Ada: "Organisation overview",
    Ivy: "ICT & Marketing Lead",
    Enzo: "Enrollment & Recruitment",
    Pat: "Executive support",
  };
  for (const id of Object.keys(identities)) {
    await home(id);
    await text(homes[id]).waitFor();
    assert.doesNotMatch(
      await main.innerText(),
      /unavailable\. Refresh|could not be loaded|unable to load|something went wrong/i,
    );
    for (const w of [320, 390, 768, 1024, 1440]) await width(w);
    await btn(/Messages Unread/).click();
    await main.getByPlaceholder("Find a colleague").waitFor();
    const peer = id === "Sam" ? "Other" : "Sam";
    await text(peer).click();
    await post("Send", "Hello from " + id);
    await home(peer);
    await btn(/Messages Unread · [1-9]/).click();
    await text(id).click();
    await text("Hello from " + id).waitFor();
    console.log("PASS dashboard and direct message", id);
  }
  await p.getByLabel("Test identity").selectOption("Val");
  await btn(/Reports Submitted/).click();
  await text("Earlier VLC report").click();
  await text("Archived feedback").waitFor();
  console.log("PASS role switch and prior submissions");
  let i = 0;
  for (const [sender, channel, kind, ...chain] of [
    ["Sam", "operational", "Weekly report", "Lea", "Val", "Eden"],
    ["Sam", "hr", "Leave report", "Hari", "Eden"],
    ["Lea", "hr", "Attendance summary", "Hari"],
    ["Lea", "operational", "Financial report", "Finn", "Eden"],
    ["Val", "operational", "MEAL data", "Mia", "Eden"],
    ["Pat", "executive", "Meeting minutes", "Eden"],
    ["Tess", "operational", "Field report", "Noel", "Val", "Eden"],
    ["Ada", "hr", "Scope of work", "Hari"],
    ["Ivy", "operational", "Work plan", "Val"],
    ["Enzo", "operational", "Completed tasks", "Val"],
    ["Val", "executive", "Department report", "Eden"],
    ["Other", "operational", "Weekly report", "Lea"],
    ["Ola", "executive", "Executive briefing", "Eden"],
    ["Cam", "executive", "Meeting minutes", "Eden"],
    ["Grant", "operational", "Financial report", "Finn"],
    ["Priya", "operational", "Other report", "Finn"],
  ]) {
    const title = "Submission " + ++i;
    await home(sender);
    await btn(sender === "Val" ? /^Submit Report$/ : /New report Choose/).click();
    await route(channel, chain[0]);
    await select("Report type", kind);
    await main.getByLabel("Title").fill(title);
    await main.locator("[type=date]").first().fill("2026-12-06");
    await main.locator("[type=date]").last().fill("2026-12-11");
    if (i === 1) {
      await attach(pdf);
      await width(320);
    }
    await post("Submit", "Activity " + i);
    for (const [j, reviewer] of chain.entries()) {
      await sentReport(reviewer, title);
      if (i === 1 && j === 0) {
        await select("Review action", "return");
        await post("Return", "Please revise");
        await sentReport(sender, title);
        await post("Resubmit", "Revision");
        await sentReport(reviewer, title);
      }
      if (chain[j + 1]) {
        await select("Review action", "forward");
        await route(chain[j + 1] === "Eden" ? "executive" : "operational", chain[j + 1]);
        await post("Forward", "Forwarded by " + reviewer);
      } else {
        if (i === 1) {
          await download(pdf);
          await width(1024);
        }
        await select("Review action", "approve");
        await post("Approve", "Approved by " + reviewer);
      }
    }
    await sentReport(sender, title);
    await text("Approved by " + chain.at(-1)).waitFor();
    console.log("PASS", sender, kind, chain);
  }
  await home("Val");
  assert.match(await btn(/Reports Submitted/).innerText(), /\b3\b/);
  await btn(/Messages Unread/).click();
  await text("Eden").click();
  await attach(word);
  await post("Send", "Review this document");
  await home("Eden");
  await btn("Notifications").click();
  await p.getByText("Val sent you a message", { exact: true }).first().click();
  await text("Review this document").waitFor();
  await p.reload();
  await download(word);
  await home("Eden");
  await btn(/Messages Unread · 0/).waitFor();
  // Switch to a regular identity. An admin URL must resolve back to a staff home.
  await p.goto(srv.url + "/?person=Sam&app=super-admin");
  await text("Welcome, Sam").waitFor();
  assert.equal(new URL(p.url()).searchParams.get("app"), "staff-dashboard");
  assert.equal(await text("Organisation overview").count(), 0);
  const second = await context.newPage();
  second.setDefaultTimeout(6000);
  second.on("pageerror", (e) => errors.push(e.message));
  await second.goto(srv.url + "/?person=Hari");
  await second.getByRole("button", { name: /Messages Unread · 0/ }).waitFor();
  await btn(/Messages Unread/).click();
  await text("Hari").click();
  await post("Send", "Simultaneous sessions");
  await second.getByRole("button", { name: /Messages Unread · 1/ }).click();
  await second.getByText("Sam", { exact: true }).first().click();
  await second.getByRole("log").getByText("Simultaneous sessions", { exact: true }).waitFor();
  await second.locator("textarea").fill("Acknowledged");
  await second.getByRole("button", { name: "Send", exact: true }).click();
  await text("Acknowledged").waitFor();
  await main.locator('[aria-label="Read"]').first().waitFor();
  const original = (page) =>
    page.locator("[data-direction]").filter({ hasText: "Simultaneous sessions" });
  await original(second).getByRole("button", { name: "Reply to message" }).click();
  await second.getByRole("button", { name: "Cancel reply" }).waitFor();
  await original(p).getByRole("button", { name: "Delete message" }).click();
  await p.getByRole("button", { name: "Delete for everyone" }).click();
  await second.getByRole("log").getByText("This message was deleted").waitFor();
  assert.equal(await second.getByRole("button", { name: "Cancel reply" }).count(), 0);
  assert.equal(await original(second).count(), 0);
  await second.getByRole("log").getByText("Acknowledged", { exact: true }).waitFor();
  console.log("PASS sender recall clears recipient's active reply without reloading");
  console.log("PASS two open sessions, live reply, read receipt and restricted admin route");
  assert.deepEqual(errors, []);
  console.log("PASS notification link, reload, byte comparisons, read receipts and counts");
} catch (e) {
  console.log(
    p.url(),
    (await main.innerText({ timeout: 1000 }).catch(() => "")).slice(-490),
    errors.slice(0, 4),
  );
  throw e;
} finally {
  await b.close();
  await srv.close();
}
