export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function text(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** Internal task progression values used by emis_staff_tasks. */
export const IMS_STATUSES = ["todo", "in_progress", "pending_review", "done"] as const;
export type ImsStatus = (typeof IMS_STATUSES)[number];

export const IMS_STATUS_LABELS: Record<ImsStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  pending_review: "Pending Review",
  done: "Done",
};

/** Jira status names are matched case-insensitively against these candidates. */
export const JIRA_STATUS_CANDIDATES: Record<ImsStatus, string[]> = {
  todo: ["to do", "todo", "open", "backlog", "selected for development"],
  in_progress: ["in progress", "in development", "doing", "started"],
  pending_review: ["in review", "review", "pending review", "code review", "waiting for review"],
  done: ["done", "closed", "resolved", "complete", "completed"],
};

export function mapJiraStatusToIms(
  jiraStatus: string | null,
  statusMap: Record<string, string>,
): ImsStatus | null {
  const raw = (jiraStatus ?? "").trim();
  if (!raw) return null;
  const override = statusMap[raw] ?? statusMap[raw.toLowerCase()];
  if (override && (IMS_STATUSES as readonly string[]).includes(override)) {
    return override as ImsStatus;
  }
  const needle = raw.toLowerCase();
  for (const status of IMS_STATUSES) {
    if (JIRA_STATUS_CANDIDATES[status].includes(needle)) return status;
  }
  return null;
}

export function mapImsStatusToJira(
  imsStatus: string,
  statusMap: Record<string, string>,
): string | null {
  const direct = statusMap[imsStatus];
  if (direct) return direct;
  const label = IMS_STATUS_LABELS[imsStatus as ImsStatus];
  return label ?? null;
}

/** Atlassian Document Format paragraph builder for Jira Cloud v3 fields. */
export function adfDocument(paragraphs: string[]): Record<string, unknown> {
  const content = paragraphs
    .filter((line) => line.trim().length > 0)
    .map((line) => ({
      type: "paragraph",
      content: [{ type: "text", text: line.slice(0, 30_000) }],
    }));
  return {
    type: "doc",
    version: 1,
    content: content.length > 0 ? content : [{ type: "paragraph", content: [] }],
  };
}

export function adfToPlainText(node: unknown): string {
  const out: string[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    const record = asRecord(value);
    if (record["type"] === "text" && typeof record["text"] === "string") {
      out.push(record["text"]);
    }
    if (record["type"] === "hardBreak") out.push("\n");
    if (record["content"]) walk(record["content"]);
    if (record["type"] === "paragraph") out.push("\n");
  };
  walk(node);
  return out
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function backoffMinutes(attempts: number): number {
  const capped = Math.min(Math.max(attempts, 1), 8);
  return Math.min(720, 2 ** capped);
}
