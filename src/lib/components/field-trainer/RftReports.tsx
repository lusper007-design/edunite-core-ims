import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Regional Field Trainer — Application 5: Coordinator Reports.
 * Prepare reports that consolidate field activities, selecting related
 * training sessions, success stories and corrected issues. Reports are only
 * marked "Submitted" when a real National Coordinator is configured; until
 * then the trainer can save drafts, which remain available for later
 * authorized submission. No fabricated recipient or delivery is ever claimed.
 */
import { useMemo, useState } from "react";
import { FileText, Plus, Eye, Save, Send, Info } from "lucide-react";
import {
  Field,
  inputCls,
  insertRecord,
  updateRecord,
  Modal,
  PageHeader,
  StatusBadge,
  TABLES,
  useRecords,
  formatDate,
  formatDateTime,
  AttachmentsList,
  type FieldTrainerContextValue,
  type CoordinatorReport,
  type TrainingSession,
  type SuccessStory,
  type CorrectedIssue,
} from "./RftShared";
import { FileUploader } from "../FileUploader";
import { useServerFn } from "@tanstack/react-start";
import {
  notifyFieldReportSubmitted,
  type FieldReportNoticeResult,
} from "@/lib/field-trainer.functions";
import { toast } from "sonner";
import type { FileAttachment } from "@/lib/ims-types";

const STATUS_MAP: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400",
  delivered: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400",
  reviewed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
  refinements_requested: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
};

const REPORT_TYPES: { value: CoordinatorReport["report_type"]; label: string }[] = [
  { value: "training", label: "Training Sessions Report" },
  { value: "stories", label: "Success Stories Report" },
  { value: "issues", label: "Corrected Issues Report" },
  { value: "consolidated", label: "Consolidated Field Activities Report" },
];

export function RftReports({ ctx }: { ctx: FieldTrainerContextValue }) {
  const { rows, loading, error, reload } = useRecords<CoordinatorReport>(TABLES.reports);
  const training = useRecords<TrainingSession>(TABLES.training);
  const stories = useRecords<SuccessStory>(TABLES.stories);
  const issues = useRecords<CorrectedIssue>(TABLES.issues);
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<CoordinatorReport | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const notifyReport = useServerFn(notifyFieldReportSubmitted);

  const submitDraftReport = async (r: CoordinatorReport) => {
    if (!ctx.coordinator) {
      toast.error("Cannot submit — no National Coordinator is configured.");
      return;
    }
    setSubmitting(true);
    try {
      await updateRecord(TABLES.reports, r.record_id, {
        status: "submitted",
        submitted_at: new Date().toISOString(),
        intended_recipient_staff_id: ctx.coordinator.staffId,
      });
      await dispatchReportNotice(notifyReport, r.record_id);
      void reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit the report.");
    } finally {
      setSubmitting(false);
    }
  };

  const coordinatorAvailable = Boolean(ctx.coordinator);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Coordinator Reports"
        description="Prepare reports consolidating your field activities for the National Coordinator."
        icon={FileText}
        actions={
          <button
            onClick={() => setFormOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" /> Create Report
          </button>
        }
      />

      {!coordinatorAvailable && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-3 flex gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            No National Coordinator is configured yet. You can prepare and save report drafts, but
            they will not be marked as submitted or delivered until an authorized National
            Coordinator and receiving view are configured. Your drafts remain available for later
            submission.
          </p>
        </div>
      )}

      {loading && <p className="text-sm text-muted-foreground">Loading reports…</p>}
      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}
      {!loading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-card/50 p-8 text-center space-y-1">
          <FileText className="w-8 h-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">No coordinator reports yet</p>
          <p className="text-xs text-muted-foreground">
            Create a report from your recorded field activities.
          </p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <HistoryView
            section="coordinator-reports"
            rows={rows}
            entry={(r) => String(r.record_id + "|" + r.status)}
          >
            {(visible) => (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Reference</th>
                    <th className="text-left px-3 py-2 font-semibold">Title</th>
                    <th className="text-left px-3 py-2 font-semibold">Type</th>
                    <th className="text-left px-3 py-2 font-semibold">Period</th>
                    <th className="text-left px-3 py-2 font-semibold">Recipient</th>
                    <th className="text-left px-3 py-2 font-semibold">Submitted</th>
                    <th className="text-left px-3 py-2 font-semibold">Status</th>
                    <th className="text-left px-3 py-2 font-semibold">Feedback</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visible.map((r) => (
                    <tr key={r.record_id} className="hover:bg-muted/20">
                      <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        {r.reference}
                      </td>
                      <td className="px-3 py-2 font-medium text-foreground">{r.title}</td>
                      <td className="px-3 py-2 text-muted-foreground capitalize">
                        {r.report_type}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.reporting_period || "—"}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.intended_recipient_staff_id
                          ? (ctx.coordinator?.name ?? "National Coordinator")
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {formatDate(r.submitted_at)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} map={STATUS_MAP} />
                      </td>
                      <td className="px-3 py-2 text-muted-foreground max-w-[200px] truncate">
                        {r.review_feedback || "—"}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {r.status === "draft" && (
                            <button
                              onClick={() => submitDraftReport(r)}
                              disabled={submitting || !coordinatorAvailable}
                              title={
                                coordinatorAvailable
                                  ? "Submit to the National Coordinator"
                                  : "No National Coordinator configured"
                              }
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline disabled:opacity-50 disabled:no-underline"
                            >
                              <Send className="w-3.5 h-3.5" /> Submit
                            </button>
                          )}
                          <button
                            onClick={() => setDetail(r)}
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </HistoryView>
        </div>
      )}

      <ReportForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        ctx={ctx}
        training={training.rows}
        stories={stories.rows}
        issues={issues.rows}
        submitting={submitting}
        setSubmitting={setSubmitting}
        onSaved={() => {
          setFormOpen(false);
          void reload();
        }}
      />
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Coordinator Report Details"
        wide
      >
        {detail && <ReportDetail r={detail} ctx={ctx} />}
      </Modal>
    </div>
  );
}

