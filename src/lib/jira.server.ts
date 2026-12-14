/**
 * Jira Cloud REST API integration (server only).
 *
 * All Jira traffic happens here, on the server, using credentials stored in
 * public.emis_jira_config which is readable only by the service role. Nothing in
 * this module is ever shipped to the browser.
 */
import { getAdminDbClient } from "@/lib/server-guards";

/* eslint-disable @typescript-eslint/no-explicit-any */

type Db = {
  from: (table: string) => any;
};

async function db(): Promise<Db> {
  return (await getAdminDbClient()) as unknown as Db;
}

export interface JiraConfig {
  siteUrl: string;
  email: string;
  token: string;
  webhookSecret: string;
  defaultProjectKey: string;
  defaultIssueType: string;
  syncEnabled: boolean;
  statusMap: Record<string, string>;
}

export const DEFAULT_STATUS_MAP: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  pending_review: "In Review",
  done: "Done",
};

export interface JiraResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export async function loadJiraConfig(): Promise<JiraConfig | null> {
  const client = await db();
  const { data } = await client
    .from("emis_jira_config")
    .select("*")
    .eq("id", "default")
    .maybeSingle();
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const siteUrl = String(row["site_url"] ?? "").replace(/\/+$/, "");
  const email = String(row["account_email"] ?? "");
  const token = String(row["api_token"] ?? "");
  if (!siteUrl || !email || !token) return null;
  const map = (row["status_map"] ?? {}) as Record<string, string>;
  return {
    siteUrl,
    email,
    token,
    webhookSecret: String(row["webhook_secret"] ?? ""),
    defaultProjectKey: String(row["default_project_key"] ?? ""),
    defaultIssueType: String(row["default_issue_type"] ?? "Task"),
    syncEnabled: row["sync_enabled"] === true,
    statusMap: { ...DEFAULT_STATUS_MAP, ...map },
  };
}

function basicAuth(cfg: JiraConfig): string {
  return `Basic ${btoa(`${cfg.email}:${cfg.token}`)}`;
}

