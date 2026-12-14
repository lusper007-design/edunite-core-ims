/**
 * Client-safe notification deep-link routing.
 *
 * Maps an in-app notification (from emis_notifications) to the dashboard
 * application — and staff sub-section where applicable — that holds the
 * associated record. The navbar bell uses this so clicking a notification
 * navigates to the correct filtered application instead of a generic home.
 *
 * The destination view still enforces access (AppShell `canAccessTab`), so a
 * user who can no longer reach a record is redirected to their own dashboard
 * rather than to a protected page.
 */
export interface NotificationNavTarget {
  /** Launcher tab id, e.g. "finance-lead" or "staff-dashboard". */
  tab: string;
  /** Staff workspace sub-section, only for staff-dashboard targets. */
  staffSection?: string;
}

export function notificationNavTarget(
  n: {
    notification_type?: string | null;
    record_type?: string | null;
    record_id?: string | null;
  },
  viewer: { role?: string; hr?: boolean; executive?: boolean } = {},
): NotificationNavTarget {
  const type = (n.notification_type || "").toLowerCase();
  const rtype = (n.record_type || "").toLowerCase();

  if (n.record_id && (rtype === "inbox_chat" || rtype === "inbox_report"))
    return { tab: (rtype === "inbox_chat" ? "inbox-chat:" : "inbox-reports:") + n.record_id };
  if (viewer.executive) {
    const key = type + " " + rtype;
    if (/finance|invoice|requisition/.test(key)) return { tab: "exec-finance-requisitions" };
    if (key.includes("leave")) return { tab: "exec-approvals" };
    if (key.includes("decision")) return { tab: "exec-decisions" };
    if (key.includes("task")) return { tab: "exec-tasks" };
    if (key.includes("report")) return { tab: "exec-pending-reviews" };
    if (key.includes("message")) return { tab: "inbox-chat" };
    return { tab: "notifications" };
  }
  if (viewer.hr && type.endsWith("_submission")) {
    if (type === "leave_submission") return { tab: "hr-leave" };
    if (type === "attendance_submission") return { tab: "hr-attendance" };
    if (type === "hr_form_submission") return { tab: "hr-forms" };
  }

  if (type === "operational_report_confirmation")
    return { tab: "staff-dashboard", staffSection: "reports" };
  // Executive reports — open the ED's pending-review queue.
  if (rtype === "executive_report" || type.includes("executive_report"))
    return { tab: "exec-pending-reviews" };

  if (type === "task_progress") {
    if (["vlc_lead", "vlc_overview"].includes(viewer.role ?? "")) return { tab: "vlc-tasks" };
    if (
      ["finance_lead", "management_finance", "finance_admin", "finance_overview_review"].includes(
        viewer.role ?? "",
      )
    )
      return { tab: "finance-manager-tasks" };
  }
  // Tasks (assigned, progress requests, comments).
  if (
    rtype === "task" ||
    type.includes("task_assigned") ||
    type === "executive_task_assigned" ||
    type === "executive_progress_request" ||
    type === "task_comment"
  )
    return { tab: "staff-dashboard", staffSection: "my-tasks" };

  // Leave requests.
  if (rtype === "leave" || type.includes("leave"))
    return { tab: "staff-dashboard", staffSection: "leave" };

  // Attendance.
  if (rtype === "attendance" || type.includes("attendance"))
    return { tab: "staff-dashboard", staffSection: "attendance" };

  // Grievances.
  if (rtype === "grievance" || type.includes("grievance"))
    return { tab: "staff-dashboard", staffSection: "my-tasks" };

  // Finance requisitions & invoices.
  if (
    rtype === "finance_requisition" ||
    rtype === "invoice" ||
    type.includes("financial") ||
    type.includes("invoice")
  )
    return { tab: "finance-lead" };

  // Operational / departmental reports.
  if (
    rtype === "operational_report" ||
    type.includes("operational_report") ||
    type.includes("report_submitted")
  )
    return { tab: "reporting" };

  // Cross-department coordination.
  if (rtype === "cross_dept_request" || type.includes("cross_dept")) return { tab: "cross-dept" };

  // Private messages.
  if (rtype === "message" || type.includes("message"))
    return { tab: "staff-dashboard", staffSection: "messages" };

  // Announcements and anything else land on the notifications centre.
  return { tab: "notifications" };
}
