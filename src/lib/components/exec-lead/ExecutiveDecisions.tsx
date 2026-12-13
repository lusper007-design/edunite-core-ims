/**
 * ExecutiveDecisions — Executive Decision Management application.
 *
 * Full lifecycle workflow:
 *   Draft → Issued → Acknowledged → In Progress → Submitted for Verification
 *        → Verified → Closed   (with Return for further action at any stage).
 *
 * Persisted in emis_executive_decisions. Reuses existing staff/tasks data
 * passed from the dashboard. No fictional records.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Plus,
  RefreshCw,
  Send,
  RotateCcw,
  CheckCircle2,
  Play,
  FileCheck,
  ShieldCheck,
  X,
  MessageSquarePlus,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  createExecutiveDecision,
  transitionExecutiveDecision,
  addDecisionProgressUpdate,
  assignDecisionFollowUp,
} from "../../executive-decisions.functions";
import type { StaffRow } from "./execShared";
import { fmtDate, todayISO, errorMsg } from "./execShared";
import { PrimaryButton, SecondaryButton } from "../ui-primitives";

export interface ExecutiveDecision {
  id: string;
  reference: string;
  title: string;
  description: string;
  department_code: string | null;
  assigned_to_staff_id: string;
  issued_by_staff_id: string;
  date_issued: string;
  implementation_deadline: string | null;
  priority: string;
  status: string;
  supporting_documents: any[];
  progress_updates: any[];
  verification_note: string;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  assignee_name?: string;
  issuer_name?: string;
}

const STATUS_ORDER: Record<string, number> = {
  draft: 0,
  issued: 1,
  acknowledged: 2,
  in_progress: 3,
  submitted_for_verification: 4,
  verified: 5,
  closed: 6,
  returned: 7,
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  issued: "Issued",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  submitted_for_verification: "Submitted for Verification",
  verified: "Verified",
  closed: "Closed",
  returned: "Returned",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  issued: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  acknowledged: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
  in_progress: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  submitted_for_verification:
    "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
  verified: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  closed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  returned: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
};

const FLOW_STEPS = [
  "draft",
  "issued",
  "acknowledged",
  "in_progress",
  "submitted_for_verification",
  "verified",
  "closed",
];

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_COLORS[status] ?? "bg-muted text-muted-foreground"}`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function ExecutiveDecisions({ leadStaff }: { leadStaff: StaffRow[] }) {
  const createFn = useServerFn(createExecutiveDecision);
  const transitionFn = useServerFn(transitionExecutiveDecision);
  const progressFn = useServerFn(addDecisionProgressUpdate);
  const followUpFn = useServerFn(assignDecisionFollowUp);

  const [decisions, setDecisions] = useState<ExecutiveDecision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<ExecutiveDecision | null>(null);
  const [busy, setBusy] = useState(false);

  // Create form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState("");
  const [deadline, setDeadline] = useState("");
  const [priority, setPriority] = useState("medium");

  // Progress update
  const [progressNote, setProgressNote] = useState("");

  // Follow-up
  const [fuTitle, setFuTitle] = useState("");
  const [fuDesc, setFuDesc] = useState("");
  const [fuAssignee, setFuAssignee] = useState("");
  const [fuDue, setFuDue] = useState("");

  const load = useCallback(async () => {
    try {
      setError(null);
      const { data, error: e } = await (supabase as any)
        .from("emis_executive_decisions")
        .select("*, assignee:assigned_to_staff_id(full_name), issuer:issued_by_staff_id(full_name)")
        .order("created_at", { ascending: false });
      if (e) throw e;
      setDecisions(
        (data ?? []).map((r: any) => ({
          ...r,
          assignee_name: r.assignee?.full_name,
          issuer_name: r.issuer?.full_name,
        })),
      );
    } catch (err) {
      setError(errorMsg(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitCreate = async () => {
    if (!title.trim() || !assignee) {
      toast.error("Title and assigned employee are required.");
      return;
    }
    setBusy(true);
    try {
      const res = (await createFn({
        data: {
          title: title.trim(),
          description: description.trim(),
          assignedToStaffId: assignee,
          implementationDeadline: deadline || undefined,
          priority,
        },
      })) as any;
      if (res.ok) {
        toast.success(`Decision ${res.reference} created as Draft.`);
        setTitle("");
        setDescription("");
        setAssignee("");
        setDeadline("");
        setPriority("medium");
        setShowCreate(false);
        await load();
      } else toast.error(res.error || "Could not create decision.");
    } catch (e: any) {
      toast.error(e?.message || "Could not create decision.");
    } finally {
      setBusy(false);
    }
  };

  const doTransition = async (action: string, note = "") => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = (await transitionFn({
        data: { decisionId: selected.id, action, note },
      })) as any;
      if (res.ok) {
        toast.success(`Decision ${STATUS_LABELS[res.status] ?? res.status}.`);
        await load();
        const updated = (await (supabase as any)
          .from("emis_executive_decisions")
          .select(
            "*, assignee:assigned_to_staff_id(full_name), issuer:issued_by_staff_id(full_name)",
          )
          .eq("id", selected.id)
          .maybeSingle()) as any;
        if (updated.data)
          setSelected({
            ...updated.data,
            assignee_name: updated.data.assignee?.full_name,
            issuer_name: updated.data.issuer?.full_name,
          });
      } else toast.error(res.error || "Action failed.");
    } catch (e: any) {
      toast.error(e?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitProgress = async () => {
    if (!selected || !progressNote.trim()) return;
    setBusy(true);
    try {
      const res = (await progressFn({
        data: { decisionId: selected.id, note: progressNote.trim() },
      })) as any;
      if (res.ok) {
        toast.success("Progress update recorded.");
        setProgressNote("");
        await load();
      } else toast.error(res.error || "Could not add update.");
    } catch (e: any) {
      toast.error(e?.message || "Could not add update.");
    } finally {
      setBusy(false);
    }
  };

  const submitFollowUp = async () => {
    if (!selected || !fuTitle.trim() || !fuAssignee || !fuDue) {
      toast.error("Title, assignee and due date are required.");
      return;
    }
    setBusy(true);
    try {
      const res = (await followUpFn({
        data: {
          decisionId: selected.id,
          title: fuTitle.trim(),
          description: fuDesc.trim(),
          assignedToStaffId: fuAssignee,
          dueDate: fuDue,
          priority: "medium",
        },
      })) as any;
      if (res.ok) {
        toast.success("Follow-up action assigned.");
        setFuTitle("");
        setFuDesc("");
        setFuAssignee("");
        setFuDue("");
      } else toast.error(res.error || "Could not assign follow-up.");
    } catch (e: any) {
      toast.error(e?.message || "Could not assign follow-up.");
    } finally {
      setBusy(false);
    }
  };

  const sorted = useMemo(
    () =>
      [...decisions].sort(
        (a, b) =>
          (STATUS_ORDER[b.status] ?? 99) - (STATUS_ORDER[a.status] ?? 99) ||
          b.created_at.localeCompare(a.created_at),
      ),
    [decisions],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <RefreshCw className="w-5 h-5 text-muted-foreground animate-spin" />
        <span className="ml-3 text-sm text-muted-foreground">Loading decisions…</span>
      </div>
    );
  }

  if (selected) {
    const stepIdx = FLOW_STEPS.indexOf(selected.status);
    return (
      <div className="space-y-5">
        <button
          onClick={() => setSelected(null)}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <X className="w-4 h-4" /> Back to decisions
        </button>

        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-primary text-sm">{selected.reference}</span>
            <StatusBadge status={selected.status} />
          </div>
          <div className="flex flex-wrap gap-2">
            {selected.status === "draft" && (
              <PrimaryButton onClick={() => doTransition("issue")} disabled={busy}>
                <Send className="w-4 h-4" /> Issue
              </PrimaryButton>
            )}
            {selected.status === "issued" && (
              <SecondaryButton onClick={() => doTransition("acknowledge")} disabled={busy}>
                <CheckCircle2 className="w-4 h-4" /> Acknowledge
              </SecondaryButton>
            )}
            {selected.status === "acknowledged" && (
              <SecondaryButton onClick={() => doTransition("start")} disabled={busy}>
                <Play className="w-4 h-4" /> Start Work
              </SecondaryButton>
            )}
            {selected.status === "in_progress" && (
              <SecondaryButton
                onClick={() => doTransition("submit_for_verification")}
                disabled={busy}
              >
                <FileCheck className="w-4 h-4" /> Submit for Verification
              </SecondaryButton>
            )}
            {selected.status === "submitted_for_verification" && (
              <>
                <PrimaryButton
                  onClick={() => doTransition("verify", "Verified by executive.")}
                  disabled={busy}
                >
                  <ShieldCheck className="w-4 h-4" /> Verify
                </PrimaryButton>
                <SecondaryButton
                  onClick={() => {
                    const note = prompt("Reason for returning this decision?") || "";
                    doTransition("return", note);
                  }}
                  disabled={busy}
                >
                  <RotateCcw className="w-4 h-4" /> Return
                </SecondaryButton>
              </>
            )}
            {selected.status === "verified" && (
              <PrimaryButton onClick={() => doTransition("close")} disabled={busy}>
                <CheckCircle2 className="w-4 h-4" /> Close
              </PrimaryButton>
            )}
            {!["closed", "returned", "draft"].includes(selected.status) && (
              <SecondaryButton
                onClick={() => {
                  const note = prompt("Reason for returning this decision?") || "";
                  doTransition("return", note);
                }}
                disabled={busy}
              >
                <RotateCcw className="w-4 h-4" /> Return for Action
              </SecondaryButton>
            )}
          </div>
        </div>

        {/* Workflow steps */}
        <div className="flex items-center gap-1 overflow-x-auto pb-2">
          {FLOW_STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-1 shrink-0">
              <div
                className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                  i <= stepIdx
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {STATUS_LABELS[s]}
              </div>
              {i < FLOW_STEPS.length - 1 && <div className="w-4 h-px bg-border" />}
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="border border-border rounded-2xl bg-card p-5 space-y-3">
              <h2 className="text-lg font-bold text-foreground">{selected.title}</h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Assigned to
                  </p>
                  <p className="text-foreground font-medium">{selected.assignee_name ?? "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Priority
                  </p>
                  <p className="text-foreground font-medium capitalize">{selected.priority}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Date Issued
                  </p>
                  <p className="text-foreground">{fmtDate(selected.date_issued)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Deadline
                  </p>
                  <p
                    className={`font-medium ${selected.implementation_deadline && selected.implementation_deadline < todayISO() && selected.status !== "closed" ? "text-rose-600" : "text-foreground"}`}
                  >
                    {fmtDate(selected.implementation_deadline)}
                  </p>
                </div>
              </div>
              {selected.description && (
                <div>
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground mb-1">
                    Description
                  </p>
                  <p className="text-sm text-foreground whitespace-pre-wrap">
                    {selected.description}
                  </p>
                </div>
              )}
              {selected.verification_note && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400 mb-1">
                    Verification Note
                  </p>
                  <p className="text-sm text-foreground">{selected.verification_note}</p>
                </div>
              )}
            </div>

            {/* Progress updates timeline */}
            <div className="border border-border rounded-2xl bg-card p-5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Progress Updates ({selected.progress_updates.length})
              </h3>
              {selected.progress_updates.length === 0 ? (
                <p className="text-xs text-muted-foreground">No progress updates recorded yet.</p>
              ) : (
                <ol className="space-y-2">
                  {selected.progress_updates.map((u: any, i: number) => (
                    <li key={i} className="text-xs border-l-2 border-primary/40 pl-3 py-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold capitalize text-foreground">
                          {u.type ?? "progress"}
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(u.at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-foreground mt-0.5 whitespace-pre-wrap">{u.note}</p>
                    </li>
                  ))}
                </ol>
              )}
              <div className="flex gap-2 pt-2 border-t border-border">
                <input
                  value={progressNote}
                  onChange={(e) => setProgressNote(e.target.value)}
                  placeholder="Add a progress update…"
                  className="flex-1 border border-input rounded-lg px-3 py-2 text-sm bg-background"
                />
                <PrimaryButton onClick={submitProgress} disabled={busy || !progressNote.trim()}>
                  <MessageSquarePlus className="w-4 h-4" /> Add
                </PrimaryButton>
              </div>
            </div>
          </div>

          {/* Follow-up assignment */}
          <div className="space-y-4">
            <div className="border border-border rounded-2xl bg-card p-5 space-y-3 sticky top-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Assign Follow-Up Action
              </h3>
              <p className="text-xs text-muted-foreground">
                Create a tracked task linked to this decision. It appears in the assignee's
                workspace.
              </p>
              <div className="space-y-2">
                <input
                  value={fuTitle}
                  onChange={(e) => setFuTitle(e.target.value)}
                  placeholder="Follow-up title"
                  className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background"
                />
                <textarea
                  value={fuDesc}
                  onChange={(e) => setFuDesc(e.target.value)}
                  placeholder="Description"
                  rows={2}
                  className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background"
                />
                <select
                  value={fuAssignee}
                  onChange={(e) => setFuAssignee(e.target.value)}
                  className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background"
                >
                  <option value="">Assign to…</option>
                  {leadStaff.map((s) => (
                    <option key={s.staff_id} value={s.staff_id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={fuDue}
                  onChange={(e) => setFuDue(e.target.value)}
                  className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background"
                />
                <PrimaryButton onClick={submitFollowUp} disabled={busy} className="w-full">
                  <Plus className="w-4 h-4" /> Assign Follow-Up
                </PrimaryButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-bold">Executive Decisions</h2>
        <div className="flex items-stretch gap-2 [&>button]:min-h-11 [&>button]:whitespace-nowrap">
          <SecondaryButton
            aria-label="Refresh decisions"
            title="Refresh"
            onClick={load}
            className="!w-11 shrink-0 !px-0"
          >
            <RefreshCw className="size-4" />
          </SecondaryButton>
          <PrimaryButton
            aria-expanded={showCreate}
            className="flex-1"
            onClick={() => setShowCreate((v) => !v)}
          >
            {!showCreate && <Plus className="size-4" />}
            {showCreate ? "Cancel" : "New decision"}
          </PrimaryButton>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive">
          {error}
        </div>
      )}

      {showCreate && (
        <div className="border border-border rounded-2xl bg-card p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Create Decision (Draft)
          </h3>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Decision title"
            className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            rows={3}
            className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 [&>*]:min-w-0 [&>*]:w-full">
            <select
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="border border-input rounded-lg px-3 py-2 text-sm bg-background"
            >
              <option value="">Assigned employee…</option>
              {leadStaff.map((s) => (
                <option key={s.staff_id} value={s.staff_id}>
                  {s.full_name}
                </option>
              ))}
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="border border-input rounded-lg px-3 py-2 text-sm bg-background"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="border border-input rounded-lg px-3 py-2 text-sm bg-background"
            />
          </div>
          <div className="flex flex-wrap gap-2 justify-end">
            <SecondaryButton onClick={() => setShowCreate(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={submitCreate} disabled={busy}>
              {busy ? "Creating…" : "Create Draft"}
            </PrimaryButton>
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-border rounded-2xl bg-card space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-foreground">No executive decisions yet</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Create a decision to issue a formal directive to a department and track it through
            verification to closure.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((d) => {
            const overdue =
              d.implementation_deadline &&
              d.implementation_deadline < todayISO() &&
              !["closed", "verified"].includes(d.status);
            return (
              <button
                key={d.id}
                onClick={() => setSelected(d)}
                className="w-full text-left p-4 rounded-xl border border-border bg-card shadow-sm hover:shadow-md transition-all"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-primary text-xs">{d.reference}</span>
                    <span className="font-semibold text-sm text-foreground [overflow-wrap:anywhere]">
                      {d.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {overdue && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                        Overdue
                      </span>
                    )}
                    <StatusBadge status={d.status} />
                  </div>
                </div>
                <div className="text-xs text-muted-foreground mt-1.5">
                  Assigned to <strong className="text-foreground">{d.assignee_name ?? "—"}</strong>
                  {d.implementation_deadline ? ` · Due ${fmtDate(d.implementation_deadline)}` : ""}
                  {d.progress_updates.length > 0 ? ` · ${d.progress_updates.length} updates` : ""}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
