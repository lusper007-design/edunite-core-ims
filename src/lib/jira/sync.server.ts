import { randomUUID } from "node:crypto";
import {
  adfDocument,
  adfToPlainText,
  asRecord,
  backoffMinutes,
  mapImsStatusToJira,
  mapJiraStatusToIms,
  text,
} from "@/lib/jira/shared";
import { jiraFetch, readJiraConfig, type JiraConfig } from "@/lib/jira/config.server";
import type { LooseDb } from "@/lib/jira/db-types";

type TaskRow = Record<string, unknown>;

export type PushResult = {
  ok: boolean;
  taskId: string;
  issueKey: string | null;
  action: "created" | "updated" | "skipped" | "failed";
  error: string | null;
};

const accountCache = new Map<string, string | null>();

async function loadTask(db: LooseDb, taskId: string): Promise<TaskRow | null> {
  const { data } = await db
    .from("emis_staff_tasks")
    .select("*")
    .eq("task_id", taskId)
    .maybeSingle();
  const row = asRecord(data);
  return Object.keys(row).length > 0 ? row : null;
}

async function loadLink(db: LooseDb, taskId: string): Promise<TaskRow | null> {
  const { data } = await db
    .from("emis_jira_task_links")
    .select("*")
    .eq("task_id", taskId)
    .maybeSingle();
  const row = asRecord(data);
  return Object.keys(row).length > 0 ? row : null;
}

async function staffEmail(db: LooseDb, staffId: string | null): Promise<string | null> {
  if (!staffId) return null;
  const { data } = await db
    .from("emis_staff")
    .select("email")
    .eq("staff_id", staffId)
    .maybeSingle();
  return text(asRecord(data)["email"]);
}

async function resolveProject(
  db: LooseDb,
  config: JiraConfig,
  departmentCode: string | null,
): Promise<{ projectKey: string; issueType: string } | null> {
  if (departmentCode) {
    const { data } = await db
      .from("emis_jira_department_map")
      .select("project_key,issue_type,is_active")
      .eq("department_code", departmentCode)
      .maybeSingle();
    const row = asRecord(data);
    const projectKey = text(row["project_key"]);
    if (projectKey && row["is_active"] === true) {
      return { projectKey, issueType: text(row["issue_type"]) ?? config.defaultIssueType };
    }
  }
  if (config.defaultProjectKey) {
    return { projectKey: config.defaultProjectKey, issueType: config.defaultIssueType };
  }
  return null;
}

async function findJiraAccountId(config: JiraConfig, email: string | null): Promise<string | null> {
  if (!email) return null;
  const key = `${config.siteUrl}|${email.toLowerCase()}`;
  if (accountCache.has(key)) return accountCache.get(key) ?? null;
  const result = await jiraFetch(
    config,
    `/rest/api/3/user/search?query=${encodeURIComponent(email)}&maxResults=5`,
  );
  let accountId: string | null = null;
  if (result.ok && Array.isArray(result.data)) {
    for (const entry of result.data) {
      const user = asRecord(entry);
      const address = text(user["emailAddress"]);
      if (address && address.toLowerCase() === email.toLowerCase()) {
        accountId = text(user["accountId"]);
        break;
      }
    }
  }
  accountCache.set(key, accountId);
  return accountId;
}

function isoDate(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  return raw.slice(0, 10);
}

async function buildFields(
  db: LooseDb,
  config: JiraConfig,
  task: TaskRow,
  project: { projectKey: string; issueType: string },
): Promise<Record<string, unknown>> {
  const assigneeStaff = text(task["assigned_to_staff_id"]) ?? text(task["staff_id"]);
  const assigneeEmail = await staffEmail(db, assigneeStaff);
  const accountId = await findJiraAccountId(config, assigneeEmail);
  const department = text(task["department_code"]) ?? "Unassigned";
  const priority = text(task["priority"]);
  const due = isoDate(task["due_date"]);
  const start = isoDate(task["start_date"]);

  const description = [
    text(task["description"]) ?? "No description provided.",
    "",
    `Edunite Core IMS task: ${text(task["task_id"]) ?? ""}`,
    `Department: ${department}`,
    `Priority: ${priority ?? "normal"}`,
    `Start date: ${start ?? "not set"}`,
    `Due date: ${due ?? "not set"}`,
    `Assignee: ${assigneeEmail ?? "unassigned"}`,
  ];

  const fields: Record<string, unknown> = {
    project: { key: project.projectKey },
    issuetype: { name: project.issueType },
    summary: (text(task["title"]) ?? "Untitled task").slice(0, 250),
    description: adfDocument(description),
  };
  if (priority) fields["priority"] = { name: priority };
  if (due) fields["duedate"] = due;
  if (accountId) fields["assignee"] = { id: accountId };
  return fields;
}

