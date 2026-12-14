/**
 * Executive dashboard — shared types and helpers.
 */
import type { ExecutiveReport } from "../../types/reporting-framework";

export type Section =
  | "overview"
  | "leads"
  | "lead-reports"
  | "pending-reviews"
  | "reviewed-reports"
  | "tasks"
  | "overdue-tasks"
  | "approvals"
  | "finance-requisitions"
  | "decisions"
  | "performance"
  | "report-detail";

export interface DeptRow {
  code: string;
  name: string;
  lead_staff_id: string | null;
  status: string;
}

export interface StaffRow {
  staff_id: string;
  full_name: string;
  position: string;
  department_code: string | null;
  department_name: string | null;
  email: string | null;
  status: string;
}

export interface TaskRow {
  task_id: string;
  title: string;
  description: string;
  staff_id: string | null;
  assigned_to_staff_id: string | null;
  department_code: string | null;
  priority: string;
  progression: string;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  comments: any[] | null;
  attachments: any[] | null;
  updated_at: string;
}

export type ExecReport = ExecutiveReport & {
  author_email?: string;
  attachments?: any[];
  /** In-document Executive signature, present once the report is approved. */
  signature_image?: string | null;
  signature_name?: string | null;
  signature_title?: string | null;
  signature_provider?: string | null;
  signature_reference?: string | null;
  signed_at?: string | null;
};

export function todayISO() {
  return new Date().toISOString().split("T")[0]!;
}

export function errorMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: string }).message);
  return "An error occurred while loading data.";
}

export function fmtDate(d: string | null): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return d;
  }
}

export function fmtDateTime(d: string | null): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return d;
  }
}

export function daysOverdue(due: string | null): number {
  if (!due) return 0;
  const diff = Math.floor((Date.parse(todayISO()) - Date.parse(due)) / 86400000);
  return diff > 0 ? diff : 0;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
