import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Executive Assistant — Application 4: Executive Briefings.
 * Prepare and submit consolidated information to the Executive Director.
 *
 * Reuses the shared reporting RPC `exr.create`, which auto-resolves the
 * configured Executive Director recipient (from the EA's executive reporting
 * route) and creates a submitted executive report that appears in the ED's
 * existing Pending Review workspace. Source reports are linked by reference —
 * no duplication of the original submissions.
 */
import { useState } from "react";
import { Send, FileText, Plus, Paperclip } from "lucide-react";
import {
  PageHeader,
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
} from "../ui-primitives";
import {
  type EaWorkspaceData,
  type ExecutiveReport,
  saveReportingAction,
  fmtDate,
  inputCls,
  labelCls,
} from "./EaShared";
import { StatusPill, AttachmentList } from "./EaParts";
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

export function EaBriefings({ data, onRefresh }: { data: EaWorkspaceData; onRefresh: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState("");
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [sourceIds, setSourceIds] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const canSubmit = Boolean(data.edRecipient);
  const sources = [
    ...data.incomingReports.map((r) => ({
      id: r.id,
      label: `${r.title} (${r.reference})`,
      group: "Incoming Reports",
    })),
    ...data.meetingMinutes.map((m) => ({
      id: m.id,
      label: `${m.title} (${m.reference})`,
      group: "Meeting Minutes",
    })),
  ];

  const reset = () => {
    setTitle("");
    setPeriod("");
    setSummary("");
    setNotes("");
    setSourceIds([]);
    setAttachments([]);
    setErr("");
    setShowForm(false);
  };

  const submit = async () => {
    setErr("");
    if (!title.trim() || !summary.trim() || !period.trim()) {
      setErr("Title, reporting period and summary are required.");
      return;
    }
    if (!canSubmit) {
      setErr("No Executive Director reporting route is configured for your account.");
      return;
    }
    setBusy(true);
    try {
      await saveReportingAction("exr.create", {
        title: title.trim(),
        executive_summary: summary.trim(),
        period_label: period.trim(),
        key_achievements: notes.trim(),
        source_report_ids: sourceIds,
        attachments: attachmentMeta(attachments),
      });
      setMsg(`Briefing "${title}" submitted to the Executive Director.`);
      reset();
      onRefresh();
    } catch (e) {
      setErr((e as { message?: string })?.message ?? "Could not submit the briefing.");
    } finally {
      setBusy(false);
    }
  };

  const toggleSource = (id: string) => {
    setSourceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <PageHeader
          title="Executive Briefings"
          description="Prepare and submit consolidated information to the Executive Director."
          icon={Send}
        />
        {!showForm && (
          <PrimaryButton onClick={() => setShowForm(true)} disabled={!canSubmit}>
            <Plus className="w-4 h-4" /> Prepare Briefing
          </PrimaryButton>
        )}
      </div>

      {!canSubmit && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-800 dark:text-amber-200">
          No Executive Director reporting route is configured for your account. Ask Super Admin to
          configure an executive reporting relationship so you can submit briefings.
        </div>
      )}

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

      {showForm && (
        <SectionCard title="Prepare Briefing" icon={Send}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Reporting Period *</label>
                <input
                  className={inputCls}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="e.g. December 2026"
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Recipient</label>
                <input
                  className={inputCls}
                  value={
                    data.edRecipient
                      ? `${data.edRecipient.full_name} — ${data.edRecipient.position}`
                      : "Not configured"
                  }
                  disabled
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Briefing Title *</label>
              <input
                className={inputCls}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Consolidated Departmental Briefing — December 2026"
              />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Summary *</label>
              <textarea
                rows={4}
                className={`${inputCls} resize-none`}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Consolidated summary of collected departmental information…"
              />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Supporting Notes</label>
              <textarea
                rows={3}
                className={`${inputCls} resize-none`}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key findings, priorities, or follow-ups…"
              />
            </div>

            {sources.length > 0 && (
              <div className="space-y-1.5">
                <label className={labelCls}>Source Reports (linked by reference)</label>
                <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-lg border border-border p-2.5">
                  {sources.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={sourceIds.includes(s.id)}
                        onChange={() => toggleSource(s.id)}
                        className="accent-primary"
                      />
                      <span className="truncate">{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-input bg-background p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Paperclip className="w-3.5 h-3.5" /> Supporting Documents
              </div>
              <TaskDocumentUploader
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                folder="ea-briefing"
                compact
              />
            </div>

            <div className="flex gap-2 justify-end flex-wrap pt-2 border-t border-border">
              <SecondaryButton onClick={reset} disabled={busy}>
                Cancel
              </SecondaryButton>
              <PrimaryButton onClick={submit} disabled={busy || !canSubmit}>
                <Send className="w-4 h-4" /> Submit to Executive Director
              </PrimaryButton>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Submitted Briefings"
        description={`${data.briefings.length} briefing(s) submitted to the Executive Director`}
      >
        {data.briefings.length === 0 ? (
          <EmptyState message="No briefings submitted yet" hint="Prepare a briefing above." />
        ) : (
          <HistoryView
            section="executive-reports"
            rows={data.briefings}
            entry={(r) => String(r.id + "|" + r.status)}
          >
            {(visible) => (
              <div className="space-y-2.5">
                {visible.map((r: ExecutiveReport) => (
                  <div
                    key={r.id}
                    className="border border-border rounded-xl bg-card px-4 py-3 space-y-1.5"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="text-sm font-semibold truncate">{r.title}</span>
                      <StatusPill status={r.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {r.reference} · {r.recipient_name ?? "Executive Director"} ·{" "}
                      {fmtDate(r.created_at)}
                    </p>
                    {r.feedback && (
                      <div className="rounded-lg border border-border bg-muted/40 p-2.5 mt-1">
                        <p className="text-[11px] font-semibold uppercase text-muted-foreground mb-0.5">
                          Executive feedback
                        </p>
                        <p className="text-sm whitespace-pre-wrap text-foreground">{r.feedback}</p>
                      </div>
                    )}
                    <AttachmentList attachments={(r as any).attachments} />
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
