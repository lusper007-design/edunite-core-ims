export type ProgressionStage = "todo" | "in_progress" | "pending_review" | "done";

/** Metadata for a Cloud-Storage-backed document attached to a task or work plan.
 *  The file bytes live in the private `emis-attachments` bucket; only this
 *  metadata is persisted to the record's `attachments` jsonb column. */
export interface TaskAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  storagePath: string;
  uploadedAt: string;
}

export interface StaffTask {
  assigned_to_staff_id?: string | null;
  task_id: string;
  title: string;
  description: string;
  progression: ProgressionStage;
  priority: "low" | "medium" | "high" | "urgent";
  /** Start of the time period this task is anchored to (ISO date). */
  start_date: string | null;
  /** End of the time period / due date (ISO date). When it elapses or
   *  approaches, reminder notifications fire through the notification bell. */
  due_date: string | null;
  jira_key: string | null;
  jira_issue_type: string;
  position: number;
  tags: string[];
  estimated_hours: number | null;
  completed_at: string | null;
  created_at: string;
  /** Document attachments (any size / any type except video), stored in the
   *  private emis-attachments storage bucket. Persisted in the
   *  `attachments` jsonb column on emis_staff_tasks. */
  attachments?: TaskAttachment[];
  /** Tracks which due-date reminders (approaching / overdue) have already
   *  fired so the client hook does not re-notify on every render. */
  reminder_state?: {
    approaching_sent?: string | null;
    overdue_sent?: string | null;
  } | null;
  /** When a completed-task report is submitted to a Team Lead, this holds the
   *  emis_operational_reports.id the task is linked to. The Lead's review of
   *  that report drives the task's status (accepted → Done, returned → In
   *  Progress). */
  linked_report_id?: string | null;
  /** Review feedback returned by the Team Lead on the linked report. */
  review_feedback?: string | null;
}

/** Approaching-due reminder fires this many days before the due date. */
export const APPROACHING_REMINDER_DAYS = 2;

/** True when a due date has elapsed (past today, local calendar). */
export function isOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false;
  const today = new Date();
  const due = new Date(dueDate + "T00:00:00");
  today.setHours(0, 0, 0, 0);
  return due.getTime() < today.getTime();
}

/** Days remaining until due date (negative if overdue). Null if no due date. */
export function daysUntilDue(dueDate: string | null): number | null {
  if (!dueDate) return null;
  const today = new Date();
  const due = new Date(dueDate + "T00:00:00");
  today.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

/** True when the due date is within APPROACHING_REMINDER_DAYS and not past. */
export function isApproaching(dueDate: string | null): boolean {
  const days = daysUntilDue(dueDate);
  if (days === null || days < 0) return false;
  return days <= APPROACHING_REMINDER_DAYS;
}

export function exportTasksToJiraCSV(tasks: StaffTask[]): void {
  const headers = [
    "Issue key",
    "Issue id",
    "Summary",
    "Description",
    "Status",
    "Issue Type",
    "Priority",
    "Due Date",
    "Start Date",
    "Labels",
    "Original Estimate (hours)",
    "Created",
  ];

  const progressionToJiraStatus: Record<ProgressionStage, string> = {
    todo: "To Do",
    in_progress: "In Progress",
    pending_review: "In Review",
    done: "Done",
  };

  const rows = tasks.map((t) => {
    const escape = (val: string | null | undefined) => {
      if (!val) return '""';
      return `"${String(val).replace(/"/g, '""')}"`;
    };

    return [
      escape(t.jira_key || ""),
      escape(t.task_id),
      escape(t.title),
      escape(t.description),
      escape(progressionToJiraStatus[t.progression] || "To Do"),
      escape(t.jira_issue_type || "Task"),
      escape(t.priority.toUpperCase()),
      escape(t.due_date || ""),
      escape(t.start_date || ""),
      escape(t.tags.join(" ")),
      escape(t.estimated_hours ? String(t.estimated_hours) : ""),
      escape(t.created_at),
    ].join(",");
  });

  const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute(
    "download",
    `edunite_tasks_jira_export_${new Date().toISOString().slice(0, 10)}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportTasksToJiraJSON(tasks: StaffTask[]): void {
  const progressionToJiraStatus: Record<ProgressionStage, string> = {
    todo: "To Do",
    in_progress: "In Progress",
    pending_review: "In Review",
    done: "Done",
  };

  const jiraData = {
    projects: [
      {
        name: "Edunite2Serve IMS Tasks",
        key: "EDU",
        issues: tasks.map((t) => ({
          key: t.jira_key || undefined,
          externalId: t.task_id,
          summary: t.title,
          description: t.description,
          status: progressionToJiraStatus[t.progression],
          issueType: t.jira_issue_type || "Task",
          priority: t.priority.charAt(0).toUpperCase() + t.priority.slice(1),
          startDate: t.start_date || undefined,
          dueDate: t.due_date,
          labels: t.tags,
          estimate: t.estimated_hours ? `${t.estimated_hours}h` : undefined,
          created: t.created_at,
        })),
      },
    ],
  };

  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(jiraData, null, 2))}`;
  const link = document.createElement("a");
  link.setAttribute("href", jsonString);
  link.setAttribute(
    "download",
    `edunite_tasks_jira_export_${new Date().toISOString().slice(0, 10)}.json`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
