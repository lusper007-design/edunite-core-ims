import { identities } from "./identities.mjs";
import assert from "node:assert/strict";
import { fixture } from "./database.mjs";
const { db, as, rpc } = await fixture();
const report = {
  title: "Weekly update",
  kind: "Weekly report",
  from: "2026-12-06",
  to: "2026-12-11",
  body: "Completed activities",
  channel: "operational",
  peer: "Lea",
};
async function upload(person, ext) {
  await as(person);
  const path = (
    await db.query("select auth.uid()::text||'/'||gen_random_uuid()::text||'.'||$1 as path", [ext])
  ).rows[0].path;
  await db.query("insert into storage.objects(bucket_id,name) values ('emis-inbox',$1)", [path]);
  return { path, filename: "Report." + ext };
}
async function canRead(person, file) {
  await as(person);
  return (
    (await db.query("select name from storage.objects where name=$1", [file.path])).rows.length ===
    1
  );
}
const list = async (person) => (await rpc(person, "list")).reports;
const file = await upload("Sam", "pdf");
const { id } = await rpc("Sam", "draft", { ...report, body: "", files: [file] });
assert.equal((await list("Lea")).length, 0);
assert.equal(await canRead("Lea", file), false);
await assert.rejects(rpc("Sam", "submit", { ...report, peer: "Other" }));
await assert.rejects(rpc("Sam", "submit", { ...report, channel: "executive" }));
await assert.rejects(rpc("Sam", "submit", { ...report, to: "2026-01-01" }));
await rpc("Sam", "submit", { id });
assert.equal(await canRead("Lea", file), true);
await assert.rejects(rpc("Other", "history", { id }));
await assert.rejects(rpc("Sam", "approve", { id }));
await assert.rejects(rpc("Lea", "return", { id }));
await rpc("Lea", "review", { id });
await rpc("Lea", "comment", { id, body: "Clarify the date" });
await rpc("Lea", "return", { id, body: "Update date" });
await rpc("Sam", "resubmit", { id, body: "Corrected" });
await rpc("Lea", "forward", { id, peer: "Val", channel: "operational" });
await assert.rejects(rpc("Lea", "approve", { id }));
await rpc("Val", "forward", { id, peer: "Eden", channel: "executive" });
assert.equal(await canRead("Eden", file), true);
await rpc("Eden", "approve", { id });
await assert.rejects(rpc("Eden", "reject", { id, body: "Duplicate" }));
for (const person of ["Sam", "Lea", "Val", "Eden"]) {
  assert.equal((await list(person)).find((r) => r.id === id).state, "approved");
  assert.equal((await rpc(person, "history", { id })).length, 9);
}
assert.equal(await canRead("Other", file), false);
assert.equal((await list("Other")).length, 0);
console.log(
  "PASS draft → supervisor → department → executive, corrections, history, document permissions",
);
for (const [sender, via, final, channel, kind] of [
  ["Sam", "Hari", "Eden", "hr", "Leave report"],
  ["Lea", "Hari", "Eden", "hr", "Attendance summary"],
  ["Lea", "Finn", "Eden", "operational", "Financial report"],
  ["Val", "Mia", "Eden", "operational", "MEAL data"],
  ["Tess", "Noel", "Val", "operational", "Field report"],
  ["Pat", "Eden", null, "executive", "Meeting minutes"],
]) {
  const { id } = await rpc(sender, "submit", { ...report, peer: via, channel, kind });
  if (final)
    await rpc(via, "forward", {
      id,
      peer: final,
      channel: final === "Val" ? "operational" : "executive",
    });
  await rpc(final ?? via, "accept", { id });
  assert.equal((await list(sender)).find((r) => r.id === id).state, "accepted");
  console.log("PASS", kind, sender, via, final ?? "");
}
const doc = await upload("Sam", "docx");
await assert.rejects(rpc("Other", "send", { peer: "Eden", files: [doc] }));
await rpc("Sam", "send", { peer: "Eden", files: [doc] });
assert.equal(await canRead("Eden", doc), true);
assert.equal(await canRead("Lea", doc), false);
assert.equal((await rpc("Eden", "chat", { peer: "Sam" }))[0].files[0].path, doc.path);
assert.ok((await rpc("Sam", "chat", { peer: "Eden" }))[0].read_at);
await rpc("Eden", "send", { peer: "Sam", body: "Received" });
assert.equal((await rpc("Sam", "chat", { peer: "Eden" })).length, 2);
await assert.rejects(rpc("Sam", "send", { peer: "Other", files: [doc] }));
await db.exec("reset role");
assert.equal(
  (
    await db.query(
      "select count(*)::int n from emis_notifications where record_type='inbox_chat' and read_at is not null",
    )
  ).rows[0].n,
  2,
);
assert.equal(
  (
    await db.query(
      "select count(*)::int n from emis_notifications where recipient_staff_id='Other'",
    )
  ).rows[0].n,
  0,
);
const ccReport = await rpc("Lea", "submit", { ...report, peer: "Val", cc: "Finn" });
await assert.rejects(rpc("Finn", "accept", ccReport));
assert.equal((await rpc("Finn", "history", ccReport)).length, 1);
await rpc("Val", "accept", ccReport);
const consolidated = {
  ...report,
  kind: "Consolidated report",
  channel: "executive",
  peer: "Eden",
  sources: [ccReport.id],
};
await assert.rejects(rpc("Finn", "submit", consolidated));
const summary = await rpc("Val", "submit", consolidated);
assert.equal((await list("Eden")).find((r) => r.id === summary.id).included, 1);
await assert.rejects(rpc("Eden", "history", ccReport));
await rpc("Eden", "reject", { ...summary, body: "Missing data" });
assert.equal((await list("Val")).find((r) => r.id === summary.id).state, "rejected");
console.log("PASS read-only copy, consolidated reports, rejection and source privacy");
let sent = 0;
for (const sender of Object.keys(identities)) {
  for (const peer of (await rpc(sender, "list")).people.filter((p) => p.id !== sender)) {
    sent++;
    const body = sender + " to " + peer.id;
    await rpc(sender, "send", { peer: peer.id, body });
    assert.equal((await rpc(peer.id, "summary")).messages, 1);
    assert.equal((await rpc(peer.id, "chat", { peer: sender })).at(-1).body, body);
    assert.equal((await rpc(peer.id, "summary")).messages, 0);
  }
}
assert.equal(sent, Object.keys(identities).length * (Object.keys(identities).length - 1));
console.log("PASS", sent, "directed conversations with unread counts");
await db.exec("reset role");
const voice = await upload("Sam", "webm");
const original = await rpc("Sam", "send", { peer: "Eden", body: "Voice note", files: [voice] });
await assert.rejects(
  rpc("Sam", "send", { peer: "Val", body: "Wrong thread", replyTo: original.id }),
);
await assert.rejects(
  rpc("Val", "send", { peer: "Sam", body: "Wrong actor", replyTo: original.id }),
);
await rpc("Eden", "send", { peer: "Sam", body: "Thanks", replyTo: original.id });
assert.equal((await rpc("Sam", "chat", { peer: "Eden", limit: 1 }))[0].quote.id, original.id);
await rpc("Sam", "pin", { peer: "Eden", pinned: true });
assert.deepEqual((await rpc("Sam", "list")).pins, ["Eden"]);
assert.deepEqual((await rpc("Eden", "list")).pins, []);
assert.ok(await canRead("Eden", voice));
assert.ok(!(await canRead("Val", voice)));
console.log("PASS private voice note, pin isolation and cross-chat reply restrictions");
const remove = (person, id, scope) => rpc(person, "delete_message", { id, scope });
const chat = (person, peer) => rpc(person, "chat", { peer });
const visibleRow = async (person, id) => {
  await as(person);
  return (await db.query("select body from public.emis_messages where id=$1", [id])).rows;
};
await assert.rejects(remove("Eden", original.id, "everyone"));
await assert.rejects(remove("Val", original.id, "me"));
await assert.rejects(remove("Val", original.id, "everyone"));
await assert.rejects(remove("Sam", original.id, "invalid"));
await remove("Eden", original.id, "me");
assert.equal(
  (await chat("Eden", "Sam")).some((e) => e.id === original.id),
  false,
);
assert.equal((await chat("Eden", "Sam")).at(-1).quote, null);
assert.deepEqual(await visibleRow("Eden", original.id), []);
assert.equal(await canRead("Eden", voice), false);
assert.equal(await canRead("Sam", voice), true);
assert.equal((await chat("Sam", "Eden")).at(-1).quote.id, original.id);
await assert.rejects(rpc("Eden", "send", { peer: "Sam", replyTo: original.id, body: "Hidden" }));
await remove("Sam", original.id, "everyone");
await remove("Sam", original.id, "everyone");
assert.equal(await canRead("Sam", voice), false);
assert.equal((await chat("Sam", "Eden")).at(-1).quote, null);
const pdf = await upload("Sam", "pdf");
const prior = await rpc("Sam", "send", { peer: "Val", body: "Keep this" });
const mistake = await rpc("Sam", "send", { peer: "Val", body: "Wrong file", files: [pdf] });
assert.equal((await rpc("Val", "summary")).messages, 2);
await remove("Sam", mistake.id, "everyone");
assert.equal((await rpc("Val", "summary")).messages, 1);
const stats = (await rpc("Val", "list")).chats.find((c) => c.person === "Sam");
assert.equal(stats.unread, 1);
assert.equal(stats.preview, "This message was deleted");
await db.exec("reset role");
assert.deepEqual(
  (
    await db.query(
      "select inbox_message_id from emis_notifications where inbox_message_id in ($1,$2)",
      [prior.id, mistake.id],
    )
  ).rows,
  [{ inbox_message_id: prior.id }],
);
for (const person of ["Val", "Sam"]) {
  const item = (await chat(person, person === "Val" ? "Sam" : "Val")).find(
    (e) => e.id === mistake.id,
  );
  assert.ok(item.deleted && !item.files && !item.quote);
  assert.equal(item.body, "This message was deleted");
  assert.equal(await canRead(person, pdf), false);
  assert.deepEqual(await visibleRow(person, mistake.id), [{ body: "This message was deleted" }]);
}
await assert.rejects(rpc("Val", "send", { peer: "Sam", replyTo: mistake.id, body: "Recalled" }));
await assert.rejects(rpc("Sam", "send", { peer: "Eden", files: [pdf] }));
const local = await rpc("Sam", "send", { peer: "Val", body: "Private hide" });
await remove("Sam", local.id, "me");
assert.equal((await rpc("Val", "summary")).messages, 1);
assert.equal(
  (await rpc("Sam", "list")).chats.find((c) => c.person === "Val").preview,
  "This message was deleted",
);
assert.equal((await chat("Val", "Sam")).at(-1).body, "Private hide");
assert.deepEqual(await visibleRow("Sam", local.id), []);
assert.equal((await rpc("Sam", "chat", { peer: "Val", limit: 1 }))[0].id, mistake.id);
console.log(
  "PASS personal hides, sender-only recall, RLS, PDFs, voice, previews, notifications and reply privacy",
);
await db.exec("reset role");
await db.exec("update emis_staff_auth_bindings set is_active=false where staff_id='Eden'");
await assert.rejects(rpc("Eden", "list"));
assert.equal(await canRead("Eden", doc), false);
assert.equal(await canRead("Eden", voice), false);
console.log("PASS chat, receipts, notifications, rollback, revoked access");
await db.close();
