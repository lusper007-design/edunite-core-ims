import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Json } from "@/integrations/supabase/types";
import {
  applyInboundPatch,
  buildInboundPatch,
  reverseStatusMap,
} from "@/lib/jira/inbound.server";

/**
 * Jira Cloud webhook receiver.
 *
 * Authenticity is proven with the shared secret's HMAC-SHA256 over the raw body
 * (Jira sends `X-Hub-Signature: sha256=<hex>`). Nothing is trusted from the
 * payload until the signature matches, and every write goes through
 * `emis_jira_apply_inbound`, which only touches the task that the stored issue
 * mapping already points at and sets the loop-prevention flag so the change is
 * never pushed back to Jira.
 *
 * Field translation lives in `@/lib/jira/inbound.server` so the receiver and
 * any retry worker apply exactly the same mapping.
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

        const { error: seenError } = await db.from("emis_jira_webhook_events").insert({
          event_id: eventId,
          issue_key: key,
          status: "received",
          payload: payload as unknown as Json,
        });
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
              webhook_last_event_at: new Date().toISOString(),
              webhook_last_status: status,
              webhook_last_message: status === "failed" ? message.slice(0, 500) : null,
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

        const patch = await buildInboundPatch(
          db,
          payload,
          reverseStatusMap((config?.["status_map"] ?? {}) as unknown as Record<string, unknown>),
        );
        if (Object.keys(patch).length === 0) {
          return finish("skipped", "No synchronisable change", {
            ok: true,
            ignored: "no synchronisable change",
          });
        }

        const event = String(payload["webhookEvent"] ?? "");
        const remoteUpdated = String(payload["timestamp"] ?? "");

        const { result, error: rpcError } = await applyInboundPatch(
          db,
          key,
          patch,
          eventId,
          remoteUpdated || null,
        );

        if (rpcError || !result) {
          const message = rpcError ?? "Update rejected";
          await db.from("emis_jira_sync_log").insert({
            task_id: taskId,
            direction: "inbound",
            action: event || "webhook_update",
            status: "failed",
            message: message.slice(0, 500),
            event_id: eventId,
          });
          return finish("failed", message, { error: "Update rejected" }, 500);
        }

        if (!result.applied) {
          const reason = result.reason;
          const ignored =
            reason === "duplicate"
              ? "duplicate event"
              : reason === "stale"
                ? "older than the last applied change"
                : reason === "task_removed"
                  ? "task removed"
                  : reason;
          return finish("skipped", `Not applied: ${ignored}`, { ok: true, ignored });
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
