import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jira Cloud webhook receiver.
 *
 * Authenticity is proven with the shared secret's HMAC-SHA256 over the raw body
 * (Jira sends `X-Hub-Signature: sha256=<hex>`). Nothing is trusted from the
 * payload until the signature matches, and every write goes through
 * `emis_jira_apply_inbound`, which only touches the task that the stored issue
 * mapping already points at and sets the loop-prevention flag so the change is
 * never pushed back to Jira.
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

/** Jira status name (lower-cased) -> IMS progression. */
function reverseStatusMap(statusMap: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [progression, jiraStatus] of Object.entries(statusMap)) {
    if (typeof jiraStatus === "string" && jiraStatus.trim()) {
      out[jiraStatus.trim().toLowerCase()] = progression;
    }
  }
  return out;
}

function plainText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; content?: unknown[]; type?: string };
  if (typeof n.text === "string") return n.text;
  if (Array.isArray(n.content)) {
    return n.content.map(plainText).join(n.type === "paragraph" ? "\n" : "");
  }
  return "";
}

export const Route = createFileRoute("/api/jira-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

        const { data: config } = await db
          .from("emis_jira_config")
          .select("webhook_secret, sync_enabled, inbound_enabled, status_map")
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
        if (config?.["inbound_enabled"] !== true) {
          return json({ ok: true, ignored: "two-way synchronisation disabled" });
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

        // Idempotency: the same delivery must never be applied twice.
        const eventId =
          request.headers.get("x-atlassian-webhook-identifier") ??
          createHmac("sha256", "jira-webhook").update(raw, "utf8").digest("hex");

        const { error: seenError } = await db
          .from("emis_jira_webhook_events")
          .insert({ event_id: eventId, issue_key: key, status: "received", payload });
        if (seenError) {
          if (seenError.code === "23505") return json({ ok: true, ignored: "duplicate delivery" });
          return json({ error: "Could not record delivery" }, 500);
        }

        const finish = async (
          status: string,
          message: string,
          body: Record<string, unknown>,
          httpStatus = 200,
        ) => {
          await db
            .from("emis_jira_webhook_events")
            .update({
              status,
              message: message.slice(0, 500),
              processed_at: new Date().toISOString(),
            })
            .eq("event_id", eventId);
          // Keep the connection health row current so administrators can see
          // webhook activity without reading the event log.
          await db
            .from("emis_jira_config")
            .update({
              last_webhook_at: new Date().toISOString(),
              last_webhook_status: status,
              last_webhook_error: status === "failed" ? message.slice(0, 500) : null,
            })
            .eq("id", "default");
          return json(body, httpStatus);
        };

        const { data: link } = await db
          .from("emis_jira_task_links")
          .select("task_id")
          .eq("jira_issue_key", key)
          .maybeSingle();
        if (!link?.["task_id"]) {
          return finish("skipped", "Unmapped issue", { ok: true, ignored: "unmapped issue" });
        }
        const taskId = String(link["task_id"]);

        const statusMap = reverseStatusMap(
          (config?.["status_map"] ?? {}) as unknown as Record<string, unknown>,
        );
        const fields = (issue["fields"] ?? {}) as Record<string, unknown>;
        const changelog = (payload["changelog"] ?? {}) as Record<string, unknown>;
        const items = Array.isArray(changelog["items"])
          ? (changelog["items"] as Array<Record<string, unknown>>)
          : [];
        const event = String(payload["webhookEvent"] ?? "");

        const patch: Record<string, string> = {};

        const resolveStaff = async (value: string): Promise<string | null> => {
          const column = value.includes("@") ? "email" : "full_name";
          const { data: staff } = await db
            .from("emis_staff")
            .select("staff_id")
            .ilike(column, value)
            .eq("status", "active")
            .maybeSingle();
          return (staff?.["staff_id"] as string | undefined) ?? null;
        };

        const applyChange = async (field: string, to: unknown) => {
          if (field === "status" && typeof to === "string") {
            const mapped = statusMap[to.trim().toLowerCase()];
            if (mapped) patch["progression"] = mapped;
          } else if (field === "duedate") {
            patch["due_date"] = typeof to === "string" ? to : "";
          } else if (field === "priority" && typeof to === "string") {
            patch["priority"] = to.slice(0, 40);
          } else if (field === "summary" && typeof to === "string") {
            patch["title"] = to.slice(0, 300);
          } else if (field === "description" && typeof to === "string") {
            patch["description"] = to.slice(0, 8000);
          } else if (field === "assignee" && typeof to === "string" && to.trim()) {
            const staffId = await resolveStaff(to.trim());
            if (staffId) patch["assignee_staff_id"] = staffId;
          }
        };

        if (items.length > 0) {
          for (const item of items) {
            await applyChange(String(item["field"] ?? ""), item["toString"] ?? null);
          }
        } else {
          // No changelog (e.g. issue_created): fall back to the issue snapshot.
          const status = (fields["status"] ?? {}) as Record<string, unknown>;
          const priority = (fields["priority"] ?? {}) as Record<string, unknown>;
          if (typeof status["name"] === "string") await applyChange("status", status["name"]);
          if (typeof fields["duedate"] === "string")
            await applyChange("duedate", fields["duedate"]);
          if (typeof priority["name"] === "string") await applyChange("priority", priority["name"]);
          if (typeof fields["summary"] === "string")
            await applyChange("summary", fields["summary"]);
          const description = plainText(fields["description"]);
          if (description) await applyChange("description", description);
        }

        if (event === "comment_created") {
          const comment = (payload["comment"] ?? {}) as Record<string, unknown>;
          const body = plainText(comment["body"]) || String(comment["body"] ?? "");
          if (body.trim()) patch["comment"] = body.slice(0, 8000);
        }

        if (Object.keys(patch).length === 0) {
          return finish("skipped", "No synchronisable change", {
            ok: true,
            ignored: "no synchronisable change",
          });
        }

        const remoteUpdated = String(payload["timestamp"] ?? "");
        const rpcArgs: {
          p_issue_key: string;
          p_fields: Record<string, string>;
          p_remote_updated?: string;
          p_event_id?: string;
        } = { p_issue_key: key, p_fields: patch, p_event_id: eventId };
        if (remoteUpdated) rpcArgs.p_remote_updated = remoteUpdated;

        const { data: applied, error: rpcError } = await db.rpc("emis_jira_apply_inbound", rpcArgs);
        if (rpcError) {
          await db.from("emis_jira_sync_log").insert({
            task_id: taskId,
            direction: "inbound",
            action: event || "webhook_update",
            status: "failed",
            message: rpcError.message.slice(0, 500),
            event_id: eventId,
          });
          return finish("failed", rpcError.message, { error: "Update rejected" }, 500);
        }
        if (!applied) {
          return finish("skipped", "Task removed", { ok: true, ignored: "task removed" });
        }

        await db.from("emis_jira_sync_log").insert({
          task_id: taskId,
          direction: "inbound",
          action: event || "webhook_update",
          status: "ok",
          message: `Applied ${Object.keys(patch).join(", ")}`.slice(0, 500),
          event_id: eventId,
        });

        return finish("processed", `Applied ${Object.keys(patch).join(", ")}`, {
          ok: true,
          taskId,
          applied: Object.keys(patch),
        });
      },
    },
  },
});
