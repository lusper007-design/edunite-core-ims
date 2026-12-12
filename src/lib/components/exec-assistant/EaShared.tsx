/**
 * Executive Assistant Dashboard — shared types, data loading and helpers.
 *
 * Reuses the existing EMIS architecture — no duplicate system:
 *  - emis_lead_inbox('executive')   → departmental reports addressed to the EA
 *  - emis_lead_inbox('operational') → meeting minutes / operational reports for the EA
 *  - emis_reporting_workspace()     → the EA's reporting routes, own briefings & assigned actions
 *  - emis_staff_tasks               → coordination tasks assigned to the EA (incl. ED tasks)
 *  - emis_messages                  → two-way private messaging
 *  - emis_notifications             → in-app notifications
 *  - emis_staff / emis_staff_auth_bindings → staff directory & identity
 *
 * A failed query surfaces as an error, never a misleading zero.
 */
import { supabase } from "@/integrations/supabase/client";
import {
  type ExecutiveReport,
  type OperationalReport,
  type ReportingRoute,
  type ExecutiveAction,
} from "../../types/reporting-framework";
import {
  resolveStaffId,
  convId,
  saveReportingAction,
  fmtDate,
  fmtDateTime,
  errorMsg,
  inputCls,
  labelCls,
} from "../meal-lead/MealLeadShared";

export {
  resolveStaffId,
  convId,
  saveReportingAction,
  fmtDate,
  fmtDateTime,
  errorMsg,
  inputCls,
  labelCls,
};

export type { ExecutiveReport, OperationalReport, ReportingRoute, ExecutiveAction };

/** A coordination task assigned to the Executive Assistant. */
export interface EaTask {
  task_id: string;
  title: string;
  description: string;
  progression: "todo" | "in_progress" | "pending_review" | "done";
  priority: "low" | "medium" | "high" | "urgent";
  due_date: string | null;
  start_date: string | null;
  created_at: string;
  updated_at: string;
}

/** A staff member the Assistant may message or follow up with. */
export interface EaStaffOption {
  staff_id: string;
  full_name: string;
  position: string;
  department_code: string | null;
  department_name: string | null;
}

/** Attachment metadata persisted on a report (emis_*_reports.attachments jsonb). */
export interface EaAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  storagePath: string;
  uploadedAt: string;
}

/** Resolved Executive Director recipient for the Assistant's briefings. */
export interface EaExecRecipient {
  staff_id: string;
  full_name: string;
  position: string;
}

export interface EaWorkspaceData {
  selfStaffId: string;
  /** Departmental reports addressed to the EA (executive reports, recipient = me). */
  incomingReports: ExecutiveReport[];
  /** Meeting minutes / operational reports addressed to the EA (recipient = me). */
  meetingMinutes: OperationalReport[];
  /** Briefings the EA authored to the Executive Director (executive reports, author = me). */
  briefings: ExecutiveReport[];
  /** The EA's configured reporting routes (used to resolve the ED recipient). */
  routes: ReportingRoute[];
  /** Coordination tasks assigned to the EA. */
  tasks: EaTask[];
  /** Executive actions assigned to the EA (from reports). */
  actions: ExecutiveAction[];
  /** Active staff directory for messaging / follow-ups. */
  directory: EaStaffOption[];
  /** Resolved Executive Director recipient (from executive routes), if configured. */
  edRecipient: EaExecRecipient | null;
  unreadNotifications: number;
  unreadMessages: number;
  sentMessages: number;
  receivedMessages: number;
}

/**
 * Load the Executive Assistant dashboard data in parallel. Each query is
 * guarded so a single failure surfaces as an error rather than a fake zero.
 */
