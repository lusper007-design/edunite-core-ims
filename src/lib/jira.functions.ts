import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSuperAdminMiddleware, getAdminDbClient } from "@/lib/server-guards";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface JiraSettingsView {
  configured: boolean;
  siteUrl: string;
  accountEmail: string;
  hasToken: boolean;
  hasWebhookSecret: boolean;
  defaultProjectKey: string;
  defaultIssueType: string;
  syncEnabled: boolean;
  inboundEnabled: boolean;
  statusMap: Record<string, string>;
  lastTestedAt: string | null;
  lastTestMessage: string | null;
  webhookLastEventAt: string | null;
  webhookLastStatus: string | null;
  webhookLastMessage: string | null;
}

export interface JiraMappingView {
  departmentCode: string;
  departmentName: string;
  projectKey: string;
  issueType: string;
  isActive: boolean;
}

export const getJiraSettings = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const admin = (await getAdminDbClient()) as unknown as { from: (t: string) => any };
    const { data: config } = await admin
      .from("emis_jira_config")
      .select("*")
      .eq("id", "default")
      .maybeSingle();
    const row = (config ?? {}) as Record<string, unknown>;

    const { data: maps } = await admin
      .from("emis_jira_department_map")
      .select("department_code, project_key, issue_type, is_enabled");
    const { data: departments } = await admin.from("emis_departments").select("code, name");

    const names = new Map<string, string>();
    for (const d of (departments ?? []) as Array<{ code: string; name: string }>) {
      names.set(d.code, d.name);
    }

    const settings: JiraSettingsView = {
      configured: Boolean(row["site_url"] && row["account_email"] && row["api_token"]),
      siteUrl: String(row["site_url"] ?? ""),
      accountEmail: String(row["account_email"] ?? ""),
      hasToken: Boolean(row["api_token"]),
      hasWebhookSecret: Boolean(row["webhook_secret"]),
      defaultProjectKey: String(row["default_project_key"] ?? ""),
      defaultIssueType: String(row["default_issue_type"] ?? "Task"),
      syncEnabled: row["sync_enabled"] === true,
      inboundEnabled: row["inbound_enabled"] === true,
      statusMap: (row["status_map"] ?? {}) as Record<string, string>,
      lastTestedAt: (row["last_tested_at"] as string | null) ?? null,
      lastTestMessage: (row["last_test_message"] as string | null) ?? null,
      webhookLastEventAt: (row["webhook_last_event_at"] as string | null) ?? null,
      webhookLastStatus: (row["webhook_last_status"] as string | null) ?? null,
      webhookLastMessage: (row["webhook_last_message"] as string | null) ?? null,
    };

    const mappings: JiraMappingView[] = ((maps ?? []) as Array<Record<string, unknown>>).map(
      (m) => ({
        departmentCode: String(m["department_code"]),
        departmentName: names.get(String(m["department_code"])) ?? String(m["department_code"]),
        projectKey: String(m["project_key"]),
        issueType: String(m["issue_type"] ?? "Task"),
        isActive: m["is_enabled"] === true,
      }),
    );

    return {
      settings,
      mappings,
      departments: ((departments ?? []) as Array<{ code: string; name: string }>).map((d) => ({
        code: d.code,
        name: d.name,
      })),
    };
  });

const settingsSchema = z.object({
  siteUrl: z.string().trim().max(300),
  accountEmail: z.string().trim().max(200),
  apiToken: z.string().max(500).optional(),
  webhookSecret: z.string().max(200).optional(),
  defaultProjectKey: z.string().trim().max(50),
  defaultIssueType: z.string().trim().max(50),
  syncEnabled: z.boolean(),
  inboundEnabled: z.boolean(),
  statusMap: z.record(z.string(), z.string()).optional(),
});

export const saveJiraSettings = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((data: unknown) => settingsSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = (await getAdminDbClient()) as unknown as { from: (t: string) => any };
    const patch: Record<string, unknown> = {
      site_url: data.siteUrl.replace(/\/+$/, ""),
      account_email: data.accountEmail,
      default_project_key: data.defaultProjectKey,
      default_issue_type: data.defaultIssueType || "Task",
      sync_enabled: data.syncEnabled,
      inbound_enabled: data.inboundEnabled,
      updated_at: new Date().toISOString(),
    };
    if (data.statusMap) patch["status_map"] = data.statusMap;
    if (data.apiToken) patch["api_token"] = data.apiToken;
    if (data.webhookSecret) patch["webhook_secret"] = data.webhookSecret;

    const { error } = await admin.from("emis_jira_config").update(patch).eq("id", "default");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const testJiraConnection = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const { loadJiraConfig, testJiraConnection: runTest } = await import("@/lib/jira.server");
    const cfg = await loadJiraConfig();
    if (!cfg) return { ok: false, message: "Save the Jira URL, email and API token first." };
    const result = await runTest(cfg);
    const admin = (await getAdminDbClient()) as unknown as { from: (t: string) => any };
    await admin
      .from("emis_jira_config")
      .update({
        last_tested_at: new Date().toISOString(),
        last_test_message: result.message.slice(0, 500),
      })
      .eq("id", "default");
    return result;
  });

const mappingSchema = z.object({
  departmentCode: z.string().trim().min(1).max(40),
  projectKey: z.string().trim().min(1).max(50),
  issueType: z.string().trim().max(50).optional(),
  isActive: z.boolean().optional(),
});

export const saveJiraMapping = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((data: unknown) => mappingSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = (await getAdminDbClient()) as unknown as { from: (t: string) => any };
    const { error } = await admin.from("emis_jira_department_map").upsert({
      department_code: data.departmentCode,
      project_key: data.projectKey,
      issue_type: data.issueType || "Task",
      is_enabled: data.isActive ?? true,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteJiraMapping = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((data: unknown) => z.object({ departmentCode: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const admin = (await getAdminDbClient()) as unknown as { from: (t: string) => any };
    const { error } = await admin
      .from("emis_jira_department_map")
      .delete()
      .eq("department_code", data.departmentCode);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getJiraDashboard = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const { jiraStats, loadJiraConfig } = await import("@/lib/jira.server");
    const [stats, cfg] = await Promise.all([jiraStats(), loadJiraConfig()]);
    return { stats, configured: Boolean(cfg), syncEnabled: cfg?.syncEnabled === true };
  });

export const retryJiraSync = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const { retryPending, processOutbox } = await import("@/lib/jira.server");
    const outbox = await processOutbox(25);
    const retries = await retryPending(10);
    const results = [...outbox.results, ...retries.results];
    return {
      processed: outbox.processed,
      retried: retries.retried,
      succeeded: results.filter((row) => row.state === "synced").length,
      failed: results.filter((row) => row.state === "failed").length,
    };
  });

const bulkSchema = z.object({
  departments: z.array(z.string().max(40)).max(50).optional(),
  statuses: z.array(z.string().max(40)).max(10).optional(),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
  limit: z.number().min(1).max(500).optional(),
});

export const bulkSyncJira = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((data: unknown) => bulkSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const { bulkSync } = await import("@/lib/jira.server");
    // exactOptionalPropertyTypes: omit absent filters instead of passing undefined.
    const options: {
      departments?: string[];
      statuses?: string[];
      from?: string;
      to?: string;
      limit?: number;
    } = {};
    if (data.departments) options.departments = data.departments;
    if (data.statuses) options.statuses = data.statuses;
    if (data.from) options.from = data.from;
    if (data.to) options.to = data.to;
    if (data.limit !== undefined) options.limit = data.limit;
    return bulkSync(options);
  });
