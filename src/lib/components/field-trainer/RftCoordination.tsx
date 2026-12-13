import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Regional Field Trainer — Application 8: National Coordination.
 *
 * National Coordinator workspace for monitoring all regional field activities
 * across trainers: review/return field reports (with history), consolidate
 * selected reports into a national summary, compare regional performance,
 * track training coverage, and surface outstanding activities. The review/
 * return actions are enforced server-side (reviewFieldReport) and notify the
 * report owner.
 */
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Compass, Eye, CheckCircle2, Undo2, Layers, AlertTriangle } from "lucide-react";
import {
  Field,
  inputCls,
  insertRecord,
  Modal,
  PageHeader,
  StatusBadge,
  TABLES,
  useRecords,
  formatDate,
  formatDateTime,
  type FieldTrainerContextValue,
  type CoordinatorReport,
  type TrainingSession,
  type SuccessStory,
  type CorrectedIssue,
  type RegionalAssignment,
  type ReportReview,
} from "./RftShared";
import { reviewFieldReport } from "@/lib/field-trainer.functions";
import { toast } from "sonner";

const REPORT_STATUS_MAP: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400",
  delivered: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400",
  reviewed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
  refinements_requested: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
};

export function RftCoordination({ ctx }: { ctx: FieldTrainerContextValue }) {
  const reports = useRecords<CoordinatorReport>(TABLES.reports);
  const training = useRecords<TrainingSession>(TABLES.training);
  const stories = useRecords<SuccessStory>(TABLES.stories);
  const issues = useRecords<CorrectedIssue>(TABLES.issues);
  const assignments = useRecords<RegionalAssignment>(TABLES.assignments, "created_at");
  const reviews = useRecords<ReportReview>(TABLES.reviews, "created_at");
  const reviewReport = useServerFn(reviewFieldReport);

  const [reviewTarget, setReviewTarget] = useState<CoordinatorReport | null>(null);
  const [reviewAction, setReviewAction] = useState<"reviewed" | "returned">("reviewed");
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [historyFor, setHistoryFor] = useState<CoordinatorReport | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [consolidating, setConsolidating] = useState(false);

  const submittedReports = useMemo(
    () => reports.rows.filter((r) => r.status === "submitted" || r.status === "delivered"),
    [reports.rows],
  );

  const regionalComparison = useMemo(() => {
    const map = new Map<
      string,
      { training: number; participants: number; stories: number; issues: number; reports: number }
    >();
    const ensure = (region: string) => {
      const key = region || "Unspecified";
      if (!map.has(key))
        map.set(key, { training: 0, participants: 0, stories: 0, issues: 0, reports: 0 });
      return map.get(key)!;
    };
    training.rows.forEach((t) => {
      const e = ensure(t.region);
      e.training += 1;
      e.participants += t.participants ?? 0;
    });
    stories.rows.forEach((s) => {
      ensure(s.region).stories += 1;
    });
    issues.rows.forEach((i) => {
      ensure(i.region).issues += 1;
    });
    reports.rows.forEach((r) => {
      const region = r.region || r.region_scope || "Unspecified";
      ensure(region).reports += 1;
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [training.rows, stories.rows, issues.rows, reports.rows]);

  const coverage = useMemo(() => {
    const assignedRegions = new Set(assignments.rows.map((a) => a.region).filter(Boolean));
    const trainedRegions = new Set(training.rows.map((t) => t.region).filter(Boolean));
    const regions = Array.from(new Set([...assignedRegions, ...trainedRegions])).sort();
    return regions.map((region) => ({
      region,
      assigned: assignments.rows.filter((a) => a.region === region).length,
      training: training.rows.filter((t) => t.region === region).length,
      covered: training.rows.some((t) => t.region === region),
    }));
  }, [assignments.rows, training.rows]);

  const outstanding = useMemo(() => {
    const overdueAssignments = assignments.rows.filter(
      (a) =>
        a.status === "active" &&
        a.assignment_deadline &&
        new Date(a.assignment_deadline) < new Date(),
    );
    const draftReports = reports.rows.filter((r) => r.status === "draft");
    const returnedReports = reports.rows.filter((r) => r.status === "refinements_requested");
    return { overdueAssignments, draftReports, returnedReports };
  }, [assignments.rows, reports.rows]);

  const doReview = async () => {
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await reviewReport({
        data: {
          reportId: reviewTarget.record_id,
          action: reviewAction,
          feedback: feedback.trim(),
        },
      });
      toast.success(
        reviewAction === "reviewed"
          ? "Report reviewed and approved. The trainer has been notified."
          : "Report returned for correction. The trainer has been notified.",
      );
      setReviewTarget(null);
      setFeedback("");
      void reports.reload();
      void reviews.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete the review.");
    } finally {
      setSubmitting(false);
    }
  };

  const consolidate = async () => {
    if (selected.length < 2) {
      toast.error("Select at least two reports to consolidate.");
      return;
    }
    setConsolidating(true);
    try {
      const picked = reports.rows.filter((r) => selected.includes(r.record_id));
      const mergedTraining = Array.from(new Set(picked.flatMap((r) => r.related_training ?? [])));
      const mergedStories = Array.from(new Set(picked.flatMap((r) => r.related_stories ?? [])));
      const mergedIssues = Array.from(new Set(picked.flatMap((r) => r.related_issues ?? [])));
      const totalParticipants = picked.reduce((sum, r) => sum + (r.participants_reached ?? 0), 0);
      await insertRecord(TABLES.reports, {
        reference: makeConsolidatedRef(),
        title: `National Consolidated Report (${picked.length} reports)`,
        report_type: "consolidated",
        reporting_period: picked[0]?.reporting_period ?? "",
        region_scope: "National Consolidation",
        region: "",
        district: "",
        community: "",
        activities_conducted: `${picked.length} regional reports consolidated.`,
        participants_reached: totalParticipants || null,
        achievements: picked
          .map((r) => r.achievements)
          .filter(Boolean)
          .join("\n"),
        challenges: picked
          .map((r) => r.challenges)
          .filter(Boolean)
          .join("\n"),
        recommendations: picked
          .map((r) => r.recommendations)
          .filter(Boolean)
          .join("\n"),
        summary: picked.map((r) => `${r.title}: ${r.summary}`).join("\n\n"),
        meal_indicator_ref: "",
        programme_ref: "",
        related_training: mergedTraining,
        related_stories: mergedStories,
        related_issues: mergedIssues,
        attachments: [],
        intended_recipient_staff_id: null,
        status: "submitted",
        submitted_at: new Date().toISOString(),
      });
      // Record a consolidated action against each source report.
      await Promise.all(
        picked.map((r) =>
          insertRecord(TABLES.reviews, {
            report_id: r.record_id,
            reviewer_staff_id: ctx.staffId,
            action: "consolidated",
            feedback: "Included in the national consolidated report.",
          }),
        ),
      );
      toast.success("National consolidated report created.");
      setSelected([]);
      void reports.reload();
      void reviews.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not consolidate the reports.");
    } finally {
      setConsolidating(false);
    }
  };

  const reviewsFor = (reportId: string) =>
    reviews.rows
      .filter((rv) => rv.report_id === reportId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div className="space-y-5">
      <PageHeader
        title="National Coordination"
        description="Monitor, review and consolidate regional field activities across all regional field trainers."
        icon={Compass}
      />

      {/* Outstanding activities */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" /> Outstanding Activities
        </h3>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <OutstandingCard
            label="Overdue assignments"
            count={outstanding.overdueAssignments.length}
            tone="rose"
          />
          <OutstandingCard
            label="Draft reports"
            count={outstanding.draftReports.length}
            tone="amber"
          />
          <OutstandingCard
            label="Returned for correction"
            count={outstanding.returnedReports.length}
            tone="sky"
          />
        </div>
      </div>

      {/* Report review queue + consolidation */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-foreground">Report Review Queue</h3>
          <button
            onClick={consolidate}
            disabled={consolidating || selected.length < 2}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Layers className="w-3.5 h-3.5" /> Consolidate Selected ({selected.length})
          </button>
        </div>
        {submittedReports.length === 0 ? (
          <p className="text-xs text-muted-foreground">No reports awaiting review.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2"></th>
                  <th className="text-left px-3 py-2 font-semibold">Reference</th>
                  <th className="text-left px-3 py-2 font-semibold">Title</th>
                  <th className="text-left px-3 py-2 font-semibold">Region</th>
                  <th className="text-left px-3 py-2 font-semibold">Period</th>
                  <th className="text-left px-3 py-2 font-semibold">Submitted</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {submittedReports.map((r) => (
                  <tr key={r.record_id} className="hover:bg-muted/20">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        className="accent-primary"
                        checked={selected.includes(r.record_id)}
                        onChange={() =>
                          setSelected((prev) =>
                            prev.includes(r.record_id)
                              ? prev.filter((x) => x !== r.record_id)
                              : [...prev, r.record_id],
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                      {r.reference}
                    </td>
                    <td className="px-3 py-2 font-medium text-foreground">{r.title}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {r.region || r.region_scope || "—"}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{r.reporting_period || "—"}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {formatDate(r.submitted_at)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={r.status} map={REPORT_STATUS_MAP} />
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => {
                            setReviewTarget(r);
                            setReviewAction("reviewed");
                            setFeedback("");
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Review
                        </button>
                        <button
                          onClick={() => {
                            setReviewTarget(r);
                            setReviewAction("returned");
                            setFeedback("");
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:underline"
                        >
                          <Undo2 className="w-3.5 h-3.5" /> Return
                        </button>
                        <button
                          onClick={() => setHistoryFor(r)}
                          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <Eye className="w-3.5 h-3.5" /> History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Regional comparison */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">Regional Performance Comparison</h3>
        {regionalComparison.length === 0 ? (
          <p className="text-xs text-muted-foreground">No regional activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Region</th>
                  <th className="text-left px-3 py-2 font-semibold">Training Sessions</th>
                  <th className="text-left px-3 py-2 font-semibold">Participants</th>
                  <th className="text-left px-3 py-2 font-semibold">Success Stories</th>
                  <th className="text-left px-3 py-2 font-semibold">Corrective Actions</th>
                  <th className="text-left px-3 py-2 font-semibold">Reports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {regionalComparison.map(([region, c]) => (
                  <tr key={region} className="hover:bg-muted/20">
                    <td className="px-3 py-2 font-medium text-foreground">{region}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.training}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.participants}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.stories}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.issues}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.reports}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Training coverage */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">Training Coverage</h3>
        {coverage.length === 0 ? (
          <p className="text-xs text-muted-foreground">No regions assigned or trained yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Region</th>
                  <th className="text-left px-3 py-2 font-semibold">Assignments</th>
                  <th className="text-left px-3 py-2 font-semibold">Training Sessions</th>
                  <th className="text-left px-3 py-2 font-semibold">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {coverage.map((c) => (
                  <tr key={c.region} className="hover:bg-muted/20">
                    <td className="px-3 py-2 font-medium text-foreground">{c.region}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.assigned}</td>
                    <td className="px-3 py-2 text-muted-foreground">{c.training}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        status={c.covered ? "covered" : "uncovered"}
                        map={{
                          covered:
                            "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
                          uncovered:
                            "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewAction === "reviewed" ? "Review & Approve Report" : "Return Report for Correction"
        }
      >
        {reviewTarget && (
          <div className="space-y-3">
            <p className="text-sm text-foreground">
              <span className="font-semibold">{reviewTarget.title}</span>{" "}
              <span className="font-mono text-[11px] text-muted-foreground">
                ({reviewTarget.reference})
              </span>
            </p>
            <Field
              label={
                reviewAction === "reviewed"
                  ? "Review feedback (optional)"
                  : "Correction notes (required)"
              }
              required={reviewAction === "returned"}
            >
              <textarea
                className={inputCls}
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                onClick={doReview}
                disabled={submitting || (reviewAction === "returned" && !feedback.trim())}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {reviewAction === "reviewed" ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Confirm Review
                  </>
                ) : (
                  <>
                    <Undo2 className="w-4 h-4" /> Return Report
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* History modal */}
      <Modal
        open={Boolean(historyFor)}
        onClose={() => setHistoryFor(null)}
        title="Report Review History"
        wide
      >
        {historyFor && (
          <div className="space-y-2 text-sm">
            <p className="text-xs text-muted-foreground">
              {historyFor.title} · {historyFor.reference}
            </p>
            {reviewsFor(historyFor.record_id).length === 0 ? (
              <p className="text-xs text-muted-foreground">No review actions recorded yet.</p>
            ) : (
              <HistoryView
                section="field-reviews"
                rows={reviewsFor(historyFor.record_id)}
                entry={(r) => String(r.review_id)}
              >
                {(visible) =>
                  visible.map((rv) => (
                    <div key={rv.review_id} className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <StatusBadge
                          status={rv.action}
                          map={{
                            reviewed:
                              "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
                            returned:
                              "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
                            consolidated:
                              "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400",
                          }}
                        />
                        <span>{formatDateTime(rv.created_at)}</span>
                      </div>
                      {rv.feedback && (
                        <p className="mt-1 text-foreground whitespace-pre-wrap">{rv.feedback}</p>
                      )}
                    </div>
                  ))
                }
              </HistoryView>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function OutstandingCard({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: "rose" | "amber" | "sky";
}) {
  const tones: Record<string, string> = {
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
    sky: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400",
  };
  return (
    <div className="rounded-lg border border-border bg-background p-3 flex items-center gap-3">
      <span
        className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center font-bold ${tones[tone]}`}
      >
        {count}
      </span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function makeConsolidatedRef(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(Math.random() * 1e6)
    .toString(36)
    .toUpperCase()
    .padStart(4, "0");
  return `NC-${stamp}-${rand}`;
}
