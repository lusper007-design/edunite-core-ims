/**
 * Finance Lead (CFO) Dashboard — shared types, data loading, and UI helpers.
 *
 * Reuses the existing EMIS architecture:
 *  - emis_cross_dept_requests (requisitions routed to the FINANCE department)
 *  - emis_staff_tasks (CFO → Finance Manager task assignment + Kanban)
 *  - emis_staff (Finance department members)
 *
 * A failed query surfaces as an error, never a misleading zero.
 */
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, SecondaryButton } from "../ui-primitives";
import { RefreshCw, Landmark } from "lucide-react";

/**
 * The actual Finance department code in EMIS (emis_departments.code = 'FD',
 * "Finance Department"). The earlier code hard-coded "FINANCE", which is not a
 * real department, so no requisition ever reached the CFO inbox and the ED
 * notifications were dispatched to a non-existent department.
 */
export const FINANCE_DEPT = "FD";

/** The Executive Director's department code (emis_departments.code = 'ED'). */
export const EXEC_DEPT = "ED";

/** A financial requisition routed to the CFO (a cross-dept request to FINANCE). */
export interface FinanceRequisition {
  id: string;
  reference: string;
  originating_department_code: string;
  originating_department_name: string;
  receiving_department_code: string;
  responsible_officer: string | null;
  priority: string;
  title: string;
  description: string | null;
  status: string;
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
  created_by_staff_id: string | null;
  created_by_name: string | null;
  supporting_docs: any[] | null;
  comments: any[] | null;
  // Finance-specific metadata stored alongside the cross-dept request
  amount: number | null;
  currency: string | null;
  cfo_comments: string | null;
  forwarded_to_ed_at: string | null;
  ed_decision: string | null;
  ed_decision_at: string | null;
  ed_decided_by_staff_id: string | null;
  ed_feedback: string | null;
  invoice_requested_at: string | null;
  invoice_requested_by_staff_id: string | null;
  invoice_request_instructions: string | null;
  invoice_reference: string | null;
  invoice_storage_path: string | null;
  invoice_submitted_at: string | null;
  invoice_feedback: string | null;
  invoice_feedback_at: string | null;
  // In-document Executive signature, present once the requisition is approved
  signature_image: string | null;
  signature_name: string | null;
  signature_title: string | null;
  signature_provider: string | null;
  signature_reference: string | null;
  signed_at: string | null;
}

export interface FinanceStaff {
  staff_id: string;
  full_name: string;
  position: string;
  department_name: string | null;
  department_code: string | null;
  status: string;
}

export interface FinanceTask {
  task_id: string;
  title: string;
  description: string | null;
  progression: string;
  priority: string;
  due_date: string | null;
  start_date: string | null;
  department_code: string | null;
  staff_id: string | null;
  assigned_to_staff_id: string | null;
  assigned_to_name: string | null;
  created_at: string;
  updated_at: string | null;
  completed_at: string | null;
  comments: any[] | null;
  review_feedback: string | null;
}

export interface FinanceWorkspaceData {
  requisitions: FinanceRequisition[];
  staff: FinanceStaff[];
  financeManagers: FinanceStaff[];
  tasks: FinanceTask[];
}

export const inputCls =
  "w-full text-sm p-2.5 rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:border-transparent focus:outline-none";

export const labelCls =
  "block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1";

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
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

export function errorMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: string }).message);
  return "An error occurred while loading data.";
}

/** Resolve the acting staff_id (text key) from the auth binding. */
export async function resolveStaffId(): Promise<string | null> {
  const { data: authData } = await supabase.auth.getUser();
  const uid = authData.user?.id;
  if (!uid) return null;
  const { data: binding } = await supabase
    .from("emis_staff_auth_bindings")
    .select("staff_id")
    .eq("auth_user_id", uid)
    .eq("is_active", true)
    .maybeSingle();
  return (binding?.staff_id as string) ?? null;
}

/** Resolve the current staff member's own emis_staff row. */
export async function resolveSelfStaff(): Promise<FinanceStaff | null> {
  const sid = await resolveStaffId();
  if (!sid) return null;
  const { data } = await supabase
    .from("emis_staff")
    .select("staff_id, full_name, position, department_name, department_code, status")
    .eq("staff_id", sid)
    .maybeSingle();
  return (data as FinanceStaff) ?? null;
}

function deptNameMap(rows: { code: string; name: string }[]): Map<string, string> {
  return new Map(rows.map((d) => [d.code, d.name]));
}