async function logEvent(
  db: LooseDb,
  entry: {
    eventId: string;
    taskId: string | null;
    direction: "outbound" | "inbound";
    action: string;
    outcome: string;
    message: string | null;
  },
): Promise<void> {
  await db.from("emis_jira_sync_events").insert({
    event_id: entry.eventId,
    task_id: entry.taskId,
    direction: entry.direction,
    action: entry.action,
    outcome: entry.outcome,
    message: entry.message ? entry.message.slice(0, 800) : null,
    created_at: new Date().toISOString(),
  });
}

async function saveLink(
  db: LooseDb,
  taskId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  await db
    .from("emis_jira_task_links")
    .upsert(
      { task_id: taskId, ...patch, updated_at: new Date().toISOString() },
      { onConflict: "task_id" },
    );
}

async function moveIssue(
  config: JiraConfig,
  issueKey: string,
  targetStatusName: string,
): Promise<string | null> {
  const list = await jiraFetch(config, `/rest/api/3/issue/${issueKey}/transitions`);
  if (!list.ok) return list.error;
  const body = asRecord(list.data);
  const transitions = Array.isArray(body["transitions"]) ? body["transitions"] : [];
  const wanted = targetStatusName.toLowerCase();
  let chosen: string | null = null;
  for (const entry of transitions) {
    const transition = asRecord(entry);
    const to = asRecord(transition["to"]);
    const name = text(to["name"]);
    if (name && name.toLowerCase() === wanted) {
      chosen = text(transition["id"]);
      break;
    }
  }
  if (!chosen) return `No Jira transition leads to "${targetStatusName}".`;
  const moved = await jiraFetch(config, `/rest/api/3/issue/${issueKey}/transitions`, {
    method: "POST",
    body: { transition: { id: chosen } },
  });
  return moved.ok ? null : moved.error;
}

async function pushComments(
  db: LooseDb,
  config: JiraConfig,
  task: TaskRow,
  issueKey: string,
  alreadySynced: string[],
): Promise<{ ids: string[]; error: string | null }> {
  const comments = Array.isArray(task["comments"]) ? task["comments"] : [];
  const done = new Set(alreadySynced);
  const ids: string[] = [];
  for (const entry of comments) {
    const comment = asRecord(entry);
    const id = text(comment["id"]);
    const body = text(comment["text"]);
    if (!id || !body || done.has(id)) continue;
    const author = text(comment["author"]) ?? "IMS user";
    const result = await jiraFetch(config, `/rest/api/3/issue/${issueKey}/comment`, {
      method: "POST",
      body: { body: adfDocument([`${author}: ${body}`]) },
    });
    if (!result.ok) return { ids, error: result.error };
    ids.push(id);
  }
  return { ids, error: null };
}

