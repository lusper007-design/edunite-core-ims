import { HistoryView } from "@/lib/components/HistoryView";
/**
 * MealFarmStewAssistant — Application 4.
 *
 * The MEAL Lead prepares reports for the FARM STEW Executive Assistant.
 *
 * IMPORTANT: The FARM STEW Executive Assistant Dashboard has NOT yet been
 * developed. This application implements the sender-side report preparation
 * and submission history using existing reporting infrastructure WITHOUT
 * pretending the unfinished dashboard already exists.
 *
 * Before enabling delivery the system verifies:
 *  1. An actual authorized Executive Assistant recipient is configured
 *     (active staff with an executive-assistant position), and
 *  2. A functional receiving inbox / shared reporting view exists.
 *
 * If both exist → the MEAL Lead can submit and the recipient can open it.
 * If either is missing → reports are preserved as drafts and clearly marked
 * "awaiting recipient configuration." The report is NOT marked Submitted or
 * Delivered and no false successful-delivery notification is generated.
 *
 * When the future dashboard is developed it receives MEAL reports through the
 * same shared reporting records.
 */
import { useState } from "react";
import {
  Briefcase,
  Send,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Paperclip,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { MealWorkspaceData } from "./MealLeadShared";
import {
  inputCls,
  labelCls,
  fmtDate,
  saveReportingAction,
  type MealAssistantRecipient,
} from "./MealLeadShared";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
} from "../ui-primitives";
import { STATUS_COLORS, statusLabel, type ExecutiveReport } from "../../types/reporting-framework";
import { TaskDocumentUploader } from "../staff/TaskDocumentUploader";
import type { TaskAttachment } from "../staff/use-task-attachments";

function attachmentMeta(atts: TaskAttachment[]) {
  return (atts ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    mimeType: a.mimeType,
    size: a.size,
    storagePath: a.storagePath,
    uploadedAt: a.uploadedAt,
  }));
}

