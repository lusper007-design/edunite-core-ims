/**
 * Shared types + helpers for the VLC Lead dashboard.
 */
import {
  type StaffTask,
  type ProgressionStage,
  isOverdue,
  isApproaching,
  daysUntilDue,
} from "../staff/task-jira-export";
import { COLUMNS, PRIORITY_STYLES } from "../staff/TaskCard";

export const VLC_DEPT = "VLC";

export interface VlcStaff {
  staff_id: string;
  department_code?: string | null;
  full_name: string;
  position: string;
  department_name: string;
  department_code: string | null;
  region: string | null;
}

export interface TaskComment {
  id: string;
  author: string;
  authorStaffId: string | null;
  text: string;
  createdAt: string;
}

export interface LeadTask extends StaffTask {
  staff_id?: string | null;
  assigned_to_staff_id?: string | null;
  department_code?: string | null;
  comments?: TaskComment[];
}

export { COLUMNS, PRIORITY_STYLES, isOverdue, isApproaching, daysUntilDue };
export type { ProgressionStage };

export function mapStaffRow(r: any): VlcStaff {
  return {
    staff_id: r.staff_id,
    full_name: r.full_name,
    department_code: r.department_code,
    position: r.position,
    department_name: r.department_name,
    department_code: r.department_code ?? null,
    region: r.region ?? null,
  };
}

export function mapTaskRow(row: any): LeadTask {
  return {
    task_id: row.task_id,
    staff_id: row.staff_id ?? null,
    title: row.title,
    description: row.description || "",
    progression: (row.progression || "todo") as ProgressionStage,
    priority: (row.priority || "medium") as any,
    start_date: row.start_date ?? null,
    due_date: row.due_date ?? null,
    jira_key: row.jira_key,
    jira_issue_type: row.jira_issue_type || "Task",
    position: row.position ?? 0,
    tags: Array.isArray(row.tags) ? row.tags : [],
    estimated_hours: row.estimated_hours,
    completed_at: row.completed_at,
    created_at: row.created_at || new Date().toISOString(),
    reminder_state: row.reminder_state ?? null,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    assigned_to_staff_id: row.assigned_to_staff_id ?? null,
    department_code: row.department_code ?? null,
    comments: Array.isArray(row.comments) ? row.comments : [],
  };
}
