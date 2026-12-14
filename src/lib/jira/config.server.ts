import { asRecord, text } from "@/lib/jira/shared";
import type { LooseDb } from "@/lib/jira/db-types";

export type JiraConfig = {
  siteUrl: string;
  email: string;
  apiToken: string;
  defaultProjectKey: string | null;
  defaultIssueType: string;
  syncEnabled: boolean;
  statusMap: Record<string, string>;
  webhookSecret: string | null;
};

export type JiraResponse = {
  ok: boolean;
  status: number;
  data: unknown;
  error: string | null;
};

export function normaliseSiteUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function readJiraConfig(db: LooseDb): Promise<JiraConfig | null> {
  const { data } = await db.from("emis_jira_config").select("*").eq("id", "default").maybeSingle();
  const row = asRecord(data);
  const siteUrl = normaliseSiteUrl(text(row["site_url"]) ?? "");
  const email = text(row["account_email"]) ?? "";
  const apiToken = text(row["api_token"]) ?? "";
  if (!siteUrl || !email || !apiToken) return null;
  const statusMap: Record<string, string> = {};
  for (const [key, value] of Object.entries(asRecord(row["status_map"]))) {
    const mapped = text(value);
    if (mapped) statusMap[key] = mapped;
  }
  return {
    siteUrl,
    email,
    apiToken,
    defaultProjectKey: text(row["default_project_key"]),
    defaultIssueType: text(row["default_issue_type"]) ?? "Task",
    syncEnabled: row["sync_enabled"] === true,
    statusMap,
    webhookSecret: text(row["webhook_secret"]),
  };
}

export async function jiraFetch(
  config: JiraConfig,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<JiraResponse> {
  const url = `${config.siteUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const auth = `Basic ${btoa(`${config.email}:${config.apiToken}`)}`;
  const method = init.method ?? "GET";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method,
        headers: {
          Authorization: auth,
          Accept: "application/json",
          ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        signal: AbortSignal.timeout(20_000),
      });

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("retry-after") ?? "2");
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(10, Math.max(1, retryAfter)) * 1000),
        );
        continue;
      }

      const raw = await response.text();
      let parsed: unknown = null;
      if (raw) {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = raw;
        }
      }
      if (!response.ok) {
        const body = asRecord(parsed);
        const messages = Array.isArray(body["errorMessages"])
          ? body["errorMessages"].join("; ")
          : "";
        const detail =
          messages || text(body["message"]) || text(body["error"]) || raw.slice(0, 300);
        return {
          ok: false,
          status: response.status,
          data: parsed,
          error: `Jira responded ${response.status}${detail ? `: ${detail}` : ""}`,
        };
      }
      return { ok: true, status: response.status, data: parsed, error: null };
    } catch (error) {
      if (attempt === 2) {
        const message = error instanceof Error ? error.message : "Unknown network error";
        return { ok: false, status: 0, data: null, error: `Could not reach Jira: ${message}` };
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  return { ok: false, status: 0, data: null, error: "Jira request was rate limited repeatedly." };
}

export async function testJiraConnection(
  config: JiraConfig,
): Promise<{ ok: boolean; message: string }> {
  const result = await jiraFetch(config, "/rest/api/3/myself");
  if (!result.ok) return { ok: false, message: result.error ?? "Connection failed." };
  const body = asRecord(result.data);
  const name = text(body["displayName"]) ?? text(body["emailAddress"]) ?? "the Jira account";
  return { ok: true, message: `Connected as ${name}.` };
}
