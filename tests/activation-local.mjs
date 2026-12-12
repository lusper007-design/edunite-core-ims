import { mock } from "bun:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
const id = "00000000-0000-4000-8000-000000000045";
let enabled = true,
  email = "test@example.invalid",
  status = "pending",
  writes = [];
const admin = createClient("https://qa.example.invalid", "local", {
  auth: { persistSession: false },
  global: {
    fetch: async (path, init) => {
      const u = new URL(path),
        table = u.pathname.split("/").at(-1),
        q = Object.fromEntries(u.searchParams);
      if (table === id) return Response.json({ id, email });
      if (table === "emis_staff_auth_bindings") {
        assert.equal(q.auth_user_id, "eq." + id);
        assert.equal(q.is_active, "eq.true");
        return Response.json(enabled ? [{ staff_id: "qa" }] : []);
      }
      if (table === "emis_staff") return Response.json({ status: "active" });
      if (table === "emis_invitations") {
        assert.equal(q.staff_id, "eq.qa");
        if (init.method === "PATCH") {
          assert.equal(q.id, "eq.inv");
          assert.equal(q.activation_status, "eq.pending");
          assert.match(q.expires_at, /^gt\./);
          writes.push(JSON.parse(init.body));
          return new Response(null, { status: 204 });
        }
        assert.equal(q.limit, "1");
        assert.equal(q.order, "created_at.desc");
        return Response.json([
          { id: "inv", email: "TEST@example.invalid", activation_status: status },
        ]);
      }
      throw Error(table);
    },
  },
});
mock.module("@tanstack/react-start", () => ({
  createServerFn: () => ({ middleware: () => ({ handler: (fn) => fn }) }),
}));
mock.module("@/lib/safe-admin.server", () => ({ getSafeAdmin: async () => admin }));
mock.module("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
const { acceptMyInvitationFn: invoke } =
  await import("../src/lib/invitation-acceptance.functions.ts");
const run = async () => assert.equal((await invoke({ context: { userId: id } })).ok, true);
await run();
assert.equal(writes[0].activation_status, "active");
status = "active";
await run();
status = "revoked";
await run();
status = "pending";
email = "wrong@example.invalid";
await run();
enabled = false;
email = "test@example.invalid";
await run();
assert.equal(writes.length, 1);
console.log("PASS activation handler: scoped update, duplicate, revoked, mismatch and suspended");
