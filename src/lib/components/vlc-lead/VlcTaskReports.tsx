import { HistoryView } from "@/lib/components/HistoryView";
/**
 * VlcTaskReports — VLC Lead operational/task report submission.
 *
 * Reuses the existing EMIS reporting framework (emis_reporting_save RPC +
 * emis_reporting_workspace). The recipient dropdown retrieves actual
 * authorized recipients from EMIS reporting routes — no hard-coded names or
 * IDs. Reports route to the Executive Director, HR Lead, or Executive
 * Assistant according to the configured reporting relationship, and feedback
 * returns to the VLC Lead.
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
  Field,
} from "../ui-primitives";
import { FileText, Send, AlertCircle, RefreshCw, Paperclip, Inbox } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import {
  notifyStaffSubmissionFn,
  dispatchWorkflowNotificationFn,
} from "@/lib/staff-submission-notifications.functions";
import { TaskDocumentUploader } from "../staff/TaskDocumentUploader";
import { type TaskAttachment } from "../staff/use-task-attachments";
import type { VlcViewId } from "../vlc-apps";
import { resolveStaffId, fmtDate, inputCls } from "./vlcShared";
import type {
  ReportingWorkspace,
  ReportingRoute,
  OperationalReport,
  ExecutiveReport,
} from "../../types/reporting-framework";

/** A unified view of a submitted report (operational or executive). */
type AnyReport = (OperationalReport | ExecutiveReport) & {
  _kind?: "operational" | "executive";
};

const REPORT_TYPES = [
  "Operational Report",
  "Task Report",
  "Departmental Report",
  "Activity Report",
  "Progress Report",
];

async function saveAction(action: string, payload: Record<string, unknown>) {
  const { data, error } = await (supabase.rpc as any)("emis_reporting_save", {
    p_action: action,
    p_data: payload,
  });
  if (error) throw error;
  return data;
}

function attachmentMeta(att: TaskAttachment[]) {
  return (att ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    mimeType: a.mimeType,
    size: a.size,
    storagePath: a.storagePath,
    uploadedAt: a.uploadedAt,
  }));
}