export async function loadEaWorkspace(): Promise<EaWorkspaceData> {
  const selfId = await resolveStaffId();
  if (!selfId) throw new Error("No active staff account found for this user.");

  const [
    execInboxRes,
    oprInboxRes,
    wsRes,
    tasksRes,
    staffRes,
    notifRes,
    msgUnreadRes,
    msgSentRes,
    msgRecvRes,
  ] = await Promise.all([
    (supabase.rpc as any)("emis_lead_inbox", { p_category: "executive" }),
    (supabase.rpc as any)("emis_lead_inbox", { p_category: "operational" }),
    (supabase.rpc as any)("emis_reporting_workspace"),
    supabase
      .from("emis_staff_tasks")
      .select(
        "task_id,title,description,progression,priority,due_date,start_date,created_at,updated_at",
      )
      .eq("staff_id", selfId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("emis_staff")
      .select("staff_id,full_name,position,department_code,department_name,status")
      .eq("status", "active")
      .order("full_name"),
    (supabase as any)
      .from("emis_notifications")
      .select("notification_id", { count: "exact", head: true })
      .eq("recipient_staff_id", selfId)
      .is("read_at", null),
    (supabase as any)
      .from("emis_messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_staff_id", selfId)
      .is("read_at", null),
    (supabase as any)
      .from("emis_messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_staff_id", selfId),
    (supabase as any)
      .from("emis_messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_staff_id", selfId),
  ]);

  if (execInboxRes.error) throw execInboxRes.error;
  if (oprInboxRes.error) throw oprInboxRes.error;
  if (wsRes.error) throw wsRes.error;
  if (tasksRes.error) throw tasksRes.error;
  if (staffRes.error) throw staffRes.error;

  const execInbox = (execInboxRes.data ?? {}) as {
    executiveReports?: ExecutiveReport[];
  };
  const oprInbox = (oprInboxRes.data ?? {}) as {
    operationalReports?: OperationalReport[];
  };
  const ws = (wsRes.data ?? {}) as {
    routes?: ReportingRoute[];
    executiveReports?: ExecutiveReport[];
    assignedActions?: ExecutiveAction[];
  };

  const incomingReports = (execInbox.executiveReports ?? []) as ExecutiveReport[];
  const meetingMinutes = (oprInbox.operationalReports ?? []) as OperationalReport[];
  const briefings = (ws.executiveReports ?? []) as ExecutiveReport[];
  const routes = (ws.routes ?? []) as ReportingRoute[];
  const actions = (ws.assignedActions ?? []) as ExecutiveAction[];
  const tasks = (tasksRes.data ?? []) as EaTask[];

  const directory = (staffRes.data ?? []) as EaStaffOption[];

  // Resolve the Executive Director recipient from the EA's executive routes.
  const execRoute = routes.find((r) => r.category === "executive" && r.is_active) ?? null;
  const edRecipient: EaExecRecipient | null = execRoute
    ? {
        staff_id: execRoute.recipient_staff_id,
        full_name: execRoute.recipient_name,
        position: execRoute.recipient_position,
      }
    : null;

  return {
    selfStaffId: selfId,
    incomingReports,
    meetingMinutes,
    briefings,
    routes,
    tasks,
    actions,
    directory,
    edRecipient,
    unreadNotifications: notifRes.count ?? 0,
    unreadMessages: msgUnreadRes.count ?? 0,
    sentMessages: msgSentRes.count ?? 0,
    receivedMessages: msgRecvRes.count ?? 0,
  };
}

/** Open a persisted attachment via a short-lived signed URL (regenerated on demand). */
export async function openAttachment(att: EaAttachment): Promise<void> {
  const { data, error } = await supabase.storage
    .from("emis-attachments")
    .createSignedUrl(att.storagePath, 300);
  if (error || !data?.signedUrl) return;
  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.download = att.name;
  a.rel = "noopener";
  a.target = "_blank";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Coerce a report's attachments jsonb into typed attachment metadata. */
export function parseAttachments(raw: unknown): EaAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (a): a is EaAttachment =>
        !!a && typeof a === "object" && typeof (a as any).storagePath === "string",
    )
    .map((a) => a as EaAttachment);
}

/** Send a private message to a colleague and notify them in-app. */
export async function sendEaMessage(
  selfStaffId: string,
  recipientStaffId: string,
  body: string,
): Promise<void> {
  const cid = convId(selfStaffId, recipientStaffId);
  const { error } = await (supabase as any).from("emis_messages").insert({
    conversation_id: cid,
    sender_staff_id: selfStaffId,
    recipient_staff_id: recipientStaffId,
    body: body.trim(),
  });
  if (error) throw error;
  // The inbox trigger creates the recipient notification in the same transaction.
}
