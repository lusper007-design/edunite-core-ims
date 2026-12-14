/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Shared inbound (Jira -> IMS) translation used by the webhook receiver and by
 * the retry worker, so both paths apply exactly the same field mapping.
 *
 * Nothing here decides authority: the database function
 * `emis_jira_apply_inbound` only touches the task that the stored issue
 * mapping already points at, and sets the loop-prevention flag so the change is
 * never pushed back to Jira.
 */
type Db = SupabaseClient<any, "public", any>;

export function plainText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; content?: unknown[]; type?: string };
  if (typeof n.text === "string") return n.text;
  if (Array.isArray(n.content)) {
    return n.content.map(plainText).join(n.type === "paragraph" ? "\n" : "");
  }
  return "";
}

/** Jira status name (lower-cased) -> IMS progression. */
export function reverseStatusMap(statusMap: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [progression, jiraStatus] of Object.entries(statusMap)) {
    if (typeof jiraStatus === "string" && jiraStatus.trim()) {
      out[jiraStatus.trim().toLowerCase()] = progression;
    }
  }
  return out;
}

/**
 * Resolve a Jira assignee to an IMS staff id. The explicit administrator
 * mapping is authoritative; the staff directory is only a fallback.
 */
export async function resolveJiraAssignee(db: Db, value: string): Promise<string | null> {
  const needle = value.trim();
  if (!needle) return null;

  const { data: byAccount } = await db
    .from("emis_jira_user_map")
    .select("staff_id")
    .eq("jira_account_id", needle)
    .maybeSingle();
  if (byAccount?.["staff_id"]) return String(byAccount["staff_id"]);

  const { data: byEmail } = await db
    .from("emis_jira_user_map")
    .select("staff_id")
    .ilike("jira_email", needle)
    .maybeSingle();
  if (byEmail?.["staff_id"]) return String(byEmail["staff_id"]);

  const column = needle.includes("@") ? "email" : "full_name";
  const { data: staff } = await db
    .from("emis_staff")
    .select("staff_id")
    .ilike(column, needle)
    .eq("status", "active")
    .maybeSingle();
  return (staff?.["staff_id"] as string | undefined) ?? null;
}

/**
 * Translate a Jira webhook payload into the field patch understood by
 * `emis_jira_apply_inbound`. Returns an empty object when nothing changed.
 */
export async function buildInboundPatch(
  db: Db,
  payload: Record<string, unknown>,
  statusMap: Record<string, string>,
): Promise<Record<string, string>> {
  const issue = (payload["issue"] ?? {}) as Record<string, unknown>;
  const fields = (issue["fields"] ?? {}) as Record<string, unknown>;
  const changelog = (payload["changelog"] ?? {}) as Record<string, unknown>;
  const items = Array.isArray(changelog["items"])
    ? (changelog["items"] as Array<Record<string, unknown>>)
    : [];

  const patch: Record<string, string> = {};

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
      const staffId = await resolveJiraAssignee(db, to);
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
    if (typeof fields["duedate"] === "string") await applyChange("duedate", fields["duedate"]);
    if (typeof priority["name"] === "string") await applyChange("priority", priority["name"]);
    if (typeof fields["summary"] === "string") await applyChange("summary", fields["summary"]);
    const description = plainText(fields["description"]);
    if (description) await applyChange("description", description);
  }

  const event = String(payload["webhookEvent"] ?? "");
  if (event === "comment_created") {
    const comment = (payload["comment"] ?? {}) as Record<string, unknown>;
    const body = plainText(comment["body"]) || String(comment["body"] ?? "");
    if (body.trim()) patch["comment"] = body.slice(0, 8000);
  }

  return patch;
}

export interface InboundApplyResult {
  taskId: string | null;
  applied: boolean;
  reason: string;
}

/** Apply a translated patch through the guarded database function. */
export async function applyInboundPatch(
  db: Db,
  issueKey: string,
  patch: Record<string, string>,
  eventId: string,
  remoteUpdated?: string | null,
): Promise<{ result: InboundApplyResult | null; error: string | null }> {
  const args: Record<string, unknown> = {
    p_issue_key: issueKey,
    p_fields: patch,
    p_event_id: eventId,
  };
  if (remoteUpdated) args["p_remote_updated"] = remoteUpdated;

  const { data, error } = await db.rpc("emis_jira_apply_inbound", args);
  if (error) return { result: null, error: error.message };

  const row = (data ?? {}) as Record<string, unknown>;
  return {
    result: {
      taskId: (row["task_id"] as string | null) ?? null,
      applied: row["applied"] === true,
      reason: String(row["reason"] ?? "unknown"),
    },
    error: null,
  };
}