export function VlcTaskReports({
  onNavigate,
  onRefresh,
}: {
  onNavigate: (v: VlcViewId) => void;
  onRefresh: () => void;
}) {
  const notifySubmission = useServerFn(notifyStaffSubmissionFn);
  const dispatchNotification = useServerFn(dispatchWorkflowNotificationFn);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<ReportingWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [reportType, setReportType] = useState(REPORT_TYPES[0] ?? "Operational Report");
  const [period, setPeriod] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [summary, setSummary] = useState("");
  const [achievements, setAchievements] = useState("");
  const [challenges, setChallenges] = useState("");
  const [nextSteps, setNextSteps] = useState("");
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const id = await resolveStaffId();
      if (active) setStaffId(id);
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await (supabase.rpc as any)("emis_reporting_workspace");
      if (error) throw error;
      const ws = data as unknown as ReportingWorkspace;
      setWorkspace(ws);
      // Match the dropdown exactly: operational AND executive routes. The VLC
      // Lead reports to the Executive Director via an executive route, so only
      // looking at operational routes left recipientId empty and tripped the
      // "Select a recipient" validation even though a route was shown.
      const selectableRoutes = (ws.routes ?? []).filter(
        (r) => r.category === "operational" || r.category === "executive",
      );
      const firstRecipient = selectableRoutes[0]?.recipient_staff_id ?? "";
      if (selectableRoutes.length > 0 && !recipientId) {
        setRecipientId(firstRecipient);
      }
    } catch (e: any) {
      setError(e?.message ?? "Could not load reporting routes.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Available recipients: operational + executive routes (ED, HR Lead, EA).
  const availableRoutes: ReportingRoute[] = (workspace?.routes ?? []).filter(
    (r) => r.category === "operational" || r.category === "executive",
  );

  const selectedRoute = availableRoutes.find((r) => r.recipient_staff_id === recipientId);

  const submit = async () => {
    setFormErr(null);
    setMsg(null);
    if (!title.trim() || !summary.trim() || !period.trim()) {
      setFormErr("Title, reporting period, and summary are required.");
      return;
    }
    if (!recipientId) {
      setFormErr("Select a recipient.");
      return;
    }
    setBusy(true);
    try {
      const isExecutive = selectedRoute?.category === "executive";
      const action = isExecutive ? "exr.submit" : "opr.submit";
      await saveAction(action, {
        title: title.trim(),
        report_category: reportType,
        period_label: period.trim(),
        recipient_staff_id: recipientId,
        department_code: "VLC",
        summary: summary.trim(),
        executive_summary: summary.trim(),
        achievements: achievements.trim(),
        key_achievements: achievements.trim(),
        challenges: challenges.trim(),
        next_steps: nextSteps.trim(),
        resource_needs: nextSteps.trim(),
        attachments: attachmentMeta(attachments),
      });

      // Notify the recipient + record the submission event.
      void notifySubmission({
        data: {
          staffId: staffId ?? "",
          kind: "operational_report",
          category: selectedRoute?.category ?? "operational",
          summary: `Report "${title.trim().slice(0, 120)}" submitted to ${selectedRoute?.recipient_name ?? "recipient"}.`,
        },
      }).catch(() => {});

      // Direct in-app notification to the chosen recipient's notification bell.
      // This bypasses the reporting-relationship lookup (which can come back
      // empty when the route category differs) and inserts straight into
      // emis_notifications for the explicit recipientId we already hold.
      const reportLabel = title.trim().slice(0, 90);
      void dispatchNotification({
        data: {
          recipients: [recipientId],
          type: "report_submitted",
          message: `New report "${reportLabel}" (${reportType}) was submitted to you for review. Reporting period: ${period.trim() || "—"}.`,
        },
      }).catch(() => {});

      setMsg(
        `Report "${title.trim()}" submitted to ${selectedRoute?.recipient_name ?? "the recipient"}.`,
      );
      setTitle("");
      setPeriod("");
      setSummary("");
      setAchievements("");
      setChallenges("");
      setNextSteps("");
      setAttachments([]);
      void loadWorkspace();
      onRefresh();
    } catch (e: any) {
      setFormErr(e?.message ?? "Could not submit the report.");
    } finally {
      setBusy(false);
    }
  };

  // Merge operational AND executive reports authored by this Lead. The VLC
  // Lead submits to the Executive Director through an executive route, so
  // those reports (and the ED's review feedback) live in executiveReports.
  // Without merging, submitted executive reports and their review feedback
  // never appeared on the dashboard.
  const myReports: AnyReport[] = useMemo(() => {
    const opr = (workspace?.operationalReports ?? []).map((r) => ({
      ...r,
      _kind: "operational" as const,
    }));
    const exr = (workspace?.executiveReports ?? []).map((r) => ({
      ...r,
      _kind: "executive" as const,
    }));
    return [...opr, ...exr].sort(
      (a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
    );
  }, [workspace]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Task Reports
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Submit operational reports to authorized recipients
          </p>
        </div>
        <SecondaryButton onClick={() => void loadWorkspace()}>
          <RefreshCw className="w-4 h-4" /> Refresh
        </SecondaryButton>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Report form */}
        <SectionCard title="Submit a Report" icon={FileText}>
          {availableRoutes.length === 0 ? (
            <EmptyState
              message="No reporting routes configured"
              hint="Contact the Super Admin to configure your reporting relationship to the Executive Director, HR Lead, or Executive Assistant."
            />
          ) : (
            <div className="space-y-3">
              <Field label="Report Title" required>
                <input
                  className={inputCls}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. VLC Q4 Learner Engagement Report"
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Report Type">
                  <select
                    className={inputCls}
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                  >
                    {REPORT_TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Reporting Period" required>
                  <input
                    className={inputCls}
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="e.g. Q4 2026 / Week 47"
                  />
                </Field>
              </div>
              <Field
                label="Recipient"
                required
                hint="Authorized recipients from your reporting routes"
              >
                <select
                  className={inputCls}
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                >
                  {availableRoutes.map((r) => (
                    <option key={r.id} value={r.recipient_staff_id}>
                      {r.recipient_name} — {r.recipient_position} ({r.category})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Report Summary / Description" required>
                <textarea
                  className={`${inputCls} min-h-[90px] resize-none`}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Summarise the report contents"
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Achievements">
                  <textarea
                    className={`${inputCls} min-h-[60px] resize-none`}
                    value={achievements}
                    onChange={(e) => setAchievements(e.target.value)}
                    placeholder="Key achievements (optional)"
                  />
                </Field>
                <Field label="Challenges">
                  <textarea
                    className={`${inputCls} min-h-[60px] resize-none`}
                    value={challenges}
                    onChange={(e) => setChallenges(e.target.value)}
                    placeholder="Challenges faced (optional)"
                  />
                </Field>
              </div>
              <Field label="Next Steps">
                <textarea
                  className={`${inputCls} min-h-[60px] resize-none`}
                  value={nextSteps}
                  onChange={(e) => setNextSteps(e.target.value)}
                  placeholder="Planned next steps (optional)"
                />
              </Field>
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  <Paperclip className="h-3 w-3" /> Supporting Attachment
                </div>
                <TaskDocumentUploader
                  attachments={attachments}
                  onAttachmentsChange={setAttachments}
                  folder="vlc-report"
                  compact
                />
              </div>
              {formErr && (
                <div className="flex items-center gap-1.5 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" /> {formErr}
                </div>
              )}
              <PrimaryButton onClick={submit} disabled={busy} icon={<Send className="w-4 h-4" />}>
                {busy ? "Submitting…" : "Submit Report"}
              </PrimaryButton>
            </div>
          )}
        </SectionCard>

        {/* Submission history */}
        <SectionCard title="Submission History" icon={Inbox}>
          {loading ? (
            <p className="text-sm text-muted-foreground text-center py-6">Loading…</p>
          ) : myReports.length === 0 ? (
            <EmptyState
              message="No reports submitted yet"
              hint="Your submitted reports and recipient feedback appear here."
            />
          ) : (
            <HistoryView
              section="submissions"
              rows={myReports}
              entry={(r) => String(r.id + "|" + r.status)}
            >
              {(visible) => (
                <div className="space-y-2.5">
                  {visible.map((r) => {
                    const kind =
                      (r as AnyReport)._kind ??
                      ("executive_summary" in r ? "executive" : "operational");
                    return (
                      <div key={r.id} className="rounded-lg border border-border/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {r.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              To: {r.recipient_name ?? "—"} · {r.period_label ?? "—"}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                kind === "executive"
                                  ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                  : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                              }`}
                            >
                              {kind === "executive" ? "Executive" : "Operational"}
                            </span>
                            <StatusBadge status={r.status} className="text-[11px] !px-2 !py-0.5" />
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {fmtDate(r.created_at)}
                        </p>
                        {r.feedback && (
                          <div className="text-xs text-foreground mt-1.5 border-t border-border/40 pt-1.5 space-y-0.5">
                            <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Review feedback
                            </p>
                            <p className="text-muted-foreground whitespace-pre-wrap">
                              {r.feedback}
                            </p>
                            {r.reviewed_at && (
                              <p className="text-[11px] text-muted-foreground">
                                Reviewed {fmtDate(r.reviewed_at)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </HistoryView>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