export async function pushTask(
  db: LooseDb,
  taskId: string,
  options: { force?: boolean } = {},
): Promise<PushResult> {
  const config = await readJiraConfig(db);
  if (!config) {
    return {
      ok: false,
      taskId,
      issueKey: null,
      action: "failed",
      error: "Jira is not configured yet.",
    };
  }
  if (!config.syncEnabled && !options.force) {
    return { ok: true, taskId, issueKey: null, action: "skipped", error: null };
  }

  const task = await loadTask(db, taskId);
  if (!task) {
    return { ok: false, taskId, issueKey: null, action: "failed", error: "Task not found." };
  }

  const department = text(task["department_code"]);
  const project = await resolveProject(db, config, department);
  if (!project) {
    const message = `No Jira project is mapped for department "${department ?? "unassigned"}".`;
    await saveLink(db, taskId, { sync_state: "skipped", last_error: message });
    await logEvent(db, {
      eventId: randomUUID(),
      taskId,
      direction: "outbound",
      action: "push",
      outcome: "skipped",
      message,
    });
    return { ok: false, taskId, issueKey: null, action: "skipped", error: message };
  }

  const link = await loadLink(db, taskId);
  const existingKey = text(link?.["jira_issue_key"]);
  const fields = await buildFields(db, config, task, project);
  const attempts = Number(link?.["attempts"] ?? 0);

  let issueKey = existingKey;
  let action: PushResult["action"] = "updated";
  let failure: string | null = null;

  if (existingKey) {
    const update = await jiraFetch(config, `/rest/api/3/issue/${existingKey}`, {
      method: "PUT",
      body: { fields },
    });
    if (!update.ok) failure = update.error;
  } else {
    const create = await jiraFetch(config, "/rest/api/3/issue", {
      method: "POST",
      body: { fields },
    });
    if (!create.ok) {
      failure = create.error;
    } else {
      const created = asRecord(create.data);
      issueKey = text(created["key"]);
      action = "created";
      if (!issueKey) failure = "Jira did not return an issue key.";
    }
  }

  if (failure || !issueKey) {
    const message = failure ?? "Jira did not return an issue key.";
    await saveLink(db, taskId, {
      sync_state: "failed",
      last_error: message,
      attempts: attempts + 1,
      next_retry_at: new Date(Date.now() + backoffMinutes(attempts + 1) * 60_000).toISOString(),
      last_source: "ims",
    });
    await logEvent(db, {
      eventId: randomUUID(),
      taskId,
      direction: "outbound",
      action: action === "created" ? "create" : "update",
      outcome: "failed",
      message,
    });
    return { ok: false, taskId, issueKey: existingKey, action: "failed", error: message };
  }

  const targetStatus = mapImsStatusToJira(text(task["progression"]) ?? "todo", config.statusMap);
  let statusNote: string | null = null;
  if (targetStatus) {
    statusNote = await moveIssue(config, issueKey, targetStatus);
  }

  const syncedComments = Array.isArray(link?.["synced_comment_ids"])
    ? (link?.["synced_comment_ids"] as unknown[]).map((value) => String(value))
    : [];
  const commentResult = await pushComments(db, config, task, issueKey, syncedComments);

  await saveLink(db, taskId, {
    jira_issue_key: issueKey,
    jira_project_key: project.projectKey,
    jira_status: targetStatus ?? null,
    sync_state: "synced",
    last_error: statusNote ?? commentResult.error,
    attempts: 0,
    next_retry_at: null,
    last_synced_at: new Date().toISOString(),
    last_source: "ims",
    synced_comment_ids: [...syncedComments, ...commentResult.ids],
  });
  await db.from("emis_staff_tasks").update({ jira_key: issueKey }).eq("task_id", taskId);

  await logEvent(db, {
    eventId: randomUUID(),
    taskId,
    direction: "outbound",
    action,
    outcome: "synced",
    message: statusNote ?? commentResult.error,
  });

  return { ok: true, taskId, issueKey, action, error: statusNote ?? commentResult.error };
}

export async function retryPending(
  db: LooseDb,
): Promise<{ processed: number; succeeded: number; failed: number }> {
  const now = new Date().toISOString();
  const { data } = await db
    .from("emis_jira_task_links")
    .select("task_id,sync_state,next_retry_at,attempts")
    .in("sync_state", ["pending", "failed"])
    .order("next_retry_at", { ascending: true })
    .limit(25);

  const rows = Array.isArray(data) ? data : [];
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  for (const row of rows) {
    const link = asRecord(row);
    const taskId = text(link["task_id"]);
    if (!taskId) continue;
    const retryAt = text(link["next_retry_at"]);
    if (retryAt && retryAt > now) continue;
    processed += 1;
    const result = await pushTask(db, taskId, { force: true });
    if (result.ok) succeeded += 1;
    else failed += 1;
  }
  return { processed, succeeded, failed };
}

export async function bulkSync(
  db: LooseDb,
  filters: { department?: string; status?: string; from?: string; to?: string; limit?: number },
): Promise<{
  scanned: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}> {
  const limit = filters.limit ?? 50;
  let query = db
    .from("emis_staff_tasks")
    .select("task_id,department_code,progression,created_at")
    .order("created_at", { ascending: true })
    .limit(limit * 4);
  if (filters.department) query = query.eq("department_code", filters.department);
  if (filters.status) query = query.eq("progression", filters.status);
  if (filters.from) query = query.gte("created_at", filters.from);
  if (filters.to) query = query.lte("created_at", filters.to);

  const { data } = await query;
  const tasks = Array.isArray(data) ? data : [];
  const { data: linkData } = await db.from("emis_jira_task_links").select("task_id").limit(2000);
  const linked = new Set(
    (Array.isArray(linkData) ? linkData : [])
      .map((row) => text(asRecord(row)["task_id"]))
      .filter((value): value is string => Boolean(value)),
  );

  let scanned = 0;
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of tasks) {
    if (scanned >= limit) break;
    const taskId = text(asRecord(row)["task_id"]);
    if (!taskId) continue;
    scanned += 1;
    if (linked.has(taskId)) {
      skipped += 1;
      continue;
    }
    const result = await pushTask(db, taskId, { force: true });
    if (result.action === "created") created += 1;
    else if (result.action === "updated") updated += 1;
    else if (result.action === "skipped") skipped += 1;
    else failed += 1;
  }

  return { scanned, created, updated, skipped, failed };
}