/** Map a raw emis_cross_dept_requests row into the FinanceRequisition shape. */
export function mapRequisitionRow(
  r: any,
  deptNames: Map<string, string>,
  staffById: Map<string, FinanceStaff>,
): FinanceRequisition {
  return {
    id: r.id,
    reference: r.reference,
    originating_department_code: r.originating_department_code,
    originating_department_name:
      deptNames.get(r.originating_department_code) ?? r.originating_department_code,
    receiving_department_code: r.receiving_department_code,
    responsible_officer: r.responsible_officer ?? null,
    priority: r.priority,
    title: r.title,
    description: r.description ?? null,
    status: r.status,
    due_date: r.due_date ?? null,
    created_at: r.created_at,
    completed_at: r.completed_at ?? null,
    created_by_staff_id: r.created_by_staff_id ?? null,
    created_by_name: r.created_by_staff_id
      ? (staffById.get(r.created_by_staff_id)?.full_name ?? null)
      : null,
    supporting_docs: r.supporting_docs ?? null,
    comments: r.comments ?? null,
    amount: r.amount != null ? Number(r.amount) : null,
    currency: r.currency ?? null,
    cfo_comments: r.cfo_comments ?? null,
    forwarded_to_ed_at: r.forwarded_to_ed_at ?? null,
    ed_decision: r.ed_decision ?? null,
    ed_decision_at: r.ed_decision_at ?? null,
    ed_decided_by_staff_id: r.ed_decided_by_staff_id ?? null,
    ed_feedback: r.ed_feedback ?? null,
    invoice_requested_at: r.invoice_requested_at ?? null,
    invoice_requested_by_staff_id: r.invoice_requested_by_staff_id ?? null,
    invoice_request_instructions: r.invoice_request_instructions ?? null,
    invoice_reference: r.invoice_reference ?? null,
    invoice_storage_path: r.invoice_storage_path ?? null,
    invoice_submitted_at: r.invoice_submitted_at ?? null,
    invoice_feedback: r.invoice_feedback ?? null,
    invoice_feedback_at: r.invoice_feedback_at ?? null,
    signature_image: r.signature_image ?? null,
    signature_name: r.signature_name ?? null,
    signature_title: r.signature_title ?? null,
    signature_provider: r.signature_provider ?? null,
    signature_reference: r.signature_reference ?? null,
    signed_at: r.signed_at ?? null,
  };
}

/**
 * Load the CFO dashboard data in parallel. Each query is guarded so a single
 * failure surfaces as an error rather than a misleading zero.
 */
export async function loadFinanceWorkspace(): Promise<FinanceWorkspaceData> {
  const [self, deptsRes, reqRes, staffRes, tasksRes] = await Promise.all([
    resolveSelfStaff(),
    supabase.from("emis_departments").select("code, name").order("name"),
    (supabase as any)
      .from("emis_cross_dept_requests")
      .select("*")
      .eq("receiving_department_code", FINANCE_DEPT)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("emis_staff")
      .select("staff_id, full_name, position, department_name, department_code, status")
      .order("full_name"),
    (supabase as any)
      .from("emis_staff_tasks")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (deptsRes.error) throw deptsRes.error;
  if (reqRes.error) throw reqRes.error;
  if (staffRes.error) throw staffRes.error;
  if (tasksRes.error) throw tasksRes.error;

  const deptNames = deptNameMap((deptsRes.data ?? []) as { code: string; name: string }[]);
  const staffRows = (staffRes.data ?? []) as FinanceStaff[];
  const staffById = new Map(staffRows.map((s) => [s.staff_id, s]));

  const requisitions: FinanceRequisition[] = ((reqRes.data ?? []) as any[]).map((r) =>
    mapRequisitionRow(r, deptNames, staffById),
  );

  // Finance Managers = finance-department staff the CFO can assign work to.
  // The CFO themselves is excluded from the assignable list.
  const financeManagers = staffRows.filter(
    (s) =>
      (s.department_code === FINANCE_DEPT ||
        (s.department_name ?? "").toUpperCase().includes("FINANCE")) &&
      s.status === "active" &&
      s.staff_id !== self?.staff_id,
  );

  const tasks: FinanceTask[] = ((tasksRes.data ?? []) as any[])
    .filter(
      (t) =>
        financeManagers.some((m) => m.staff_id === (t.assigned_to_staff_id ?? t.staff_id)) ||
        (t.department_code ?? "").toUpperCase() === FINANCE_DEPT ||
        (t.department_code ?? "").toUpperCase().includes("FINANCE"),
    )
    .map((t) => ({
      task_id: t.task_id,
      title: t.title,
      description: t.description ?? null,
      progression: t.progression,
      priority: t.priority,
      due_date: t.due_date ?? null,
      start_date: t.start_date ?? null,
      department_code: t.department_code ?? null,
      staff_id: t.staff_id ?? null,
      assigned_to_staff_id: t.assigned_to_staff_id ?? null,
      assigned_to_name: t.assigned_to_staff_id
        ? (staffById.get(t.assigned_to_staff_id)?.full_name ?? null)
        : null,
      created_at: t.created_at,
      updated_at: t.updated_at ?? null,
      completed_at: t.completed_at ?? null,
      comments: t.comments ?? null,
      review_feedback: t.review_feedback ?? null,
    }));

  return { requisitions, staff: staffRows, financeManagers, tasks };
}

/** Finance dashboard header + refresh button. */
export function FinanceHeader({
  title,
  description,
  onRefresh,
  refreshing,
}: {
  title: string;
  description?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <PageHeader title={title} {...(description ? { description } : {})} icon={Landmark} />
      {onRefresh && (
        <SecondaryButton onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </SecondaryButton>
      )}
    </div>
  );
}

export function FinanceErrorBanner({ error }: { error: string }) {
  return (
    <div className="p-6 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200">
      <p className="font-semibold text-sm">Data could not be loaded</p>
      <p className="text-sm mt-1">{error}</p>
      <p className="text-xs mt-2 text-rose-600 dark:text-rose-300">
        Counts are not shown because the query failed — no misleading zeros are displayed.
      </p>
    </div>
  );
}