function ReportForm({
  open,
  onClose,
  ctx,
  training,
  stories,
  issues,
  submitting,
  setSubmitting,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  ctx: FieldTrainerContextValue;
  training: TrainingSession[];
  stories: SuccessStory[];
  issues: CorrectedIssue[];
  submitting: boolean;
  setSubmitting: (b: boolean) => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [reportType, setReportType] = useState<CoordinatorReport["report_type"]>("consolidated");
  const [period, setPeriod] = useState("");
  const [regionScope, setRegionScope] = useState("");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [community, setCommunity] = useState("");
  const [activitiesConducted, setActivitiesConducted] = useState("");
  const [participantsReached, setParticipantsReached] = useState("");
  const [achievements, setAchievements] = useState("");
  const [challenges, setChallenges] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [summary, setSummary] = useState("");
  const [mealIndicatorRef, setMealIndicatorRef] = useState("");
  const [programmeRef, setProgrammeRef] = useState("");
  const [relatedTraining, setRelatedTraining] = useState<string[]>([]);
  const [relatedStories, setRelatedStories] = useState<string[]>([]);
  const [relatedIssues, setRelatedIssues] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);

  const coordinatorAvailable = Boolean(ctx.coordinator);
  const notifyReport = useServerFn(notifyFieldReportSubmitted);

  const reset = () => {
    setTitle("");
    setReportType("consolidated");
    setPeriod("");
    setRegionScope("");
    setRegion("");
    setDistrict("");
    setCommunity("");
    setActivitiesConducted("");
    setParticipantsReached("");
    setAchievements("");
    setChallenges("");
    setRecommendations("");
    setSummary("");
    setMealIndicatorRef("");
    setProgrammeRef("");
    setRelatedTraining([]);
    setRelatedStories([]);
    setRelatedIssues([]);
    setAttachments([]);
  };

  const toggle = (arr: string[], id: string, set: (v: string[]) => void) =>
    set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const buildRow = (status: "draft" | "submitted") => ({
    reference: makeReportRef(ctx.staffId),
    title: title.trim(),
    report_type: reportType,
    reporting_period: period.trim(),
    region_scope: regionScope.trim(),
    region: region.trim(),
    district: district.trim(),
    community: community.trim(),
    activities_conducted: activitiesConducted.trim(),
    participants_reached: participantsReached ? Number(participantsReached) : null,
    achievements: achievements.trim(),
    challenges: challenges.trim(),
    recommendations: recommendations.trim(),
    summary: summary.trim(),
    meal_indicator_ref: mealIndicatorRef.trim(),
    programme_ref: programmeRef.trim(),
    related_training: relatedTraining,
    related_stories: relatedStories,
    related_issues: relatedIssues,
    attachments,
    intended_recipient_staff_id:
      status === "submitted" && coordinatorAvailable ? (ctx.coordinator?.staffId ?? null) : null,
    status,
    submitted_at: status === "submitted" ? new Date().toISOString() : null,
  });

  const save = async (status: "draft" | "submitted") => {
    if (!title.trim()) {
      toast.error("Report title is required.");
      return;
    }
    if (status === "submitted" && !coordinatorAvailable) {
      toast.error("Cannot submit — no National Coordinator is configured. Save as draft instead.");
      return;
    }
    setSubmitting(true);
    try {
      const row = await insertRecord<Record<string, unknown>>(TABLES.reports, buildRow(status));
      if (status === "submitted") {
        await dispatchReportNotice(notifyReport, String(row["record_id"]));
      }
      toast.success(
        status === "draft"
          ? "Report saved as draft."
          : "Report submitted to the National Coordinator.",
      );
      reset();
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Coordinator Report" wide>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <Field label="Report Title" required>
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
        </div>
        <Field label="Report Type" required>
          <select
            className={inputCls}
            value={reportType}
            onChange={(e) => setReportType(e.target.value as CoordinatorReport["report_type"])}
          >
            {REPORT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reporting Period">
          <input
            className={inputCls}
            placeholder="e.g. Q1 2026"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </Field>
        <Field label="Region / Project Scope">
          <input
            className={inputCls}
            value={regionScope}
            onChange={(e) => setRegionScope(e.target.value)}
          />
        </Field>
        <Field label="Region">
          <input className={inputCls} value={region} onChange={(e) => setRegion(e.target.value)} />
        </Field>
        <Field label="District">
          <input
            className={inputCls}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
          />
        </Field>
        <Field label="Community">
          <input
            className={inputCls}
            value={community}
            onChange={(e) => setCommunity(e.target.value)}
          />
        </Field>
        <Field label="Intended Recipient">
          <input
            className={inputCls}
            value={
              coordinatorAvailable
                ? (ctx.coordinator?.name ?? "National Coordinator")
                : "Not configured"
            }
            readOnly
          />
        </Field>
        <Field label="Participants Reached">
          <input
            type="number"
            min="0"
            className={inputCls}
            value={participantsReached}
            onChange={(e) => setParticipantsReached(e.target.value)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Activities Conducted">
            <textarea
              className={inputCls}
              rows={2}
              value={activitiesConducted}
              onChange={(e) => setActivitiesConducted(e.target.value)}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Report Summary">
            <textarea
              className={inputCls}
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Achievements">
            <textarea
              className={inputCls}
              rows={2}
              value={achievements}
              onChange={(e) => setAchievements(e.target.value)}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Challenges">
            <textarea
              className={inputCls}
              rows={2}
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Recommendations">
            <textarea
              className={inputCls}
              rows={2}
              value={recommendations}
              onChange={(e) => setRecommendations(e.target.value)}
            />
          </Field>
        </div>
        <Field label="MEAL Indicator Reference">
          <input
            className={inputCls}
            placeholder="e.g. IND-001"
            value={mealIndicatorRef}
            onChange={(e) => setMealIndicatorRef(e.target.value)}
          />
        </Field>
        <Field label="Programme Reference">
          <input
            className={inputCls}
            placeholder="e.g. PROG-VLC-2026"
            value={programmeRef}
            onChange={(e) => setProgrammeRef(e.target.value)}
          />
        </Field>

        <RelatedPicker
          label="Related Training Sessions"
          items={training.map((t) => ({ id: t.record_id, label: `${t.reference} — ${t.title}` }))}
          selected={relatedTraining}
          onToggle={(id) => toggle(relatedTraining, id, setRelatedTraining)}
        />
        <RelatedPicker
          label="Related Success Stories"
          items={stories.map((s) => ({ id: s.record_id, label: `${s.reference} — ${s.title}` }))}
          selected={relatedStories}
          onToggle={(id) => toggle(relatedStories, id, setRelatedStories)}
        />
        <div className="sm:col-span-2">
          <RelatedPicker
            label="Related Corrected Issues"
            items={issues.map((i) => ({ id: i.record_id, label: `${i.reference} — ${i.title}` }))}
            selected={relatedIssues}
            onToggle={(id) => toggle(relatedIssues, id, setRelatedIssues)}
          />
        </div>

        <div className="sm:col-span-2">
          <FileUploader
            category="field-report"
            attachments={attachments}
            onUploaded={(att) => setAttachments((prev) => [...prev, att])}
            onRemoved={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
            label="Supporting Attachment"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-border">
        <button
          onClick={() => save("draft")}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-card hover:bg-muted/40"
        >
          <Save className="w-4 h-4" /> Save Draft
        </button>
        <button
          onClick={() => save("submitted")}
          disabled={submitting || !coordinatorAvailable}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          title={
            coordinatorAvailable
              ? "Submit to the National Coordinator"
              : "No National Coordinator configured"
          }
        >
          <Send className="w-4 h-4" /> Submit Report
        </button>
      </div>
    </Modal>
  );
}

function RelatedPicker({
  label,
  items,
  selected,
  onToggle,
}: {
  label: string;
  items: { id: string; label: string }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="space-y-1">
      <span className="text-[11px] font-semibold text-foreground">{label}</span>
      <div className="max-h-32 overflow-y-auto rounded-lg border border-border bg-background p-1.5 space-y-1">
        {items.length === 0 && (
          <p className="text-[11px] text-muted-foreground p-1">No records available.</p>
        )}
        {items.map((it) => (
          <label
            key={it.id}
            className="flex items-center gap-2 text-[11px] text-foreground cursor-pointer hover:bg-muted/40 rounded px-1.5 py-1"
          >
            <input
              type="checkbox"
              checked={selected.includes(it.id)}
              onChange={() => onToggle(it.id)}
              className="accent-primary"
            />
            <span className="truncate">{it.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function ReportDetail({ r, ctx }: { r: CoordinatorReport; ctx: FieldTrainerContextValue }) {
  return (
    <div className="space-y-3 text-sm">
      <Row label="Reference" value={r.reference} mono />
      <Row label="Title" value={r.title} />
      <Row label="Type" value={<span className="capitalize">{r.report_type}</span>} />
      <Row label="Reporting Period" value={r.reporting_period || "—"} />
      <Row label="Region" value={r.region || "—"} />
      <Row label="District" value={r.district || "—"} />
      <Row label="Community" value={r.community || "—"} />
      <Row label="Region / Scope" value={r.region_scope || "—"} />
      <Row
        label="Intended Recipient"
        value={
          r.intended_recipient_staff_id ? (ctx.coordinator?.name ?? "National Coordinator") : "—"
        }
      />
      <Row label="Status" value={<StatusBadge status={r.status} map={STATUS_MAP} />} />
      <Row label="Activities Conducted" value={r.activities_conducted || "—"} />
      <Row label="Participants Reached" value={r.participants_reached ?? "—"} />
      <Row label="Achievements" value={r.achievements || "—"} />
      <Row label="Challenges" value={r.challenges || "—"} />
      <Row label="Recommendations" value={r.recommendations || "—"} />
      <Row label="Summary" value={r.summary || "—"} />
      <Row label="MEAL Indicator Ref" value={r.meal_indicator_ref || "—"} mono />
      <Row label="Programme Ref" value={r.programme_ref || "—"} mono />
      <Row label="Related Training" value={`${r.related_training.length} record(s)`} />
      <Row label="Related Stories" value={`${r.related_stories.length} record(s)`} />
      <Row label="Related Issues" value={`${r.related_issues.length} record(s)`} />
      <Row label="Submitted At" value={formatDateTime(r.submitted_at)} />
      <Row label="Reviewed At" value={formatDateTime(r.reviewed_at)} />
      <Row label="Review Feedback" value={r.review_feedback || "—"} />
      <Row label="Created" value={formatDateTime(r.created_at)} />
      <div>
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
          Attachments
        </span>
        <div className="mt-1">
          <AttachmentsList attachments={r.attachments} />
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-1 border-b border-border/60">
      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
        {label}
      </span>
      <span className={`col-span-2 text-foreground ${mono ? "font-mono text-[11px]" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function makeReportRef(staffId: string | null): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(Math.random() * 1e6)
    .toString(36)
    .toUpperCase()
    .padStart(4, "0");
  return `CR-${staffId ? staffId.replace(/\s+/g, "").slice(0, 6) : "RFT"}-${stamp}-${rand}`;
}

type NotifyReportFn = (opts: { data: { reportId: string } }) => Promise<FieldReportNoticeResult>;

/** Dispatches submission notices and reports each channel's real outcome. */
async function dispatchReportNotice(notify: NotifyReportFn, reportId: string): Promise<void> {
  try {
    const res = await notify({ data: { reportId } });
    const inApp = res.coordinatorNotified.inApp ? "stored" : "failed";
    const email = res.coordinatorNotified.email ? "sent" : "not sent";
    if (res.coordinatorNotified.inApp && res.coordinatorNotified.email) {
      toast.success(
        `Report delivered to ${res.coordinatorName}. In-app: ${inApp}; email: ${email}.`,
      );
    } else {
      toast.warning(
        `Report submitted to ${res.coordinatorName}. In-app: ${inApp}; email: ${email}.`,
      );
    }
  } catch (err) {
    toast.warning(
      err instanceof Error
        ? `Report submitted, but notifications were not dispatched: ${err.message}`
        : "Report submitted, but notifications were not dispatched.",
    );
  }
}
