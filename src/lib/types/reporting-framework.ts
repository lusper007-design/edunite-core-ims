// EMIS Organizational Reporting Framework — shared types
// Three distinct reporting channels: HR, Operational, Executive

export type ReportingCategory = "hr" | "operational" | "executive";
export type SoWStatus = "draft" | "submitted" | "returned" | "accepted";
export type ReportStatus = "draft" | "submitted" | "changes_requested" | "reviewed" | "closed";
export type ActionStatus = "pending" | "in_progress" | "completed" | "closed";

export interface ReportingRoute {
  id: string;
  reporter_staff_id: string;
  recipient_staff_id: string;
  recipient_name: string;
  recipient_position: string;
  recipient_dept_name: string;
  category: ReportingCategory;
  department_code: string | null;
  is_active: boolean;
  notes: string;
  created_at: string;
}

export interface ScopeOfWork {
  id: string;
  reference: string;
  staff_id: string;
  department_code: string | null;
  period_label: string;
  title: string;
  responsibilities: string;
  key_activities: string;
  deliverables: string;
  reporting_period: string;
  status: SoWStatus;
  hr_feedback: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  // joined
  author_name?: string;
  author_position?: string;
  author_dept_name?: string;
}

export interface OperationalReport {
  id: string;
  reference: string;
  author_staff_id: string;
  recipient_staff_id: string;
  department_code: string;
  report_category: string;
  period_label: string;
  title: string;
  summary: string;
  achievements: string;
  challenges: string;
  next_steps: string;
  status: ReportStatus;
  feedback: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  parent_report_id: string | null;
  created_at: string;
  updated_at: string;
  // joined
  author_name?: string;
  author_position?: string;
  author_dept_name?: string;
  recipient_name?: string;
}

export interface ExecutiveReport {
  id: string;
  reference: string;
  author_staff_id: string;
  recipient_staff_id: string;
  department_code: string;
  period_label: string;
  title: string;
  executive_summary: string;
  key_achievements: string;
  challenges: string;
  resource_needs: string;
  status: ReportStatus;
  feedback: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  source_report_ids: string[];
  created_at: string;
  updated_at: string;
  // in-document signature, present once the Executive approves the report
  signature_image?: string | null;
  signature_name?: string | null;
  signature_title?: string | null;
  signature_provider?: string | null;
  signature_reference?: string | null;
  signed_at?: string | null;
  // joined
  author_name?: string;
  author_position?: string;
  author_dept_name?: string;
  recipient_name?: string;
}

export interface ExecutiveAction {
  id: string;
  executive_report_id: string;
  report_title?: string;
  assigned_to_staff_id: string;
  assignee_name?: string;
  assigned_by_staff_id: string;
  description: string;
  due_at: string | null;
  status: ActionStatus;
  resolution_note: string;
  created_at: string;
  updated_at: string;
}

export interface ReportingWorkspace {
  staffId: string;
  routes: ReportingRoute[];
  operationalReports: OperationalReport[];
  executiveReports: ExecutiveReport[];
  scopeOfWork: ScopeOfWork[];
  assignedActions: ExecutiveAction[];
}

export interface LeadInbox {
  leadId: string;
  category: ReportingCategory;
  reporters: Array<{
    reporter_staff_id: string;
    full_name: string;
    position: string;
    department_code: string;
    department_name: string;
  }>;
  operationalReports: OperationalReport[];
  scopeOfWork: ScopeOfWork[];
  executiveReports: ExecutiveReport[];
  executiveActions: ExecutiveAction[];
}

export interface AdminReportingRelationship {
  id: string;
  category: ReportingCategory;
  is_active: boolean;
  department_code: string | null;
  notes: string;
  reporter: { staff_id: string; name: string; position: string; dept: string };
  recipient: { staff_id: string; name: string; position: string; dept: string };
  created_at: string;
}

export const CATEGORY_LABELS: Record<ReportingCategory, string> = {
  hr: "HR Administrative",
  operational: "Operational / Departmental",
  executive: "Executive",
};

export const STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  changes_requested: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  returned: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  reviewed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  accepted: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  closed: "bg-muted text-muted-foreground",
  pending: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  in_progress: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  completed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
};

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    draft: "Draft",
    submitted: "Submitted",
    changes_requested: "Changes Requested",
    returned: "Returned",
    reviewed: "Reviewed",
    accepted: "Accepted",
    closed: "Closed",
    pending: "Pending",
    in_progress: "In Progress",
    completed: "Completed",
  };
  return map[status] ?? status;
}
