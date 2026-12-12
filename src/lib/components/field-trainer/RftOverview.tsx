/**
 * Regional Field Trainer — Application 1: Overview.
 * Concise statistics about the trainer's field activities. Every statistic is
 * clickable and routes to the relevant application (optionally filtered).
 * Counts are derived from real persisted records — a failed query shows an
 * error, never a fabricated zero.
 */
import { useMemo } from "react";
import {
  GraduationCap,
  Sparkles,
  Wrench,
  FileText,
  Clock,
  Plus,
  MessageSquare,
  AlertTriangle,
} from "lucide-react";
import {

  StatCard,
  TABLES,
  useRecords,
  type FieldTrainerContextValue,
  type TrainingSession,
  type SuccessStory,
  type CorrectedIssue,
  type CoordinatorReport,
} from "./RftShared";
import type { RftViewId } from "../field-trainer-apps";

export function RftOverview({
  ctx,
  onNavigate,
}: {
  ctx: FieldTrainerContextValue;
  onNavigate: (v: RftViewId) => void;
}) {
  const training = useRecords<TrainingSession>(TABLES.training);
  const stories = useRecords<SuccessStory>(TABLES.stories);
  const issues = useRecords<CorrectedIssue>(TABLES.issues);
  const reports = useRecords<CoordinatorReport>(TABLES.reports);

  const anyError = training.error || stories.error || issues.error || reports.error;

  const stats = useMemo(() => {
    const submittedTraining = training.rows.filter((r) => r.status === "submitted").length;
    const submittedStories = stories.rows.filter((r) => r.status === "submitted").length;
    const correctedIssues = issues.rows.filter(
      (r) => r.status === "corrected" || r.status === "verified",
    ).length;
    const submittedReports = reports.rows.filter(
      (r) => r.status === "submitted" || r.status === "delivered" || r.status === "reviewed",
    ).length;
    const awaitingFeedback = reports.rows.filter(
      (r) => r.status === "submitted" || r.status === "delivered",
    ).length;
    return {
      submittedTraining,
      submittedStories,
      correctedIssues,
      submittedReports,
      awaitingFeedback,
    };
  }, [training.rows, stories.rows, issues.rows, reports.rows]);

  const quickActions: { label: string; icon: typeof Plus; view: RftViewId }[] = [
    { label: "Record Training", icon: GraduationCap, view: "training" },
    { label: "Add Success Story", icon: Sparkles, view: "stories" },
    { label: "Record Corrected Issue", icon: Wrench, view: "issues" },
    { label: "Create Report", icon: FileText, view: "reports" },
    { label: "Open Messages", icon: MessageSquare, view: "messages" },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-extrabold">Field activity</h2>
      {anyError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex gap-2">
          <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
          <p className="text-sm text-destructive">
            Some activity counts could not be loaded. Showing only records that loaded successfully.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard
          label="Training sessions"
          value={stats.submittedTraining}
          icon={GraduationCap}
          onClick={() => onNavigate("training")}
          accent="bg-[#2696C2]/15 text-[#2696C2]"
        />
        <StatCard
          label="Success stories"
          value={stats.submittedStories}
          icon={Sparkles}
          onClick={() => onNavigate("stories")}
          accent="bg-[#BE3797]/15 text-[#BE3797]"
        />
        <StatCard
          label="Corrected Issues"
          value={stats.correctedIssues}
          icon={Wrench}
          onClick={() => onNavigate("issues")}
          accent="bg-[#EA751B]/15 text-[#EA751B]"
        />
        <StatCard
          label="Reports Submitted"
          value={stats.submittedReports}
          icon={FileText}
          onClick={() => onNavigate("reports")}
          accent="bg-[#007F86]/15 text-[#007F86]"
        />
        <StatCard
          label="Awaiting Feedback"
          value={stats.awaitingFeedback}
          icon={Clock}
          onClick={() => onNavigate("reports")}
          accent="bg-amber-500/15 text-amber-600"
        />
      </div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">Quick Actions</h3>
        <div className="flex flex-wrap gap-2">
          {quickActions.map((a) => (
            <button
              key={a.label}
              onClick={() => onNavigate(a.view)}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border border-border bg-background hover:border-primary/50 hover:bg-muted/40"
            >
              <a.icon className="w-4 h-4 text-primary" /> {a.label}
            </button>
          ))}
        </div>
      </div>

      {!ctx.coordinator && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-3 flex gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            No National Coordinator is configured yet. You can record field activities and save
            report drafts, but reports and messages will not be submitted or delivered until an
            authorized National Coordinator and receiving view are configured.
          </p>
        </div>
      )}
    </div>
  );
}
