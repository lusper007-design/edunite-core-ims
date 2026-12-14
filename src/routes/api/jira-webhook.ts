import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jira Cloud webhook receiver.
 * Authenticity is proven with the shared secret's HMAC-SHA256 over the raw body
 * (Jira sends `X-Hub-Signature: sha256=<hex>`). Nothing is trusted from the
 * payload until the signature matches, and every write is scoped to the task
 * that the stored issue mapping already points at.
 */
function signatureValid(raw: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const provided = header.startsWith("sha256=") ? header.slice(7) : header;
  const expected = createHmac("sha256", secret).update(raw, "utf8").digest("hex");
  const a = Buffer.from(provided.toLowerCase());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/jira-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

        const { data: config } = await db
          .from("emis_jira_config")
          .select("webhook_secret, sync_enabled, status_map")
          .eq("id", "default")
          .maybeSingle();
        const secret = String(config?.["webhook_secret"] ?? "");
        if (!secret) return json({ error: "Webhook is not configured" }, 503);
        if (!signatureValid(raw, request.headers.get("x-hub-signature"), secret)) {
          return json({ error: "Invalid signature" }, 401);
        }
        if (config?.["sync_enabled"] !== true) {
          return json({ ok: true, ignored: "synchronisation disabled" });
        }

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return json({ error: "Malformed payload" }, 400);
        }

        const issue = (payload["issue"] ?? {}) as Record<string, unknown>;
        const key = String(issue["key"] ?? "");
        if (!key) return json({ ok: true, ignored: "no issue key" });

        const { data: mapping } = await db
          .from("emis_jira_task_map")
          .select("task_id, department_code")
          .eq("jira_issue_key", key)
          .maybeSingle();
        if (!mapping) return json({ ok: true, ignored: "unmapped issue" });

        const taskId = String(mapping["task_id"]);
        const { data: task } = await db
          .from("emis_staff_tasks")
          .select("task_id, title, progression, priority, due_date, assigned_to_staff_id, comments")
          .eq("task_id", taskId)
          .maybeSingle();
        if (!task) return json({ ok: true, ignored: "task removed" });

        const patch: Record<string, unknown> = {};
        const statusMap = (config?.["status_map"] ?? {}) as Record<string, string>;
        const fields = (issue["fields"] ?? {}) as Record<string, unknown>;
        const changelog = (payload["changelog"] ?? {}) as Record<string, unknown>;
        const items = (changelog["items"] ?? []) as Array<Record<string, unknown>>;
        const event = String(payload["webhookEvent"] ?? "");
        let commentBody = "";

        for (const item of items) {
          const field = String(item["field"] ?? "");
          const to = item["toString"] ?? null;
          if (field === "status" && typeof to === "string") {
            const mapped = statusMap[to.toLowerCase()];
            if (mapped) patch["progression"] = mapped;
          } else if (field === "duedate" && typeof to === "string") {
            patch["due_date"] = to;
          } else if (field === "priority" && typeof to === "string") {
            patch["priority"] = to;
          } else if (field === "summary" && typeof to === "string") {
            patch["title"] = to.slice(0, 300);
          } else if (field === "description" && typeof to === "string") {
            patch["description"] = to.slice(0, 8000);
          } else if (field === "assignee" && typeof to === "string") {
            const { data: staff } = await db
              .from("emis_staff")
              .select("staff_id")
              .ilike("email", to)
              .maybeSingle();
            if (staff?.["staff_id"]) patch["assigned_to_staff_id"] = staff["staff_id"];
          }
        }

        if (event === "comment_created") {
          const comment = (payload["comment"] ?? {}) as Record<string, unknown>;
          commentBody = String(comment["body"] ?? "").slice(0, 8000);
          if (commentBody) {
            const existing = Array.isArray(task["comments"]) ? task["comments"] : [];
            patch["comments"] = [
              ...existing,
              {
                id: crypto.randomUUID(),
                author: String(((comment["author"] ?? {}) as Record<string, unknown>)["displayName"] ?? "Jira"),
                authorStaffId: null,
                text: commentBody,
                source: "jira",
                createdAt: new Date().toISOString(),
              },
            ];
          }
        }

        if (Object.keys(patch).length === 0) {
          return json({ ok: true, ignored: "no synchronisable change" });
        }

        const { error } = await db
          .from("emis_staff_tasks")
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq("task_id", taskId);
        if (error) {
          await db.from("emis_jira_events").insert({
            task_id: taskId,
            direction: "inbound",
            action: "webhook_update",
            status: "failed",
            message: error.message.slice(0, 500),
            jira_issue_key: key,
          });
          return json({ error: "Update rejected" }, 500);
        }

        await db.from("emis_jira_events").insert({
          task_id: taskId,
          direction: "inbound",
          action: event || "webhook_update",
          status: "success",
          message: `Applied ${Object.keys(patch).join(", ")}`.slice(0, 500),
          jira_issue_key: key,
        });
        await db
          .from("emis_jira_task_map")
          .update({ last_synced_at: new Date().toISOString(), sync_status: "synced", last_error: null })
          .eq("task_id", taskId);

        return json({ ok: true, taskId, applied: Object.keys(patch) });
      },
    },
  },
});
