import assert from "node:assert/strict";
import { chromium } from "playwright";
import { start } from "./server.mjs";
const server = await start();
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(7000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const log = page.getByRole("log");
async function open(person, peer) {
  await page.goto(server.url + "/?person=" + person + "&app=inbox-chat");
  await page.getByText(peer, { exact: true }).first().click();
  await button("Record voice note").waitFor();
}
async function send(body) {
  await page.getByLabel("Message", { exact: true }).fill(body);
  await button("Send").click();
  await log.getByText(body, { exact: true }).waitFor();
}
try {
  await open("Sam", "Val");
  await button("Pin chat").click();
  await button("Unpin chat").waitFor();
  await send("Are the attendance totals ready?");
  await open("Val", "Sam");
  await button("Pin chat").waitFor();
  await button("My messaging activity").click();
  await page.getByText("My last 7 days").waitFor();
  await button("My messaging activity").click();
  await button("Reply to message").click();
  await send("Yes, I have the figures.");
  await log.locator("blockquote").waitFor();
  await button("Record voice note").click();
  await button("Stop recording").waitFor();
  await page.getByText("0:01 / 3:00", { exact: true }).waitFor();
  await button("Stop recording").click();
  await page.getByLabel("Preview recording").waitFor();
  await button("Send").click();
  await button("Play voice note").waitFor();
  await open("Sam", "Val");
  await button("Unpin chat").waitFor();
  await button("Play voice note").click();
  const audio = log.locator("audio");
  await audio.waitFor();
  await audio.evaluate(async (a) => {
    await a.play();
  });
  await page.waitForFunction(() => document.querySelector('[role="log"] audio').currentTime > 0);
  assert.equal(await log.locator('[data-direction="sent"]').count(), 1);
  assert.equal(await log.locator('[data-direction="received"]').count(), 2);
  assert.match(await log.locator("blockquote").innerText(), /attendance totals/);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('[role="log"],fieldset')].every(
            (e) => e.scrollWidth <= e.clientWidth + 1,
          ),
      ),
    );
    if (process.env.CHAT_SCREENSHOTS)
      await page.screenshot({ path: "/tmp/chat-" + width + ".png" });
  }
  await button("Unpin chat").click();
  await button("Pin chat").waitFor();
  await button("Record voice note").click();
  await button("Stop recording").waitFor();
  await button("Cancel recording").click();
  await page.setViewportSize({ width: 320, height: 740 });
  const trash = (direction) =>
    log
      .locator('[data-direction="' + direction + '"]')
      .getByRole("button", { name: "Delete message" });
  await trash("received").last().click();
  assert.equal(await button("Delete for everyone").count(), 0);
  await button("Cancel").click();
  await button("Play voice note").or(log.locator("audio")).first().waitFor();
  await trash("sent").first().click();
  await button("Delete for everyone").click();
  await log.getByText("You deleted this message").waitFor();
  assert.equal(await log.locator("blockquote").count(), 0);
  await open("Val", "Sam");
  await log.getByText("This message was deleted").waitFor();
  assert.equal(await log.locator("blockquote").count(), 0);
  await trash("sent").last().click();
  await button("Delete for everyone").click();
  await log.getByText("You deleted this message").waitFor();
  await open("Sam", "Val");
  await log.getByText("This message was deleted").waitFor();
  assert.equal(await button("Play voice note").count(), 0);
  await trash("received").first().click();
  await button("Delete for me").click();
  await log.getByText("Yes, I have the figures.").waitFor({ state: "hidden" });
  await open("Sam", "Val");
  assert.equal(await log.getByText("Yes, I have the figures.").count(), 0);
  await open("Val", "Sam");
  await log.getByText("Yes, I have the figures.").waitFor();
  console.log("PASS mobile cancel, recall, voice removal, quote removal, personal hide and reload");
  await button("Record voice note").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS private pins, quote across reload, sent and received, microphone, preview, send, playback, cancel and responsive chat",
  );
} catch (e) {
  console.error(errors, (await page.locator("main").innerText()).slice(-400));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
