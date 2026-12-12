/**
 * Organisational Performance Overview — consolidated management statistics
 * computed entirely from existing database records. No fictional data.
 *
 * Returns a single payload the Executive Overview renders. Uses the admin
 * client for aggregate counts (read-only) so the executive sees the whole
 * organisation regardless of RLS scoping on individual rows.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCallerStaffContext } from "./server-guards";

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

export interface DeptPerfRow {
  code: string;
  name: string;
  staff_count: number;
  reports_submitted: number;
  reports_pending: number;
  open_tasks: number;
  overdue_tasks: number;
  sow_accepted: number;
}

export interface OrgPerformancePayload {
  totalActiveEmployees: number;
  departments: DeptPerfRow[];
  activeProgrammes: number;
  workPlanCompletionPct: number;
  pendingDepartmentalReports: number;
  overdueAssignments: number;
  pendingExecutiveApprovals: number;
  financialCommitments: number;
  programmeImplementationPct: number;
  mealIndicatorAchievements: number;
  generatedAt: string;
}

export const getOrganisationalPerformance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." } as any;
    if (!staffCtx.roles.some((role) => ["executive_director", "executive_lead"].includes(role))) {
      return { ok: false, error: "Executive Management authorization required." } as any;
    }
    const admin = await adminClient();

    const today = new Date().toISOString().split("T")[0]!;

    // Active employees
    const { count: totalActiveEmployees } = await admin
      .from("emis_staff")
      .select("staff_id", { count: "exact", head: true })
      .eq("status", "active");

    // Active departments
    const { data: depts } = await admin
      .from("emis_departments")
      .select("code, name")
      .eq("status", "active")
      .order("name");

    // Staff per department
    const { data: staffByDept } = await admin
      .from("emis_staff")
      .select("department_code")
      .eq("status", "active");
    const staffCount: Record<string, number> = {};
    for (const s of staffByDept ?? []) {
      const c = (s as any).department_code;
      if (c) staffCount[c] = (staffCount[c] ?? 0) + 1;
    }

    // Executive reports by department + status
    const { data: execReports } = await admin
      .from("emis_executive_reports")
      .select("department_code, status");
    const { data: opReports } = await admin
      .from("emis_operational_reports")
      .select("department_code, status");

    // Tasks
    const { data: tasks } = await admin
      .from("emis_staff_tasks")
      .select("department_code, progression, due_date, completed_at");
    const { count: overdueAssignments } = await admin
      .from("emis_staff_tasks")
      .select("task_id", { count: "exact", head: true })
      .in("progression", ["todo", "in_progress"])
      .lt("due_date", today)
      .is("completed_at", null);

    // Scope of work (work plans) — accepted vs total
    const { data: sow } = await admin.from("emis_scope_of_work").select("department_code, status");

    // These metrics cover the VLC programme register, not all organisational programmes.
    const { count: activeProgrammes, error: programmeError } = await admin
      .from("vlc_programmes")
      .select("id", { count: "exact", head: true })
      .eq("status", "active");
    const { data: vlcActivities, error: activitiesError } = await admin
      .from("vlc_activities")
      .select("status, progress");
    if (programmeError || activitiesError) {
      return { ok: false, error: "Programme and work-plan metrics could not be loaded." } as any;
    }

    // Pending executive approvals — leave requests submitted + cross-dept forwarded to ED
    const { count: leavePending } = await admin
      .from("emis_leave_requests")
      .select("leave_id", { count: "exact", head: true })
      .eq("status", "submitted");
    const { count: crossFwd } = await admin
      .from("emis_cross_dept_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "Forwarded to Executive Director");

    // Show outstanding MWK commitments separately from other currencies.
    // This remains a request-level summary pending linkage to payment settlement.
    const { data: finRows, error: commitmentsError } = await admin
      .from("emis_financial_requests")
      .select("amount, currency, status");
    const commitmentStatuses = new Set([
      "ED Approved",
      "Approved by Executive Director",
      "Forwarded to Executive Director",
    ]);
    if (commitmentsError) return { ok: false, error: "Commitments could not be loaded." } as any;
    const financialCommitments = (finRows ?? [])
      .filter((f: any) => (f.currency ?? "MWK") === "MWK" && commitmentStatuses.has(f.status))
      .reduce((sum: number, f: any) => sum + (Number(f.amount) || 0), 0);

    // Verified indicators that have reached an actual target.
    const { data: indicators, error: indicatorsError } = await admin
      .from("meal_indicators")
      .select("target, actual, verification_status");
    if (indicatorsError) return { ok: false, error: "MEAL indicators could not be loaded." } as any;
    const verifiedIndicators = (indicators ?? []).filter(
      (i: any) => i.verification_status === "verified",
    );
    const mealIndicatorAchievements = verifiedIndicators.filter(
      (i: any) =>
        i.target != null &&
        Number(i.target) > 0 &&
        i.actual != null &&
        Number(i.actual) >= Number(i.target),
    ).length;

    // Build per-department performance rows.
    const deptRows: DeptPerfRow[] = (depts ?? []).map((d: any) => {
      const code = d.code;
      const execForDept = (execReports ?? []).filter((r: any) => r.department_code === code);
      const opForDept = (opReports ?? []).filter((r: any) => r.department_code === code);
      const reportsSubmitted = execForDept.length + opForDept.length;
      const reportsPending =
        execForDept.filter((r: any) => r.status === "submitted").length +
        opForDept.filter((r: any) => r.status === "submitted").length;
      const tasksForDept = (tasks ?? []).filter((t: any) => t.department_code === code);
      const openTasks = tasksForDept.filter(
        (t: any) => t.progression === "todo" || t.progression === "in_progress",
      ).length;
      const overdueTasks = tasksForDept.filter(
        (t: any) =>
          (t.progression === "todo" || t.progression === "in_progress") &&
          t.due_date &&
          t.due_date < today &&
          !t.completed_at,
      ).length;
      const sowAccepted = (sow ?? []).filter(
        (s: any) => s.department_code === code && s.status === "accepted",
      ).length;
      return {
        code,
        name: d.name,
        staff_count: staffCount[code] ?? 0,
        reports_submitted: reportsSubmitted,
        reports_pending: reportsPending,
        open_tasks: openTasks,
        overdue_tasks: overdueTasks,
        sow_accepted: sowAccepted,
      };
    });

    // Work-plan completion is the fraction of non-cancelled VLC activities completed.
    const measurableActivities = (vlcActivities ?? []).filter((a: any) => a.status !== "cancelled");
    const completeActivities = measurableActivities.filter((a: any) => a.status === "completed");
    const workPlanCompletionPct =
      measurableActivities.length > 0
        ? Math.round((completeActivities.length / measurableActivities.length) * 100)
        : 0;

    const programmeImplementationPct =
      measurableActivities.length > 0
        ? Math.round(
            measurableActivities.reduce(
              (sum: number, a: any) =>
                sum +
                (a.status === "completed"
                  ? 100
                  : Math.min(100, Math.max(0, Number(a.progress) || 0))),
              0,
            ) / measurableActivities.length,
          )
        : 0;

    const pendingDepartmentalReports =
      (execReports ?? []).filter((r: any) => r.status === "submitted").length +
      (opReports ?? []).filter((r: any) => r.status === "submitted").length;

    const payload: OrgPerformancePayload = {
      totalActiveEmployees: totalActiveEmployees ?? 0,
      departments: deptRows,
      activeProgrammes: activeProgrammes ?? 0,
      workPlanCompletionPct,
      pendingDepartmentalReports,
      overdueAssignments: overdueAssignments ?? 0,
      pendingExecutiveApprovals: (leavePending ?? 0) + (crossFwd ?? 0),
      financialCommitments,
      programmeImplementationPct,
      mealIndicatorAchievements,
      mealIndicatorsTotal: verifiedIndicators.length,
      generatedAt: new Date().toISOString(),
    } as any;

    return { ok: true, data: payload };
  });
