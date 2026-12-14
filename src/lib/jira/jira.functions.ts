import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSuperAdminMiddleware } from "@/lib/server-guards";
import { asRecord, text } from "@/lib/jira/shared";
import type { LooseDb } from "@/lib/jira/db-types";

async function adminDb(): Promise<LooseDb> {
  const { getAdminDbClient } = await import("@/lib/server-guards");
  const admin = await getAdminDbClient();
  return admin as unknown as LooseDb;
}

const statusMapSchema = z.record(z.string(), z.string().max(80));

export const getJiraSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const db = await adminDb();
    const { data } = await db
      .from("emis_jira_config")
      .select("*")
      .eq("id", "default")
      .maybeSingle();
    const row = asRecord(data);
    const siteUrl = text(row["site_url"]) ?? "";
    const email = text(row["account_email"]) ?? "";
    const token = text(row["api_token"]) ?? "";
    const statusMap: Record<string, string> = {};
    for (const [key, value] of Object.entries(asRecord(row["status_map"]))) {
      const mapped = text(value);
      if (mapped) statusMap[key] = mapped;
    }
    return {
      configured: Boolean(siteUrl && email && token),
      siteUrl,
      email,
      hasToken: Boolean(token),
      hasWebhookSecret: Boolean(text(row["webhook_secret"])),
      defaultProjectKey: text(row["default_project_key"]) ?? "",
      defaultIssueType: text(row["default_issue_type"]) ?? "Task",
      syncEnabled: row["sync_enabled"] === true,
      statusMap,
      lastTestedAt: text(row["last_tested_at"]),
      lastTestMessage: text(row["last_test_message"]),
    };
  });

export const saveJiraSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((input) =>
    z
      .object({
        siteUrl: z.string().trim().max(300),
        email: z.string().trim().max(200),
        apiToken: z.string().trim().max(2_000).optional(),
        webhookSecret: z.string().trim().max(500).optional(),
        defaultProjectKey: z.string().trim().max(40),
        defaultIssueType: z.string().trim().max(60),
        syncEnabled: z.boolean(),
        statusMap: statusMapSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const db = await adminDb();
    const patch: Record<string, unknown> = {
      id: "default",
      site_url: data.siteUrl || null,
      account_email: data.email || null,
      default_project_key: data.defaultProjectKey || null,
      default_issue_type: data.defaultIssueType || "Task",
      sync_enabled: data.syncEnabled,
      status_map: data.statusMap,
      updated_at: new Date().toISOString(),
    };
    if (data.apiToken) patch["api_token"] = data.apiToken;
    if (data.webhookSecret) patch["webhook_secret"] = data.webhookSecret;

    const write = await db.from("emis_jira_config").upsert(patch, { onConflict: "id" });
    if (write.error) return { ok: false, error: write.error.message };
    return { ok: true, error: null };
  });

export const testJiraConnectionFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const db = await adminDb();
    const { readJiraConfig, testJiraConnection } = await import("@/lib/jira/config.server");
    const config = await readJiraConfig(db);
    if (!config) {
      return { ok: false, message: "Add the Jira site URL, account email and API token first." };
    }
    const result = await testJiraConnection(config);
    await db
      .from("emis_jira_config")
      .update({
        last_tested_at: new Date().toISOString(),
        last_test_message: result.message.slice(0, 500),
      })
      .eq("id", "default");
    return result;
  });

export const listJiraMappingsFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const db = await adminDb();
    const [{ data: departments }, { data: mappings }] = await Promise.all([
      db.from("emis_departments").select("code,name,status").order("name", { ascending: true }),
      db.from("emis_jira_department_map").select("*").order("department_code", { ascending: true }),
    ]);
    const mapRows = Array.isArray(mappings) ? mappings : [];
    const mapped = new Map<string, Record<string, unknown>>();
    for (const row of mapRows) {
      const rec = asRecord(row);
      const code = text(rec["department_code"]);
      if (code) mapped.set(code, rec);
    }
    const deptRows = Array.isArray(departments) ? departments : [];
    return {
      departments: deptRows.map((row) => {
        const rec = asRecord(row);
        const code = text(rec["code"]) ?? "";
        const mapping = mapped.get(code);
        return {
          code,
          name: text(rec["name"]) ?? code,
          status: text(rec["status"]) ?? "active",
          projectKey: text(mapping?.["project_key"]) ?? "",
          issueType: text(mapping?.["issue_type"]) ?? "Task",
          isActive: mapping?.["is_active"] === true,
        };
      }),
    };
  });