export async function jiraRequest<T = unknown>(
  cfg: JiraConfig,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<JiraResult<T>> {
  const url = `${cfg.siteUrl}${path}`;
  try {
    const res = await fetch(url, {
      method: init.method ?? "GET",
      headers: {
        Authorization: basicAuth(cfg),
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    });
    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    if (!res.ok) {
      const detail =
        parsed && typeof parsed === "object"
          ? JSON.stringify(parsed).slice(0, 500)
          : String(parsed ?? "").slice(0, 500);
      return { ok: false, status: res.status, data: null, error: `Jira ${res.status}: ${detail}` };
    }
    return { ok: true, status: res.status, data: parsed as T, error: null };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : "Jira request failed",
    };
  }
}

export async function testJiraConnection(
  cfg: JiraConfig,
): Promise<{ ok: boolean; message: string }> {
  const me = await jiraRequest<{ displayName?: string; emailAddress?: string }>(
    cfg,
    "/rest/api/3/myself",
  );
  if (!me.ok) return { ok: false, message: me.error ?? "Connection failed" };
  const name = me.data?.displayName ?? me.data?.emailAddress ?? "Jira user";
  const projects = await jiraRequest<Array<{ key: string; name: string }>>(
    cfg,
    "/rest/api/3/project/search?maxResults=5",
  );
  const count = Array.isArray(projects.data) ? projects.data.length : 0;
  return {
    ok: true,
    message: `Connected as ${name}. ${count > 0 ? `${count} project(s) visible.` : "No projects visible."}`,
  };
}

/* ------------------------------------------------------------------ */
/* Outbound: IMS task -> Jira                                          */
/* ------------------------------------------------------------------ */

interface TaskRow {
  task_id: string;
  title: string | null;
  description: string | null;
  progression: string | null;
  priority: string | null;
  due_date: string | null;
  start_date: string | null;
  assigned_to_staff_id: string | null;
  staff_id: string | null;
  department_code: string | null;
  comments: unknown;
}

async function projectForDepartment(
  cfg: JiraConfig,
  departmentCode: string | null,
): Promise<{ projectKey: string; issueType: string } | null> {
  const client = await db();
  if (departmentCode) {
    const { data } = await client
      .from("emis_jira_department_map")
      .select("project_key, issue_type, is_enabled")
      .eq("department_code", departmentCode)
      .maybeSingle();
    const row = data as Record<string, unknown> | null;
    if (row && row["is_enabled"] === true && row["project_key"]) {
      return {
        projectKey: String(row["project_key"]),
        issueType: String(row["issue_type"] ?? cfg.defaultIssueType),
      };
    }
  }
  if (!cfg.defaultProjectKey) return null;
  return { projectKey: cfg.defaultProjectKey, issueType: cfg.defaultIssueType };
}

async function staffEmail(staffId: string | null): Promise<string | null> {
  if (!staffId) return null;
  const client = await db();
  const { data } = await client
    .from("emis_staff_auth_bindings")
    .select("auth_user_id, is_active")
    .eq("staff_id", staffId)
    .eq("is_active", true)
    .maybeSingle();
  const authUserId = (data as Record<string, unknown> | null)?.["auth_user_id"];
  if (!authUserId) return null;
  const admin = await getAdminDbClient();
  const { data: userRes } = await admin.auth.admin.getUserById(String(authUserId));
  return userRes?.user?.email ?? null;
}

async function jiraAccountId(cfg: JiraConfig, email: string): Promise<string | null> {
  const found = await jiraRequest<Array<{ accountId: string; emailAddress?: string }>>(
    cfg,
    `/rest/api/3/user/search?query=${encodeURIComponent(email)}&maxResults=1`,
  );
  if (!found.ok || !Array.isArray(found.data) || found.data.length === 0) return null;
  return found.data[0]?.accountId ?? null;
}

function adf(text: string): unknown {
  const paragraphs = text.split(/\n{2,}/).map((block) => ({
    type: "paragraph",
    content: block.trim() ? [{ type: "text", text: block.trim().slice(0, 30000) }] : [],
  }));
  return { type: "doc", version: 1, content: paragraphs };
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

async function transitionTo(
  cfg: JiraConfig,
  issueKey: string,
  targetStatus: string,
): Promise<string | null> {
  const res = await jiraRequest<{ transitions: Array<{ id: string; to?: { name?: string } }> }>(
    cfg,
    `/rest/api/3/issue/${issueKey}/transitions`,
  );
  if (!res.ok || !res.data) return res.error;
  const wanted = targetStatus.toLowerCase();
  const match = (res.data.transitions ?? []).find(
    (t) => (t.to?.name ?? "").toLowerCase() === wanted,
  );
  if (!match) return null; // No transition available; status stays as-is.
  const applied = await jiraRequest(cfg, `/rest/api/3/issue/${issueKey}/transitions`, {
    method: "POST",
    body: { transition: { id: match.id } },
  });
  return applied.ok ? null : applied.error;
}

export async function logJiraEvent(
  eventId: string,
  taskId: string | null,
  direction: "outbound" | "inbound",
  action: string,
  outcome: string,
  message: string | null,
): Promise<void> {
  const client = await db();
  await client.from("emis_jira_sync_events").insert({
    event_id: eventId,
    task_id: taskId,
    direction,
    action,
    outcome,
    message: message ? message.slice(0, 1000) : null,
  });
}

async function markLink(taskId: string, patch: Record<string, unknown>): Promise<void> {
  const client = await db();
  await client
    .from("emis_jira_task_links")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("task_id", taskId);
}

export interface SyncOutcome {
  taskId: string;
  state: "synced" | "failed" | "skipped";
  message: string;
  issueKey?: string;
}

export async function syncTask(taskId: string): Promise<SyncOutcome> {
  const cfg = await loadJiraConfig();
  if (!cfg || !cfg.syncEnabled) {
    return { taskId, state: "skipped", message: "Jira synchronisation is not enabled." };
  }
  const client = await db();
  const { data: taskData } = await client
    .from("emis_staff_tasks")
    .select(
      "task_id, title, description, progression, priority, due_date, start_date, assigned_to_staff_id, staff_id, department_code, comments",
    )
    .eq("task_id", taskId)
    .maybeSingle();
  const task = taskData as TaskRow | null;
  if (!task) return { taskId, state: "skipped", message: "Task no longer exists." };

  const { data: linkData } = await client
    .from("emis_jira_task_links")
    .select("*")
    .eq("task_id", taskId)
    .maybeSingle();
  const link = linkData as Record<string, unknown> | null;

  const target = await projectForDepartment(cfg, task.department_code);
  if (!target) {
    const message = "No Jira project configured for this department.";
    await markLink(taskId, { sync_state: "skipped", last_error: message });
    await logJiraEvent(
      `out-${taskId}-${Date.now()}`,
      taskId,
      "outbound",
      "skip",
      "skipped",
      message,
    );
    return { taskId, state: "skipped", message };
  }

  const statusName = cfg.statusMap[task.progression ?? "todo"] ?? "To Do";
  const assigneeEmail = await staffEmail(task.assigned_to_staff_id ?? task.staff_id);
  const accountId = assigneeEmail ? await jiraAccountId(cfg, assigneeEmail) : null;

  const fields: Record<string, unknown> = {
    summary: (task.title ?? "Untitled task").slice(0, 250),
    description: adf(task.description ?? ""),
    labels: [task.department_code ?? "ims"],
  };
  if (accountId) fields["assignee"] = { accountId };
  if (task.due_date) fields["duedate"] = task.due_date;
  const priorityMap: Record<string, string> = { high: "High", medium: "Medium", low: "Low" };
  const priorityName = priorityMap[(task.priority ?? "").toLowerCase()];
  if (priorityName) fields["priority"] = { name: priorityName };

  let issueKey = typeof link?.["jira_issue_key"] === "string" ? link["jira_issue_key"] : null;
  let issueId = typeof link?.["jira_issue_id"] === "string" ? link["jira_issue_id"] : null;

  if (issueKey) {
    const updated = await jiraRequest(cfg, `/rest/api/3/issue/${issueKey}`, {
      method: "PUT",
      body: { fields },
    });
    if (!updated.ok) {
      await markLink(taskId, {
        sync_state: "failed",
        last_error: updated.error,
        retry_count: Number(link?.["retry_count"] ?? 0) + 1,
        next_retry_at: new Date(Date.now() + 60_000).toISOString(),
      });
      await logJiraEvent(
        `out-${taskId}-${Date.now()}`,
        taskId,
        "outbound",
        "update",
        "failed",
        updated.error,
      );
      return { taskId, state: "failed", message: updated.error ?? "Update failed", issueKey };
    }
  } else {
    const created = await jiraRequest<{ id: string; key: string }>(cfg, "/rest/api/3/issue", {
      method: "POST",
      body: {
        fields: {
          ...fields,
          project: { key: target.projectKey },
          issuetype: { name: target.issueType },
        },
      },
    });
    if (!created.ok || !created.data) {
      await markLink(taskId, {
        sync_state: "failed",
        last_error: created.error,
        retry_count: Number(link?.["retry_count"] ?? 0) + 1,
        next_retry_at: new Date(Date.now() + 60_000).toISOString(),
      });
      await logJiraEvent(
        `out-${taskId}-${Date.now()}`,
        taskId,
        "outbound",
        "create",
        "failed",
        created.error,
      );
      return { taskId, state: "failed", message: created.error ?? "Create failed" };
    }
    issueKey = created.data.key;
    issueId = created.data.id;
  }

  const transitionError = await transitionTo(cfg, issueKey, statusName);

  // Comments: only ones not already mirrored.
  const synced = Array.isArray(link?.["pushed_comment_ids"])
    ? (link["pushed_comment_ids"] as string[])
    : [];
  const comments = Array.isArray(task.comments)
    ? (task.comments as Array<Record<string, unknown>>)
    : [];
  const newIds: string[] = [];
  for (const comment of comments) {
    const id = typeof comment["id"] === "string" ? comment["id"] : null;
    const text = typeof comment["text"] === "string" ? comment["text"] : "";
    if (!id || !text || synced.includes(id)) continue;
    const posted = await jiraRequest(cfg, `/rest/api/3/issue/${issueKey}/comment`, {
      method: "POST",
      body: { body: adf(text) },
    });
    if (posted.ok) newIds.push(id);
  }

  await markLink(taskId, {
    jira_issue_id: issueId,
    jira_issue_key: issueKey,
    jira_project_key: target.projectKey,
    jira_status: statusName,
    sync_state: "synced",
    last_error: transitionError,
    retry_count: 0,
    next_retry_at: null,
    last_synced_at: new Date().toISOString(),
    last_direction: "ims",
    pushed_comment_ids: [...synced, ...newIds],
  });
  await logJiraEvent(
    `out-${taskId}-${Date.now()}`,
    taskId,
    "outbound",
    issueId ? "sync" : "create",
    "success",
    transitionError,
  );
  return {
    taskId,
    state: "synced",
    message: transitionError ?? `Synchronised with ${issueKey}.`,
    issueKey,
  };
}

export async function processOutbox(
  limit = 25,
): Promise<{ processed: number; results: SyncOutcome[] }> {
  const client = await db();
  const { data } = await client
    .from("emis_jira_outbox")
    .select("id, task_id")
    .order("created_at", { ascending: true })
    .limit(limit);
  const rows = (data ?? []) as Array<{ id: number; task_id: string }>;
  const results: SyncOutcome[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!seen.has(row.task_id)) {
      seen.add(row.task_id);
      results.push(await syncTask(row.task_id));
    }
    await client
      .from("emis_jira_outbox")
      .update({ processed_at: new Date().toISOString() })
      .eq("id", row.id);
  }
  return { processed: rows.length, results };
}

export async function retryPending(
  limit = 10,
): Promise<{ retried: number; results: SyncOutcome[] }> {
  const client = await db();
  const { data } = await client
    .from("emis_jira_task_links")
    .select("task_id, retry_count")
    .eq("sync_state", "failed")
    .limit(limit);
  const rows = (data ?? []) as Array<{ task_id: string }>;
  const results: SyncOutcome[] = [];
  for (const row of rows) results.push(await syncTask(row.task_id));
  return { retried: rows.length, results };
}

/* ------------------------------------------------------------------ */
/* Inbound: Jira -> IMS task                                           */
/* ------------------------------------------------------------------ */

export interface InboundPayload {
  webhookEvent?: string;
  timestamp?: number;
  issue?: {
    id?: string;
    key?: string;
    fields?: Record<string, unknown>;
  };
  changelog?: {
    id?: string;
    items?: Array<{ field?: string; fromString?: string; toString?: string }>;
  };
}

function reverseStatus(cfg: JiraConfig, jiraStatus: string): string | null {
  const wanted = jiraStatus.toLowerCase();
  for (const [ims, jira] of Object.entries(cfg.statusMap)) {
    if (jira.toLowerCase() === wanted) return ims;
  }
  return null;
}

export async function applyInbound(
  payload: InboundPayload,
  eventId: string,
): Promise<{ ok: boolean; message: string }> {
  const cfg = await loadJiraConfig();
  if (!cfg) return { ok: false, message: "Jira is not configured." };

  const client = await db();
  const { error: dedupeError } = await client.from("emis_jira_sync_events").insert({
    event_id: eventId,
    task_id: null,
    direction: "inbound",
    action: payload.webhookEvent ?? "unknown",
    outcome: "received",
    message: null,
  });
  if (dedupeError) return { ok: true, message: "Duplicate event ignored." };

  const issueKey = payload.issue?.key ?? null;
  if (!issueKey) return { ok: true, message: "Event has no issue key." };

  const { data: linkData } = await client
    .from("emis_jira_task_links")
    .select("task_id, jira_status")
    .eq("jira_issue_key", issueKey)
    .maybeSingle();
  const link = linkData as Record<string, unknown> | null;
  if (!link?.["task_id"]) {
    return { ok: true, message: `No IMS task linked to ${issueKey}.` };
  }
  const taskId = String(link["task_id"]);

  const fields = payload.issue?.fields ?? {};
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  const statusName =
    (fields["status"] as { name?: string } | undefined)?.name ??
    payload.changelog?.items?.find((i) => i.field === "status")?.toString ??
    null;
  if (statusName) {
    const ims = reverseStatus(cfg, statusName);
    if (ims) patch["progression"] = ims;
  }
  const priorityName = (fields["priority"] as { name?: string } | undefined)?.name;
  if (priorityName) patch["priority"] = priorityName.toLowerCase();
  if (typeof fields["duedate"] === "string") patch["duedate"] = fields["duedate"];
  const summary = fields["summary"];
  if (typeof summary === "string" && summary.trim()) patch["title"] = summary.slice(0, 250);
  const description = fields["description"];
  if (description) {
    const text = plainText(description).trim();
    if (text) patch["description"] = text.slice(0, 20000);
  }

  const { error: updateError } = await client
    .from("emis_staff_tasks")
    .update(patch)
    .eq("task_id", taskId);
  if (updateError) {
    await logJiraEvent(
      `${eventId}-fail`,
      taskId,
      "inbound",
      "apply",
      "failed",
      updateError.message,
    );
    return { ok: false, message: updateError.message };
  }

  // Loop prevention: the task update above queued an outbound row. Drop it and
  // record that Jira was the last writer for this task.
  await client.from("emis_jira_outbox").delete().eq("task_id", taskId);
  await markLink(taskId, {
    last_direction: "jira",
    jira_status: statusName ?? (link["jira_status"] as string | null) ?? null,
    last_synced_at: new Date().toISOString(),
    sync_state: "synced",
  });
  await logJiraEvent(`${eventId}-ok`, taskId, "inbound", "apply", "success", statusName);
  return { ok: true, message: `Updated IMS task from ${issueKey}.` };
}

/* ------------------------------------------------------------------ */
/* Bulk historical sync                                                */
/* ------------------------------------------------------------------ */

export async function bulkSync(options: {
  departments?: string[];
  statuses?: string[];
  from?: string;
  to?: string;
  limit?: number;
}): Promise<{ queued: number; skipped: number }> {
  const client = await db();
  let query = client
    .from("emis_staff_tasks")
    .select("task_id, department_code, progression, created_at");
  if (options.departments?.length) query = query.in("department_code", options.departments);
  if (options.statuses?.length) query = query.in("progression", options.statuses);
  if (options.from) query = query.gte("created_at", options.from);
  if (options.to) query = query.lte("created_at", options.to);
  const { data } = await query.limit(Math.min(options.limit ?? 200, 500));
  const rows = (data ?? []) as Array<{ task_id: string }>;

  const { data: linkedData } = await client
    .from("emis_jira_task_links")
    .select("task_id")
    .not("jira_issue_key", "is", null);
  const linked = new Set(((linkedData ?? []) as Array<{ task_id: string }>).map((r) => r.task_id));

  let queued = 0;
  let skipped = 0;
  for (const row of rows) {
    if (linked.has(row.task_id)) {
      skipped += 1;
      continue;
    }
    await client.from("emis_jira_outbox").insert({ task_id: row.task_id, reason: "bulk" });
    queued += 1;
  }
  return { queued, skipped };
}

/* ------------------------------------------------------------------ */
/* Monitoring                                                          */
/* ------------------------------------------------------------------ */

export interface JiraStats {
  total: number;
  synced: number;
  pending: number;
  failed: number;
  skipped: number;
  lastSyncedAt: string | null;
  recentEvents: Array<{
    eventId: string;
    taskId: string | null;
    direction: string;
    action: string;
    outcome: string;
    message: string | null;
    createdAt: string;
  }>;
}

export async function jiraStats(): Promise<JiraStats> {
  const client = await db();
  const { data } = await client.from("emis_jira_task_links").select("sync_state, last_synced_at");
  const rows = (data ?? []) as Array<{ sync_state: string; last_synced_at: string | null }>;
  const counts = { synced: 0, pending: 0, failed: 0, skipped: 0 };
  let lastSyncedAt: string | null = null;
  for (const row of rows) {
    if (row.sync_state in counts) counts[row.sync_state as keyof typeof counts] += 1;
    if (row.last_synced_at && (!lastSyncedAt || row.last_synced_at > lastSyncedAt)) {
      lastSyncedAt = row.last_synced_at;
    }
  }
  const { data: events } = await client
    .from("emis_jira_sync_events")
    .select("event_id, task_id, direction, action, outcome, message, created_at")
    .order("created_at", { ascending: false })
    .limit(25);
  return {
    total: rows.length,
    ...counts,
    lastSyncedAt,
    recentEvents: ((events ?? []) as Array<Record<string, unknown>>).map((e) => ({
      eventId: String(e["event_id"]),
      taskId: (e["task_id"] as string | null) ?? null,
      direction: String(e["direction"]),
      action: String(e["action"]),
      outcome: String(e["outcome"]),
      message: (e["message"] as string | null) ?? null,
      createdAt: String(e["created_at"]),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Webhook signature verification (Web Crypto, edge-safe)              */
/* ------------------------------------------------------------------ */

export async function verifyWebhookSignature(
  secret: string,
  body: string,
  signatureHeader: string | null,
): Promise<boolean> {
  if (!secret || !signatureHeader) return false;
  const provided = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice(7)
    : signatureHeader;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
    const expected = Array.from(new Uint8Array(mac))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    if (expected.length !== provided.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i += 1) {
      diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

export function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