export function MealFarmStewAssistant({
  data,
  onRefresh,
}: {
  data: MealWorkspaceData;
  onRefresh: () => void;
}) {
  const ws = data.workspace;
  const recipients = data.assistantRecipients;
  const canDeliver = data.assistantInboxAvailable;

  const [showForm, setShowForm] = useState(false);
  const [recipientId, setRecipientId] = useState(recipients[0]?.staff_id ?? "");
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState("");
  const [summary, setSummary] = useState("");
  const [supporting, setSupporting] = useState("");
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const myReports = (ws?.executiveReports ?? []).filter(
    (r) => r.recipient_staff_id && recipients.some((rc) => rc.staff_id === r.recipient_staff_id),
  );

  const reset = () => {
    setTitle("");
    setPeriod("");
    setSummary("");
    setSupporting("");
    setAttachments([]);
    setErr("");
    setShowForm(false);
  };

  const save = async (submit: boolean) => {
    setErr("");
    if (!title.trim() || !summary.trim() || !period.trim()) {
      setErr("Title, reporting period, and summary are required.");
      return;
    }
    if (submit && !recipientId) {
      setErr("No authorized Executive Assistant recipient is configured.");
      return;
    }
    setBusy(true);
    try {
      const atts = attachmentMeta(attachments);
      const recipient = recipients.find((r) => r.staff_id === recipientId) ?? null;
      // Save through the shared reporting RPC. When a verified recipient + a
      // functional receiving inbox exist, the report is submitted; otherwise it
      // is preserved as a draft awaiting recipient configuration — never a
      // false "delivered" state.
      await saveReportingAction(submit && canDeliver ? "exr.submit" : "exr.draft", {
        recipient_staff_id: submit && canDeliver ? recipientId : null,
        department_code: "MEAL",
        period_label: period,
        title,
        executive_summary: summary,
        key_achievements: supporting,
        challenges: "",
        resource_needs: "",
        source_report_ids: [],
        attachments: atts,
      });
      setMsg(
        submit && canDeliver
          ? `Report "${title}" submitted to ${recipient?.full_name ?? "the Executive Assistant"}.`
          : `Report "${title}" saved as a draft — awaiting recipient configuration. The delivery route is not yet available.`,
      );
      reset();
      onRefresh();
    } catch (e) {
      setErr((e as { message?: string })?.message ?? "Could not save the report.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            FARM STEW Executive Assistant
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Prepare and submit reports to the authorized FARM STEW Executive Assistant
          </p>
        </div>
        {!showForm && (
          <PrimaryButton onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Prepare Report
          </PrimaryButton>
        )}
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {err}
        </div>
      )}

      {/* Recipient availability banner — honest about the unfinished dashboard */}
      {!canDeliver ? (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <p className="font-semibold text-sm">Awaiting recipient configuration</p>
          </div>
          <p className="text-sm text-amber-700 dark:text-amber-300">
            No authorized FARM STEW Executive Assistant recipient is currently configured and no
            functional receiving inbox is available. Reports can be prepared and saved as drafts
            now; they will be deliverable once an authorized recipient and receiving view are
            configured. Drafts are preserved in the shared reporting records so the future dashboard
            can receive them.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <p className="font-semibold text-sm">Recipient configured</p>
          </div>
          <p className="text-sm text-emerald-700 dark:text-emerald-300">
            Authorized recipient:{" "}
            {recipients.map((r) => `${r.full_name} (${r.position})`).join(", ")} — reports can be
            submitted and will be receivable through the shared reporting view.
          </p>
        </div>
      )}

      {showForm && (
        <SectionCard title="Prepare Report for the FARM STEW Executive Assistant" icon={Briefcase}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Recipient</label>
                <select
                  className={inputCls}
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  disabled={!canDeliver}
                >
                  {recipients.length === 0 && <option value="">No recipient configured</option>}
                  {recipients.map((r: MealAssistantRecipient) => (
                    <option key={r.staff_id} value={r.staff_id}>
                      {r.full_name} — {r.position}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Reporting Period *</label>
                <input
                  className={inputCls}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="e.g. November 2026"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Report Title *</label>
              <input
                className={inputCls}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. MEAL Consolidated Report — November 2026"
              />
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Report Summary *</label>
              <textarea
                rows={4}
                className={`${inputCls} resize-none`}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Consolidated summary of collected departmental data…"
              />
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Supporting Data or Notes</label>
              <textarea
                rows={3}
                className={`${inputCls} resize-none`}
                value={supporting}
                onChange={(e) => setSupporting(e.target.value)}
                placeholder="Key findings, achievements, or supporting data…"
              />
            </div>

            <div className="rounded-lg border border-input bg-background p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Paperclip className="w-3.5 h-3.5" /> Supporting Documents
              </div>
              <TaskDocumentUploader
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                folder="meal-assistant-report"
                compact
              />
            </div>

            <div className="flex gap-2 justify-end flex-wrap pt-2 border-t border-border">
              <SecondaryButton onClick={reset} disabled={busy}>
                Cancel
              </SecondaryButton>
              <SecondaryButton onClick={() => save(false)} disabled={busy}>
                Save as Draft
              </SecondaryButton>
              <PrimaryButton onClick={() => save(true)} disabled={busy || !canDeliver}>
                <Send className="w-4 h-4" /> Submit to Executive Assistant
              </PrimaryButton>
            </div>
            {!canDeliver && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Submission is disabled until an authorized recipient and a functional receiving
                inbox are configured. The report can still be saved as a draft.
              </p>
            )}
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Prepared Reports"
        icon={FileText}
        description={`${myReports.length} report(s) prepared for the Executive Assistant`}
      >
        {myReports.length === 0 ? (
          <EmptyState
            message="No reports prepared yet"
            hint="Prepare a report above. Drafts remain available for later submission."
          />
        ) : (
          <HistoryView
            section="executive-reports"
            rows={myReports}
            entry={(r) => String(r.id + "|" + r.status)}
          >
            {(visible) => (
              <div className="space-y-2.5">
                {visible.map((r: ExecutiveReport) => (
                  <div
                    key={r.id}
                    className="border border-border rounded-xl bg-card px-4 py-3 flex items-center gap-3 flex-wrap"
                  >
                    <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold truncate">{r.title}</span>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            STATUS_COLORS[r.status] ?? "bg-muted text-muted-foreground"
                          }`}
                        >
                          {statusLabel(r.status)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {r.reference} · {r.period_label} · {fmtDate(r.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </HistoryView>
        )}
      </SectionCard>
    </div>
  );
}