export type InboundResult = { ok: boolean; message: string; applied: boolean };

export async function applyInbound(
  db: LooseDb,
  payload: Record<string, unknown>,
): Promise<InboundResult> {
  const issue = asRecord(payload["issue"]);
  const issueKey = text(issue["key"]);
  const eventType = text(payload["webhookEvent"]) ?? "unknown";
  const eventId = text(payload["id"]) ?? `${issueKey ?? "unknown"}:${eventType}:${Date.now()}`;

  if (!issueKey) return { ok: false, message: "Payload has no issue key.", applied: false };

  const { data: linkData } = await db
    .from("emis_jira_task_links")
    .select("*")
    .eq("jira_issue_key", issueKey)
    .maybeSingle();
  const link = asRecord(linkData);
  const taskId = text(link["task_id"]);
  if (!taskId) {
    return { ok: true, message: `No IMS task is linked to ${issueKey}.`, applied: false };
  }

  const config = await readJiraConfig(db);
  const task = await loadTask(db, taskId);
  if (!task) return { ok: false, message: "Linked task no longer exists.", applied: false };

  const fields = asRecord(issue["fields"]);
  const patch: Record<string, unknown> = {};
  const notes: string[] = [];

  const jiraStatus = text(asRecord(fields["status"])["name"]);
  if (jiraStatus) {
    const mapped = mapJiraStatusToIms(jiraStatus, config?.statusMap ?? {});
    if (mapped && mapped !== text(task["progression"])) {
      patch["progression"] = mapped;
      notes.push(`status → ${mapped}`);
    }
  }

  const priority = text(asRecord(fields["priority"])["name"]);
  if (priority && priority !== text(task["priority"])) {
    patch["priority"] = priority;
    notes.push("priority updated");
  }

  const due = isoDate(fields["duedate"]);
  if (due && due !== isoDate(task["due_date"])) {
    patch["due_date"] = due;
    notes.push("due date updated");
  }

  const summary = text(fields["summary"]);
  if (summary && summary !== text(task["title"])) {
    patch["title"] = summary.slice(0, 250);
    notes.push("title updated");
  }

  const description = adfToPlainText(fields["description"]);
  if (description && description !== text(task["description"])) {
    patch["description"] = description;
    notes.push("description updated");
  }

  const assigneeEmail = text(asRecord(fields["assignee"])["emailAddress"]);
  if (assigneeEmail) {
    const { data: staffData } = await db
      .from("emis_staff")
      .select("staff_id")
      .eq("email", assigneeEmail)
      .maybeSingle();
    const staffId = text(asRecord(staffData)["staff_id"]);
    if (staffId && staffId !== text(task["assigned_to_staff_id"])) {
      patch["assigned_to_staff_id"] = staffId;
      patch["staff_id"] = staffId;
      notes.push("assignee updated");
    }
  }

  if (Object.keys(patch).length === 0) {
    await logEvent(db, {
      eventId,
      taskId,
      direction: "inbound",
      action: eventType,
      outcome: "noop",
      message: `No IMS change required for ${issueKey}.`,
    });
    return { ok: true, message: "No change required.", applied: false };
  }

  patch["updated_at"] = new Date().toISOString();
  const write = await db.from("emis_staff_tasks").update(patch).eq("task_id", taskId);
  if (write.error) {
    await logEvent(db, {
      eventId,
      taskId,
      direction: "inbound",
      action: eventType,
      outcome: "failed",
      message: write.error.message,
    });
    return { ok: false, message: write.error.message, applied: false };
  }

  await saveLink(db, taskId, {
    jira_status: jiraStatus ?? text(link["jira_status"]),
    sync_state: "synced",
    last_source: "jira",
    last_synced_at: new Date().toISOString(),
    last_error: null,
  });
  await logEvent(db, {
    eventId,
    taskId,
    direction: "inbound",
    action: eventType,
    outcome: "applied",
    message: notes.join(", "),
  });

  return { ok: true, message: notes.join(", "), applied: true };
}
