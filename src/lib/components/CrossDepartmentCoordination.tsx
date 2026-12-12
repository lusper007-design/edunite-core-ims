/**
 * CrossDepartmentCoordination — cross-department request & collaboration
 * workflow for Edunite2Serve IMS.
 *
 * Lets an authorised user from one department initiate a tracked request
 * directed at another department (e.g. HR → Procurement for equipment,
 * Grants → Finance for expenditure verification, MEAL → Operations for
 * implementation updates). Each request carries:
 *  - originating department, receiving department, responsible officer
 *  - due date, priority, status, supporting documentation, communication
 *    history, completion verification
 *
 * Stored in `emis_cross_dept_requests` (created by the companion migration).
 * RLS restricts rows to the originating or receiving department's members
 * so unrelated departmental information is never exposed.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useRealtimeData } from "../use-realtime";
import { toast } from "sonner";
import {
  ArrowRight,
  Plus,
  RefreshCw,
  Building2,
  Clock,
  AlertTriangle,
  CheckCircle2,
  X,
  Paperclip,
} from "lucide-react";

export type CrossDeptStatus =
  | "Draft"
  | "Submitted"
  | "Assigned"
  | "In Progress"
  | "Returned for Correction"
  | "Resubmitted"
  | "Approved"
  | "Completed"
  | "Verified"
  | "Cancelled";

const STATUSES: CrossDeptStatus[] = [
  "Draft",
  "Submitted",
  "Assigned",
  "In Progress",
  "Returned for Correction",
  "Resubmitted",
  "Approved",
  "Completed",
  "Verified",
  "Cancelled",
];

export interface CrossDeptRequest {
  id: string;
  reference: string;
  originating_department_code: string;
  originating_department_id: string;
  originating_department_name: string;
  receiving_department_code: string;
  receiving_department_id: string;
  receiving_department_name: string;
  responsible_officer: string;
  priority: "Low" | "Normal" | "High" | "Urgent";
  title: string;
  description: string;
  status: CrossDeptStatus;
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
  created_by_staff_id: string | null;
  supporting_docs: string[] | null;
  comments: { author: string; message: string; at: string }[] | null;
}

export function CrossDepartmentCoordination({
  myDepartmentId,
  myStaffId,
}: {
  myDepartmentId?: string;
  myStaffId?: string;
}) {
  const [requests, setRequests] = useState<CrossDeptRequest[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string; code: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // New-request form state
  const [form, setForm] = useState({
    receiving_department_id: "",
    responsible_officer: "",
    title: "",
    description: "",
    priority: "Normal" as const,
    due_date: "",
  });

  const loadDepartments = useCallback(async () => {
    const { data } = await supabase.from("emis_departments").select("code, name").order("name");
    const mapped = ((data ?? []) as { code: string; name: string }[]).map((d) => ({
      id: d.code,
      code: d.code,
      name: d.name,
    }));
    setDepartments(mapped);
    return mapped;
  }, []);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const deptRows = await loadDepartments();
      const deptNames = new Map(deptRows.map((d) => [d.code, d.name]));
      const { data, error: rErr } = await supabase
        .from("emis_cross_dept_requests")
        .select("*")
        .order("created_at", { ascending: false });
      if (rErr) throw rErr;
      const hydrated = ((data ?? []) as any[]).map((r) => ({
        ...r,
        originating_department_id: r.originating_department_code,
        receiving_department_id: r.receiving_department_code,
        originating_department_name:
          deptNames.get(r.originating_department_code) ?? r.originating_department_code,
        receiving_department_name:
          deptNames.get(r.receiving_department_code) ?? r.receiving_department_code,
      }));
      setRequests(hydrated as CrossDeptRequest[]);
    } catch (e: any) {
      setError(e?.message || "Unable to load cross-department requests");
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [loadDepartments]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useRealtimeData(["emis_cross_dept_requests"] as any, {
    onChange: refresh,
    onReconnect: refresh,
    initialSync: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.receiving_department_id || !form.title.trim() || !myDepartmentId) {
      toast.error("Please select a receiving department and provide a title.");
      return;
    }
    if (form.receiving_department_id === myDepartmentId) {
      toast.error("Receiving department must differ from your own.");
      return;
    }
    const ref = `XDR-${Date.now().toString(36).toUpperCase()}`;
    const { data: createdRequest, error: iErr } = await supabase
      .from("emis_cross_dept_requests")
      .insert({
        reference: ref,
        originating_department_code: myDepartmentId,
        receiving_department_code: form.receiving_department_id,
        responsible_officer: form.responsible_officer || null,
        priority: form.priority,
        title: form.title.trim(),
        description: form.description.trim(),
        status: "Submitted",
        due_date: form.due_date || null,
        created_by_staff_id: myStaffId || null,
        supporting_docs: [],
        comments: [],
      })
      .select("id")
      .single();
    if (iErr) {
      toast.error(iErr.message);
      return;
    }
    void import("../staff-submission-notifications.functions")
      .then(({ dispatchWorkflowNotificationFn }) =>
        dispatchWorkflowNotificationFn({
          data: {
            departmentCode: form.receiving_department_id,
            type: "cross_dept_request",
            recordId: createdRequest.id,
            recordType: "cross_dept_request",
            message: `New cross-department request ${ref}: ${form.title.trim().slice(0, 140)}`,
          },
        }),
      )
      .catch(() => {});
    toast.success(`Cross-department request ${ref} submitted.`);
    setForm({
      receiving_department_id: "",
      responsible_officer: "",
      title: "",
      description: "",
      priority: "Normal",
      due_date: "",
    });
    setShowForm(false);
    refresh();
  };

  const advanceStatus = async (id: string, status: CrossDeptStatus) => {
    const req = requests.find((r) => r.id === id);
    const nowIso = new Date().toISOString();
    const { error: uErr } = await supabase
      .from("emis_cross_dept_requests")
      .update(
        status === "Completed" || status === "Verified"
          ? { status, completed_at: nowIso }
          : { status },
      )
      .eq("id", id);
    if (uErr) {
      toast.error(uErr.message);
      return;
    }
    if (req?.created_by_staff_id) {
      void import("../staff-submission-notifications.functions")
        .then(({ dispatchWorkflowNotificationFn }) =>
          dispatchWorkflowNotificationFn({
            data: {
              recipients: [req.created_by_staff_id!],
              type: "cross_dept_update",
              recordId: id,
              recordType: "cross_dept_request",
              message: `Cross-department request ${req.reference} status updated to ${status}.`,
            },
          }),
        )
        .catch(() => {});
    }
    toast.success(`Request advanced to ${status}.`);
    refresh();
  };

  const visible = requests.filter(
    (r) =>
      !myDepartmentId ||
      r.originating_department_id === myDepartmentId ||
      r.receiving_department_id === myDepartmentId,
  );

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <ArrowRight className="w-4 h-4 text-primary" />
            Cross-Department Coordination
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Initiate and track requests between departments. Each request has a clear owner,
            receiving department, due date, and status history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={refresh}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> New Request
          </button>
        </div>
      </div>

      {error && (
        <div className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-card border border-border rounded-xl p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-semibold text-foreground">Receiving Department *</span>
              <select
                value={form.receiving_department_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, receiving_department_id: e.target.value }))
                }
                required
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">Select department…</option>
                {departments
                  .filter((d) => d.id !== myDepartmentId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold text-foreground">Responsible Officer</span>
              <input
                type="text"
                value={form.responsible_officer}
                onChange={(e) => setForm((f) => ({ ...f, responsible_officer: e.target.value }))}
                placeholder="Name of receiving officer"
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <label className="text-xs space-y-1 md:col-span-2">
              <span className="font-semibold text-foreground">Title *</span>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
                placeholder="Brief request title"
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <label className="text-xs space-y-1 md:col-span-2">
              <span className="font-semibold text-foreground">Description</span>
              <textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
                placeholder="What is needed and why"
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold text-foreground">Priority</span>
              <select
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as any }))}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold text-foreground">Due Date</span>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Submit Request
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="bg-card border border-border rounded-xl p-6 text-sm text-muted-foreground flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" /> Loading coordination requests…
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
          No cross-department requests yet. Use “New Request” to initiate coordination with another
          department.
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/40 text-xs uppercase font-bold text-muted-foreground">
                <tr>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Request</th>
                  <th className="py-2.5 px-3">From → To</th>
                  <th className="py-2.5 px-3">Priority</th>
                  <th className="py-2.5 px-3">Due</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((r) => {
                  const isOverdue =
                    r.due_date && !r.completed_at && new Date(r.due_date) < new Date();
                  const isOrigin = r.originating_department_id === myDepartmentId;
                  return (
                    <tr key={r.id} className="hover:bg-muted/20">
                      <td className="py-2.5 px-3 font-mono text-xs font-bold text-primary">
                        {r.reference}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-foreground">{r.title}</div>
                        {r.responsible_officer && (
                          <div className="text-xs text-muted-foreground">
                            Officer: {r.responsible_officer}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <div className="font-medium text-foreground">
                          {r.originating_department_name}
                        </div>
                        <div className="text-muted-foreground flex items-center gap-1">
                          <ArrowRight className="w-3 h-3" /> {r.receiving_department_name}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <PriorityBadge priority={r.priority} />
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {r.due_date ? (
                          <span
                            className={
                              isOverdue
                                ? "font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1"
                                : "text-foreground"
                            }
                          >
                            {isOverdue && <AlertTriangle className="w-3 h-3" />}
                            {new Date(r.due_date).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {!isOrigin && (r.status === "Submitted" || r.status === "Resubmitted") && (
                          <button
                            onClick={() => advanceStatus(r.id, "Assigned")}
                            className="text-xs font-bold px-2 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20"
                          >
                            Assign
                          </button>
                        )}
                        {!isOrigin && r.status === "Assigned" && (
                          <button
                            onClick={() => advanceStatus(r.id, "In Progress")}
                            className="text-xs font-bold px-2 py-1 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 hover:bg-blue-200"
                          >
                            Start
                          </button>
                        )}
                        {!isOrigin && r.status === "In Progress" && (
                          <button
                            onClick={() => advanceStatus(r.id, "Completed")}
                            className="text-xs font-bold px-2 py-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 hover:bg-emerald-200"
                          >
                            Complete
                          </button>
                        )}
                        {isOrigin && r.status === "Completed" && (
                          <button
                            onClick={() => advanceStatus(r.id, "Verified")}
                            className="text-xs font-bold px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            Verify
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const cls =
    priority === "Urgent"
      ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
      : priority === "High"
        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${cls}`}>{priority}</span>;
}

function StatusBadge({ status }: { status: CrossDeptStatus }) {
  const isDone = status === "Completed" || status === "Verified";
  const isCancelled = status === "Cancelled";
  const isReturned = status === "Returned for Correction";
  const cls = isDone
    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
    : isCancelled
      ? "bg-muted text-muted-foreground line-through"
      : isReturned
        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
  const Icon = isDone ? CheckCircle2 : isCancelled ? X : Clock;
  return (
    <span
      className={`text-[10px] font-bold px-2 py-0.5 rounded inline-flex items-center gap-1 ${cls}`}
    >
      <Icon className="w-3 h-3" /> {status}
    </span>
  );
}
