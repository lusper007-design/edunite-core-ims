import { HistoryView } from "@/lib/components/HistoryView";
/**
 * StaffScopeOfWorkTab — View assigned Scope of Work and submit Work Plans.
 *
 * Staff can see their assigned responsibilities (read-only), acknowledge
 * receipt, and submit work plans that route to HR + their operational Lead.
 */
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Send, CheckCircle2, AlertCircle, ClipboardList, Paperclip } from "lucide-react";
import { useIMS } from "../../ims-context";
import { PageHeader, PrimaryButton, SecondaryButton, Field } from "../ui-primitives";
import { notifyStaffSubmissionFn } from "@/lib/staff-submission-notifications.functions";
import { TaskDocumentUploader } from "./TaskDocumentUploader";
import { TaskAttachment } from "./task-jira-export";

interface SoWRecord {
  id: string;
  reference: string;
  staff_id: string;
  department_code: string | null;
  period_label: string;
  title: string;
  responsibilities: string;
  key_activities: string;
  deliverables: string;
  reporting_period: string;
  status: string;
  hr_feedback: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface WorkPlanDraft {
  period_label: string;
  title: string;
  planned_activities: string;
  expected_outcomes: string;
  start_date: string;
  end_date: string;
  attachments: TaskAttachment[];
}

/** Format an ISO/date string as DD-MM-YYYY for consistent display. */
function formatDDMMYYYY(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value.length <= 10 ? `${value}T00:00:00` : value);
  if (isNaN(d.getTime())) return value;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function StaffScopeOfWorkTab() {
  const { currentUser } = useIMS();
  // Resolve real text staff_id from auth binding, not the auth UUID
  const [staffId, setStaffId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: authData } = await supabase.auth.getUser();
      const authUid = authData.user?.id;
      if (!authUid || !active) return;
      const { data: binding } = await supabase
        .from("emis_staff_auth_bindings")
        .select("staff_id")
        .eq("auth_user_id", authUid)
        .eq("is_active", true)
        .maybeSingle();
      if (active && binding?.staff_id) setStaffId(binding.staff_id as string);
    })();
    return () => {
      active = false;
    };
  }, []);
  const [sowList, setSowList] = useState<SoWRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<WorkPlanDraft>({
    period_label: "",
    title: "",
    planned_activities: "",
    expected_outcomes: "",
    start_date: "",
    end_date: "",
    attachments: [],
  });

  const loadSoW = useCallback(async () => {
    if (!staffId) return;
    setLoading(true);
    try {
      const { data, error: err } = await supabase
        .from("emis_scope_of_work")
        .select("*")
        .eq("staff_id", staffId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (err) throw err;
      setSowList((data || []) as unknown as SoWRecord[]);
    } catch {
      setSowList([]);
    } finally {
      setLoading(false);
    }
  }, [staffId]);

  useEffect(() => {
    loadSoW();
  }, [loadSoW]);

  async function acknowledgeSoW(id: string) {
    setBusy(true);
    setError("");
    try {
      setAcknowledged((prev) => new Set(prev).add(id));
      setSuccess("Scope of Work acknowledged.");
    } catch {
      setError("We couldn't record your acknowledgment. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveWorkPlan(submit: boolean) {
    setError("");
    setSuccess("");
    // Only title + reporting period + attachment are required. Planned
    // activities and expected outcomes live inside the attached document — no
    // double-entry.
    if (!draft.title.trim() || !draft.start_date || !draft.end_date) {
      setError("Please complete the title, reporting period, and attachment.");
      return;
    }
    if (!draft.attachments || draft.attachments.length === 0) {
      setError("Please attach your work plan document.");
      return;
    }
    setBusy(true);
    try {
      const action = editingId ? "sow.resubmit" : submit ? "sow.submit" : "sow.draft";
      const periodLabel =
        draft.period_label ||
        `${formatDDMMYYYY(draft.start_date)} – ${formatDDMMYYYY(draft.end_date)}`;
      const { error: rpcErr } = await supabase.rpc("emis_reporting_save", {
        p_action: action,
        p_data: {
          ...(editingId ? { id: editingId } : {}),
          department_code: currentUser.departmentId || null,
          period_label: periodLabel,
          title: draft.title.trim(),
          responsibilities: draft.planned_activities.trim(),
          key_activities: draft.planned_activities.trim(),
          deliverables: draft.expected_outcomes || "",
          reporting_period: `${formatDDMMYYYY(draft.start_date)} to ${formatDDMMYYYY(draft.end_date)}`,
          start_date: draft.start_date,
          end_date: draft.end_date,
          attachments: (draft.attachments ?? []).map((a) => ({
            id: a.id,
            name: a.name,
            mimeType: a.mimeType,
            size: a.size,
            storagePath: a.storagePath,
            uploadedAt: a.uploadedAt,
          })),
        },
      });
      if (rpcErr) throw rpcErr;
      setSuccess(
        editingId
          ? "Work plan updated and submitted."
          : submit
            ? "Work plan submitted successfully."
            : "Work plan saved as draft.",
      );
      const savedTitle = draft.title.trim();
      setEditingId(null);
      setDraft({
        period_label: "",
        title: "",
        planned_activities: "",
        expected_outcomes: "",
        start_date: "",
        end_date: "",
        attachments: [],
      });
      setShowForm(false);
      await loadSoW();
      if (submit || editingId) {
        void notifyStaffSubmissionFn({
          data: {
            staffId: staffId ?? "",
            kind: "operational_report",
            summary: `Work plan submitted: ${savedTitle}`,
          },
        });
      }
    } catch {
      setError("We couldn't save your work plan. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitWorkPlan(e: React.FormEvent) {
    e.preventDefault();
    await saveWorkPlan(true);
  }

  const statusBadge = (s: string) => {
    const colors: Record<string, string> = {
      draft: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
      submitted: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
      returned: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
      accepted: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    };
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
          colors[s] || colors["draft"]
        }`}
      >
        {s.charAt(0).toUpperCase() + s.slice(1)}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Work Plans" description="Submit and track your work plans." />

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30 px-4 py-3 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
          <p className="text-sm text-foreground">{success}</p>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {/* Work Plans */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-primary" />
            My Work Plans & Scope of Work
          </h3>
          <PrimaryButton
            size="sm"
            onClick={() => {
              setEditingId(null);
              setDraft({
                period_label: "",
                title: "",
                planned_activities: "",
                expected_outcomes: "",
                start_date: "",
                end_date: "",
                attachments: [],
              });
              setShowForm(!showForm);
            }}
          >
            <FileText className="w-4 h-4" /> New Work Plan
          </PrimaryButton>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-4">Loading work plans...</p>
        ) : sowList.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No work plans recorded yet.
          </p>
        ) : (
          <HistoryView
            section="work-plans"
            rows={sowList}
            entry={(r) => String(r.id + "|" + r.status)}
          >
            {(visible) => (
              <div className="space-y-3">
                {visible.map((sow) => (
                  <div key={sow.id} className="rounded-lg border border-border/60 p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">{sow.title}</p>
                        <p className="text-xs text-muted-foreground font-mono">{sow.reference}</p>
                      </div>
                      {statusBadge(sow.status)}
                    </div>
                    <div className="text-sm text-foreground/80 space-y-1">
                      <p>
                        <span className="font-medium">Period:</span> {sow.period_label}
                      </p>
                      <p>
                        <span className="font-medium">Responsibilities:</span>{" "}
                        {sow.responsibilities}
                      </p>
                      {sow.deliverables && (
                        <p>
                          <span className="font-medium">Deliverables:</span> {sow.deliverables}
                        </p>
                      )}
                      {sow.reporting_period && (
                        <p>
                          <span className="font-medium">Reporting:</span> {sow.reporting_period}
                        </p>
                      )}
                    </div>
                    {sow.hr_feedback && (
                      <div className="rounded-md bg-muted/50 p-3 text-sm">
                        <p className="text-xs font-semibold text-muted-foreground mb-0.5">
                          HR Feedback
                        </p>
                        <p className="text-foreground/80">{sow.hr_feedback}</p>
                      </div>
                    )}
                    {(sow.status === "draft" || sow.status === "returned") && (
                      <div className="flex justify-end">
                        <SecondaryButton
                          size="sm"
                          onClick={() => {
                            setEditingId(sow.id);
                            setDraft({
                              period_label: sow.period_label || "",
                              title: sow.title || "",
                              planned_activities: sow.responsibilities || "",
                              expected_outcomes: sow.deliverables || "",
                              start_date: "",
                              end_date: "",
                              attachments: [],
                            });
                            setShowForm(true);
                          }}
                        >
                          {sow.status === "returned" ? "Revise & Resubmit" : "Edit & Submit Draft"}
                        </SecondaryButton>
                      </div>
                    )}
                    {sow.status === "accepted" && !acknowledged.has(sow.id) && (
                      <div className="flex justify-end">
                        <PrimaryButton
                          size="sm"
                          onClick={() => acknowledgeSoW(sow.id)}
                          disabled={busy}
                        >
                          <CheckCircle2 className="w-4 h-4" /> Acknowledge
                        </PrimaryButton>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </HistoryView>
        )}
      </div>

      {/* Work Plan Form */}
      {showForm && (
        <form
          onSubmit={submitWorkPlan}
          className="rounded-xl border border-border bg-card p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-foreground">Submit a Work Plan</h3>
          <Field label="Work Plan Title" required>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Brief title for your work plan"
              className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Start Date (DD-MM-YYYY)" required>
              <input
                type="date"
                value={draft.start_date}
                onChange={(e) => setDraft({ ...draft, start_date: e.target.value })}
                className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </Field>
            <Field label="End Date (DD-MM-YYYY)" required>
              <input
                type="date"
                value={draft.end_date}
                onChange={(e) => setDraft({ ...draft, end_date: e.target.value })}
                className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </Field>
          </div>
          <Field label="Reporting Period Label">
            <input
              type="text"
              value={draft.period_label}
              onChange={(e) => setDraft({ ...draft, period_label: e.target.value })}
              placeholder="Optional — e.g. Week 48, Nov 2026 (auto-derived from dates if blank)"
              className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </Field>
          <Field label="Planned Activities (optional — include in attachment if preferred)">
            <textarea
              rows={3}
              value={draft.planned_activities}
              onChange={(e) => setDraft({ ...draft, planned_activities: e.target.value })}
              placeholder="Optional — these details can stay in the attached document."
              className="w-full rounded-lg bg-background border border-input px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </Field>
          <Field label="Expected Outcomes (optional)">
            <textarea
              rows={2}
              value={draft.expected_outcomes}
              onChange={(e) => setDraft({ ...draft, expected_outcomes: e.target.value })}
              placeholder="Optional — only if not covered in the attachment."
              className="w-full rounded-lg bg-background border border-input px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </Field>
          {/* Document attachments — any size / any type except video */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
              <Paperclip className="h-3 w-3" />
              Supporting Documents
            </div>
            <p className="text-[11px] text-muted-foreground">
              Attach any supporting document — any type up to 100 MB. Video is not allowed.
            </p>
            <TaskDocumentUploader
              attachments={draft.attachments}
              onAttachmentsChange={(next) => setDraft({ ...draft, attachments: next })}
              folder={`workplan-${staffId ?? "draft"}`}
            />
          </div>
          <div className="flex gap-2 justify-end flex-wrap">
            <SecondaryButton
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
            >
              Cancel
            </SecondaryButton>
            {!editingId && (
              <SecondaryButton
                type="button"
                disabled={busy}
                onClick={() => void saveWorkPlan(false)}
              >
                Save Draft
              </SecondaryButton>
            )}
            <PrimaryButton type="submit" disabled={busy}>
              <Send className="w-4 h-4" /> {editingId ? "Submit Revision" : "Submit Work Plan"}
            </PrimaryButton>
          </div>
        </form>
      )}
    </div>
  );
}
