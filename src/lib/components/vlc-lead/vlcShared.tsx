/**
 * VLC Lead Dashboard — shared types, data loading, and UI helpers.
 *
 * Reuses the existing EMIS architecture:
 *  - emis_staff (VLC department members)
 *  - emis_staff_tasks (task assignment + Kanban + comments)
 *  - emis_attendance_records (personal QR attendance → HR)
 *  - emis_leave_requests (personal leave → HR → ED)
 *  - emis_reporting_workspace / emis_reporting_save (reports → ED/HR/EA)
 *
 * A failed query surfaces as an error, never a misleading zero.
 */
import { loadInbox } from "../inbox/transport";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, SecondaryButton } from "../ui-primitives";
import { RefreshCw } from "lucide-react";
import { VLC_DEPT, type VlcStaff, type LeadTask, mapStaffRow, mapTaskRow } from "./types";

export { VLC_DEPT, mapStaffRow, mapTaskRow };
export type { VlcStaff, LeadTask };

export interface VlcAttendanceRow {
  attendance_id: string;
  staff_id: string | null;
  attendance_date: string;
  record_type: string;
  time_in: string | null;
  time_out: string | null;
  status: string;
  source_note: string;
  created_at: string;
}

export interface VlcWorkspaceData {
  staff: VlcStaff[];
  tasks: LeadTask[];
  attendance: VlcAttendanceRow[];
  leaves: any[];
  reports: any[];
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

/**
 * Load VLC dashboard data in parallel. Each query is guarded so a single
 * failure surfaces as an error rather than a misleading zero.
 */
export async function loadVlcWorkspace(): Promise<VlcWorkspaceData> {
  // Pull every invited (active) staff member whose role/department ends in
  // "VLC" — e.g. "VLC", "Nairobi VLC", "Kampala VLC" — so the VLC Lead sees
  // the whole Virtual Learning Community team, not just a single exact
  // department code. Tasks are scoped the same way.
  // VLC department codes are "VLC" and "VLCD" — match both.
  const vlcFilter = "VLC%";
  const [staffRes, tasksRes, attRes, leaveRes, reportsRes] = await Promise.all([
    supabase
      .from("emis_staff")
      .select("staff_id, full_name, position, department_name, department_code, region, status")
      .ilike("department_code", vlcFilter)
      .eq("status", "active")
      .order("full_name"),
    (supabase as any)
      .from("emis_staff_tasks")
      .select("*")
      .ilike("department_code", vlcFilter)
      .order("position", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("emis_attendance_records")
      .select("*")
      .order("attendance_date", { ascending: false })
      .limit(200),
    supabase
      .from("emis_leave_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    loadInbox(),
  ]);

  if (staffRes.error) throw staffRes.error;
  if (tasksRes.error) throw tasksRes.error;
  if (attRes.error) throw attRes.error;
  if (leaveRes.error) throw leaveRes.error;
  if (reportsRes.historyError)
    throw new Error("Earlier reports are unavailable. Refresh to retry.");
  const allReports = reportsRes.reports.filter(
    (r) => r.author === reportsRes.me && r.state !== "draft",
  );

  return {
    staff: (staffRes.data ?? []).map(mapStaffRow),
    tasks: (tasksRes.data ?? []).map(mapTaskRow),
    attendance: (attRes.data ?? []) as VlcAttendanceRow[],
    leaves: leaveRes.data ?? [],
    reports: allReports,
  };
}

/** VLC dashboard header + refresh button. */
export function VlcHeader({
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
      <PageHeader title={title} {...(description ? { description } : {})} />
      {onRefresh && (
        <SecondaryButton
          aria-label="Refresh"
          className="shrink-0"
          onClick={onRefresh}
          disabled={refreshing}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />{" "}
          <span className="hidden sm:inline">Refresh</span>
        </SecondaryButton>
      )}
    </div>
  );
}

export function VlcErrorBanner({ error }: { error: string }) {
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
