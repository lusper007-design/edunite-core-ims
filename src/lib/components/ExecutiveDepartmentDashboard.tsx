import { useTaskRecipients } from "./useTaskRecipients";
import { ExecutiveApprovalInbox } from "./exec-lead/ExecutiveApprovalInbox";
import { useTaskSync } from "@/lib/use-task-sync";
/**
 * ExecutiveDepartmentDashboard — Executive Director Dashboard.
 *
 * Rebuilt per the EMIS Executive Director Dashboard spec. Minimal, action-
 * oriented, driven entirely by live EMIS records.
 *
 *   Overview          — five clickable statistics.
 *   1. Department Leads
 *   2. Department Lead Reports
 *   3. Pending Review Reports   (review → status flips to Reviewed → email)
 *   4. Reviewed Reports
 *   5. Task Assignment
 *   6. Overdue Tasks Assigned to Leads (No Report)
 *
 * No fictional data. A failed query shows an error, never a misleading zero.
 */
import { useState, useCallback, useEffect, useMemo } from "react";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../ims-context";
import { PageHeader, SecondaryButton } from "./ui-primitives";
import type { Section, DeptRow, StaffRow, TaskRow, ExecReport } from "./exec-lead/execShared";
import { errorMsg, todayISO } from "./exec-lead/execShared";
import { Overview } from "./exec-lead/Overview";
import { DepartmentLeads, loadDepartmentFinance } from "./exec-lead/DepartmentLeads";
import { LeadReportsList, PendingReviews, ReviewedReports } from "./exec-lead/LeadReports";
import { ReportDetail } from "./exec-lead/ReportDetail";
import { TaskAssignment } from "./exec-lead/TaskAssignment";
import { OverdueTasks } from "./exec-lead/OverdueTasks";
import { ExecutiveFinanceRequisitions } from "./exec-lead/ExecutiveFinanceRequisitions";
import { ExecutiveDecisions } from "./exec-lead/ExecutiveDecisions";
import { OrganisationalPerformanceOverview } from "./exec-lead/OrganisationalPerformanceOverview";

export interface ExecutiveDepartmentDashboardProps {
  activeSection?: Section;
  onSectionChange?: (section: Section) => void;
  reportId?: string | null;
  onOpenReport?: (reportId: string) => void;
  onBackFromReport?: () => void;
}

