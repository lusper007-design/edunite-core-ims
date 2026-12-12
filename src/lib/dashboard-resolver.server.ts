/**
 * Dashboard auto-resolution for staff invitation validation.
 *
 * When a staff directory record has no `dashboard_key`, we derive a sensible
 * default from the staff member's position and department instead of blocking
 * the invitation. The resolved dashboard is persisted back to the staff record
 * so subsequent sign-in routing and invitation attempts use it directly.
 *
 * This keeps role-to-dashboard associations automatic while preserving any
 * explicit dashboard a Super Admin has already configured.
 */

export interface ResolvedDashboard {
  dashboardKey: string;
  dashboardName: string;
}

const DEFAULT_STAFF_DASHBOARD: ResolvedDashboard = {
  dashboardKey: "staff-dashboard",
  dashboardName: "Regular Staff Dashboard",
};

/**
 * Resolve a dashboard for a staff member based on position + department.
 * Pure function — does not touch the database.
 */
export function resolveDashboardForStaff(input: {
  position?: string | null;
  departmentCode?: string | null;
  staffId?: string | null;
}): ResolvedDashboard {
  const pos = (input.position || "").toLowerCase();

  // Position matching is only a convenience for an unconfigured staff account.
  // It must never grant Executive Director access to an Executive Assistant.
  if (pos.includes("executive assistant") || pos.includes("personal assistant")) {
    return { dashboardKey: "personal_assistant", dashboardName: "Executive Assistant Dashboard" };
  }
  if (pos.includes("national coordinator")) {
    return {
      dashboardKey: "national_coordinator",
      dashboardName: "National Coordinator Dashboard",
    };
  }
  if (pos.includes("regional field trainer") || pos.includes("field trainer")) {
    return {
      dashboardKey: "regional_field_trainer",
      dashboardName: "Regional Field Trainer Dashboard",
    };
  }
  if (
    pos.includes("executive director") ||
    pos.includes("executive lead") ||
    pos.includes("chief executive officer") ||
    pos === "ceo"
  ) {
    return { dashboardKey: "executive-dashboard", dashboardName: "Executive Lead Dashboard" };
  }
  if (pos.includes("hr") || pos.includes("human")) {
    return { dashboardKey: "hr-module", dashboardName: "Human Resources Management" };
  }
  if (pos.includes("finance") && pos.includes("lead")) {
    return { dashboardKey: "finance-lead", dashboardName: "Finance Lead Dashboard" };
  }
  if (pos.includes("meal") && (pos.includes("lead") || pos.includes("coordinator"))) {
    return { dashboardKey: "meal_lead", dashboardName: "MEAL Lead Dashboard" };
  }
  if ((pos.includes("ict") || pos.includes("marketing")) && pos.includes("lead")) {
    return { dashboardKey: "ict_marketing_lead", dashboardName: "ICT & Marketing Lead Dashboard" };
  }
  if ((pos.includes("enrollment") || pos.includes("recruitment")) && pos.includes("lead")) {
    return {
      dashboardKey: "enrollment_recruitment_lead",
      dashboardName: "Enrollment & Recruitment Lead Dashboard",
    };
  }
  if (pos.includes("vlc") && pos.includes("lead")) {
    return { dashboardKey: "vlc_lead", dashboardName: "VLC Lead Dashboard" };
  }

  // Do not turn department membership into a privileged application role.
  // Super Admin must assign the real role and dashboard explicitly.
  return DEFAULT_STAFF_DASHBOARD;
}