export const saveJiraMappingFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((input) =>
    z
      .object({
        departmentCode: z.string().trim().min(1).max(40),
        projectKey: z.string().trim().max(40),
        issueType: z.string().trim().max(60),
        isActive: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const db = await adminDb();
    if (!data.projectKey) {
      const removed = await db
        .from("emis_jira_department_map")
        .delete()
        .eq("department_code", data.departmentCode);
      if (removed.error) return { ok: false, error: removed.error.message };
      return { ok: true, error: null };
    }
    const write = await db.from("emis_jira_department_map").upsert(
      {
        department_code: data.departmentCode,
        project_key: data.projectKey,
        issue_type: data.issueType || "Task",
        is_active: data.isActive,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "department_code" },
    );
    if (write.error) return { ok: false, error: write.error.message };
    return { ok: true, error: null };
  });

export const getJiraMonitorFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const db = await adminDb();
    const [{ data: links }, { data: events }] = await Promise.all([
      db
        .from("emis_jira_task_links")
        .select(
          "task_id,jira_issue_key,jira_project_key,jira_status,sync_state,last_error,attempts,next_retry_at,last_synced_at,last_source",
        )
        .order("last_synced_at", { ascending: false })
        .limit(200),
      db
        .from("emis_jira_sync_events")
        .select("event_id,task_id,direction,action,outcome,message,created_at")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    const linkRows = (Array.isArray(links) ? links : []).map((row) => {
      const rec = asRecord(row);
      return {
        taskId: text(rec["task_id"]) ?? "",
        issueKey: text(rec["jira_issue_key"]),
        projectKey: text(rec["jira_project_key"]),
        jiraStatus: text(rec["jira_status"]),
        syncState: text(rec["sync_state"]) ?? "pending",
        lastError: text(rec["last_error"]),
        attempts: Number(rec["attempts"] ?? 0),
        nextRetryAt: text(rec["next_retry_at"]),
        lastSyncedAt: text(rec["last_synced_at"]),
        lastSource: text(rec["last_source"]),
      };
    });

    const counts = { synced: 0, pending: 0, failed: 0, skipped: 0 };
    for (const link of linkRows) {
      if (link.syncState === "synced") counts.synced += 1;
      else if (link.syncState === "failed") counts.failed += 1;
      else if (link.syncState === "skipped") counts.skipped += 1;
      else counts.pending += 1;
    }

    const eventRows = (Array.isArray(events) ? events : []).map((row) => {
      const rec = asRecord(row);
      return {
        eventId: text(rec["event_id"]) ?? "",
        taskId: text(rec["task_id"]),
        direction: text(rec["direction"]) ?? "outbound",
        action: text(rec["action"]) ?? "",
        outcome: text(rec["outcome"]) ?? "",
        message: text(rec["message"]),
        createdAt: text(rec["created_at"]),
      };
    });

    return {
      counts,
      total: linkRows.length,
      lastSyncedAt: linkRows.find((link) => link.lastSyncedAt)?.lastSyncedAt ?? null,
      links: linkRows,
      events: eventRows,
    };
  });

export const retryJiraSyncFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const db = await adminDb();
    const { retryPending } = await import("@/lib/jira/sync.server");
    const result = await retryPending(db);
    return { ok: true, ...result };
  });

export const bulkJiraSyncFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((input) =>
    z
      .object({
        department: z.string().trim().max(40).optional(),
        status: z.string().trim().max(40).optional(),
        from: z.string().trim().max(30).optional(),
        to: z.string().trim().max(30).optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const db = await adminDb();
    const { bulkSync } = await import("@/lib/jira/sync.server");
    const result = await bulkSync(db, {
      ...(data.department ? { department: data.department } : {}),
      ...(data.status ? { status: data.status } : {}),
      ...(data.from ? { from: data.from } : {}),
      ...(data.to ? { to: data.to } : {}),
      ...(data.limit ? { limit: data.limit } : {}),
    });
    return { ok: true, ...result };
  });

export const syncTaskToJiraFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((input) => z.object({ taskId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    const { pushTask } = await import("@/lib/jira/sync.server");
    const result = await pushTask(db, data.taskId, { force: true });
    return result;
  });