export function ExecutiveDepartmentDashboard({
  activeSection,
  onSectionChange,
  reportId,
  onOpenReport,
  onBackFromReport,
}: ExecutiveDepartmentDashboardProps = {}) {
  const [internalSection, setInternalSection] = useState<Section>("overview");
  const section = activeSection ?? internalSection;
  const setSection = useCallback(
    (s: Section) => {
      setInternalSection(s);
      onSectionChange?.(s);
    },
    [onSectionChange],
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<ExecReport[]>([]);
  const [departments, setDepartments] = useState<DeptRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [financePendingCount, setFinancePendingCount] = useState(0);
  const [deptFinance, setDeptFinance] = useState<Record<string, any>>({});

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [repRes, deptRes, stfRes, taskRes, finRes] = await Promise.all([
        (supabase as any)
          .from("emis_executive_reports")
          .select(
            "*, author:author_staff_id (staff_id, full_name, position, department_code, department_name, email), recipient:recipient_staff_id (staff_id, full_name, position)",
          )
          .order("created_at", { ascending: false }),
        (supabase as any)
          .from("emis_departments")
          .select("code, name, lead_staff_id, status")
          .eq("status", "active")
          .order("name"),
        (supabase as any)
          .from("emis_staff")
          .select("staff_id, full_name, position, department_code, department_name, email, status")
          .eq("status", "active")
          .order("full_name"),
        (supabase as any)
          .from("emis_staff_tasks")
          .select("*")
          .order("due_date", { ascending: true }),
        // Financial requisitions forwarded to the ED for a decision (RLS scopes
        // this to rows where forwarded_to_ed_at IS NOT NULL for ED-dept staff).
        (supabase as any)
          .from("emis_cross_dept_requests")
          .select("id, status", { count: "exact", head: true })
          .not("forwarded_to_ed_at", "is", null)
          .eq("status", "Forwarded to Executive Director"),
      ]);
      if (repRes.error) throw repRes.error;
      if (deptRes.error) throw deptRes.error;
      if (stfRes.error) throw stfRes.error;
      if (taskRes.error) throw taskRes.error;
      setFinancePendingCount(finRes.count ?? 0);

      // Fallback reporter lookup: if the author join returns nothing, resolve the
      // name from the staff directory already loaded above.
      const staffById = new Map<string, StaffRow>(
        ((stfRes.data ?? []) as StaffRow[]).map((s) => [s.staff_id, s]),
      );
      const mapped: ExecReport[] = (repRes.data ?? []).map((r: any) => ({
        id: r.id,
        reference: r.reference,
        author_staff_id: r.author_staff_id,
        recipient_staff_id: r.recipient_staff_id,
        department_code: r.department_code,
        period_label: r.period_label,
        title: r.title,
        executive_summary: r.executive_summary,
        key_achievements: r.key_achievements || "",
        challenges: r.challenges || "",
        resource_needs: r.resource_needs || "",
        status: r.status,
        feedback: r.feedback || "",
        reviewed_by: r.reviewed_by,
        reviewed_at: r.reviewed_at,
        source_report_ids: r.source_report_ids || [],
        created_at: r.created_at,
        updated_at: r.updated_at,
        author_name: r.author?.full_name ?? staffById.get(r.author_staff_id)?.full_name,
        author_position: r.author?.position,
        author_dept_name: r.author?.department_name,
        author_email: r.author?.email,
        recipient_name: r.recipient?.full_name,
        attachments: r.attachments || [],
        signature_image: r.signature_image ?? null,
        signature_name: r.signature_name ?? null,
        signature_title: r.signature_title ?? null,
        signature_provider: r.signature_provider ?? null,
        signature_reference: r.signature_reference ?? null,
        signed_at: r.signed_at ?? null,
      }));
      setReports(mapped);
      setDepartments(deptRes.data ?? []);
      setStaff(stfRes.data ?? []);
      setTasks((taskRes.data ?? []) as TaskRow[]);

      // Load the per-department financial position from actual finance
      // records. Non-fatal — degrades to "—" if finance tables are unreadable.
      try {
        const codes = (deptRes.data ?? []).map((d: any) => d.code).filter(Boolean);
        const fin = await loadDepartmentFinance(codes);
        setDeptFinance(fin);
      } catch {
        setDeptFinance({});
      }
    } catch (err) {
      setError(errorMsg(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);
  useTaskSync(loadData);

  const refresh = () => {
    setRefreshing(true);
    void loadData();
  };

  const pendingReports = useMemo(() => reports.filter((r) => r.status === "submitted"), [reports]);
  const reviewedReports = useMemo(() => reports.filter((r) => r.status === "reviewed"), [reports]);
  // Pull EVERY invited (active) staff member whose position is a Lead role —
  // e.g. HR Lead, VLC Lead, Finance Lead, MEAL Lead — not just the one
  // configured as a department's lead_staff_id. The Executive Director can
  // assign tasks to and review reports from any Lead across the organisation.
  // Each Lead is pooled with three attributes: Name, Email, and position.
  const eligible = useTaskRecipients();
  const leadStaff = staff.filter(
    (s) => eligible(s) && (s.position || "").toLowerCase().includes("lead"),
  );
  const openTasks = useMemo(
    () => tasks.filter((t) => t.progression === "todo" || t.progression === "in_progress"),
    [tasks],
  );
  const overdueTasks = useMemo(() => {
    const t = todayISO();
    return tasks.filter(
      (t2) =>
        (t2.progression === "todo" || t2.progression === "in_progress") &&
        t2.due_date &&
        t2.due_date < t &&
        !t2.completed_at,
    );
  }, [tasks]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
        <span className="ml-3 text-sm text-muted-foreground">Loading Executive Dashboard…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <PageHeader title="Executive Director" description="Organizational oversight" />
          <SecondaryButton
            aria-label="Refresh"
            className="shrink-0"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Retry
          </SecondaryButton>
        </div>
        <div className="p-6 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200">
          <p className="font-semibold">Data could not be loaded</p>
          <p className="text-sm mt-1">{error}</p>
          <p className="text-xs mt-2 text-rose-600 dark:text-rose-300">
            Statistics are not shown because the query failed — no misleading zeros are displayed.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <PageHeader
          title="Executive Director"
          description="Edunite2Serve organizational oversight"
        />
        <SecondaryButton onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />{" "}
          <span className="hidden sm:inline">Refresh</span>
        </SecondaryButton>
      </div>

      {section === "overview" && (
        <Overview
          deptCount={departments.length}
          pendingCount={pendingReports.length}
          reviewedCount={reviewedReports.length}
          openTaskCount={openTasks.length}
          overdueCount={overdueTasks.length}
          financePendingCount={financePendingCount}
          onNavigate={setSection}
        />
      )}
      {section === "leads" && (
        <DepartmentLeads
          departments={departments}
          staff={staff}
          reports={reports}
          tasks={tasks}
          finance={deptFinance}
          onOpenReport={onOpenReport}
        />
      )}
      {section === "lead-reports" && (
        <LeadReportsList reports={reports} onOpenReport={onOpenReport} />
      )}
      {section === "pending-reviews" && (
        <PendingReviews reports={pendingReports} onOpenReport={onOpenReport} />
      )}
      {section === "reviewed-reports" && (
        <ReviewedReports reports={reviewedReports} onOpenReport={onOpenReport} />
      )}
      {section === "tasks" && (
        <TaskAssignment tasks={tasks} leadStaff={leadStaff} onAssigned={refresh} />
      )}
      {section === "overdue-tasks" && <OverdueTasks tasks={overdueTasks} staff={staff} />}
      {section === "approvals" && <ExecutiveApprovalInbox />}
      {section === "finance-requisitions" && <ExecutiveFinanceRequisitions />}
      {section === "performance" && <OrganisationalPerformanceOverview onNavigate={setSection} />}
      {section === "decisions" && <ExecutiveDecisions leadStaff={staff.filter(eligible)} />}
      {section === "report-detail" && (
        <ReportDetail
          reportId={reportId}
          reports={reports}
          leadStaff={leadStaff}
          onBack={onBackFromReport}
          onReviewed={refresh}
        />
      )}
    </div>
  );
}
