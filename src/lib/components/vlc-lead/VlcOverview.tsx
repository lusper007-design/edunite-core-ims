/**
 * VlcOverview — operational overview for the VLC Lead.
 *
 * Shows only information requiring attention, with clickable summary cards and
 * concise quick actions. All counts come from real saved records; a failed
 * query shows an error, never a misleading zero.
 */
import { useMemo } from "react";
import { StatCard, SectionCard, PrimaryButton, EmptyState } from "../ui-primitives";
import {
  Users,
  ListTodo,
  AlertCircle,
  CheckCircle2,
  FileText,
  ClipboardCheck,
  Plus,
  QrCode,
  Wallet,
  CalendarClock,
  Send,
  ClipboardList,
} from "lucide-react";
import type { VlcWorkspaceData } from "./vlcShared";
import type { VlcViewId } from "../vlc-apps";
import { isOverdue } from "../vlc-lead/types";
import { useVlcProgrammeWorkspace, isActivityDelayed } from "./programme/vlcProgrammeData";

export function VlcOverview({
  data,
  onNavigate,
  onNewReport,
}: {
  onNewReport: () => void;
  data: VlcWorkspaceData;
  onNavigate: (v: VlcViewId) => void;
}) {
  const stats = useMemo(() => {
    const tasks = data.tasks;
    const pendingReview = tasks.filter((t) => t.progression === "pending_review");
    const done = tasks.filter((t) => t.progression === "done");
    const overdue = tasks.filter((t) => t.progression !== "done" && isOverdue(t.due_date));
    const reports = data.reports ?? [];
    return {
      staffCount: data.staff.length,
      assignedTasks: tasks.length,
      pendingReview: pendingReview.length,
      completed: done.length,
      overdue: overdue.length,
      reportsSubmitted: reports.length,
    };
  }, [data]);

  const actions: { label: string; icon: typeof Plus; view: VlcViewId }[] = [
    { label: "Assign Task", icon: Plus, view: "tasks" },
    { label: "Review Tasks", icon: ClipboardCheck, view: "tasks" },
    { label: "Programmes & Plans", icon: ClipboardList, view: "programmes" },
    { label: "Record Attendance", icon: QrCode, view: "attendance" },
    { label: "Request Finance", icon: Wallet, view: "finance" },
    { label: "Apply for Leave", icon: CalendarClock, view: "leave" },
    { label: "Submit Report", icon: Send, view: "reports" },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-extrabold">Learning & engagement</h2>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <button onClick={() => onNavigate("tasks")} className="text-left">
          <StatCard
            label="VLC Staff"
            value={stats.staffCount}
            icon={Users}
            tone="info"
            hint="Assigned to VLC"
          />
        </button>
        <button onClick={() => onNavigate("tasks")} className="text-left">
          <StatCard
            label="Assigned Tasks"
            value={stats.assignedTasks}
            icon={ListTodo}
            tone="neutral"
            hint="All VLC tasks"
          />
        </button>
        <button onClick={() => onNavigate("tasks")} className="text-left">
          <StatCard
            label="Pending Review"
            value={stats.pendingReview}
            icon={ClipboardCheck}
            tone="review"
            hint="Awaiting your decision"
          />
        </button>
        <button onClick={() => onNavigate("tasks")} className="text-left">
          <StatCard
            label="Completed"
            value={stats.completed}
            icon={CheckCircle2}
            tone="positive"
            hint="Marked Done"
          />
        </button>
        <button onClick={() => onNavigate("tasks")} className="text-left">
          <StatCard
            label="Overdue"
            value={stats.overdue}
            icon={AlertCircle}
            tone={stats.overdue ? "danger" : "positive"}
            hint="Past due date"
          />
        </button>
        <button onClick={() => onNavigate("reports")} className="text-left">
          <StatCard
            label="Reports Submitted"
            value={stats.reportsSubmitted}
            icon={FileText}
            tone="info"
            hint="By VLC Lead"
          />
        </button>
      </div>

      <SectionCard title="Quick Actions" icon={Plus}>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {actions.map((a) => (
            <button
              key={a.label}
              onClick={() => (a.view === "reports" ? onNewReport() : onNavigate(a.view))}
              className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/60 transition-colors text-left"
            >
              <a.icon className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm font-semibold text-foreground">{a.label}</span>
            </button>
          ))}
        </div>
      </SectionCard>

      <ProgrammeSummary onNavigate={onNavigate} />

      {stats.pendingReview > 0 && (
        <SectionCard title="Tasks awaiting your review" icon={ClipboardCheck}>
          <div className="space-y-2">
            {data.tasks
              .filter((t) => t.progression === "pending_review")
              .slice(0, 5)
              .map((t) => (
                <button
                  key={t.task_id}
                  onClick={() => onNavigate("tasks")}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Due:{" "}
                      {t.due_date
                        ? new Date(t.due_date + "T00:00:00").toLocaleDateString("en-GB")
                        : "—"}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 shrink-0">
                    Pending Review
                  </span>
                </button>
              ))}
          </div>
        </SectionCard>
      )}

      {stats.assignedTasks === 0 && stats.staffCount === 0 && (
        <SectionCard title="Getting started" icon={ListTodo}>
          <EmptyState
            message="No VLC staff or tasks found"
            hint="Staff appear here once assigned to the VLC department by the Super Admin."
          />
        </SectionCard>
      )}
    </div>
  );
}

/** Lightweight programme summary that loads the VLC programme workspace once. */
function ProgrammeSummary({ onNavigate }: { onNavigate: (v: VlcViewId) => void }) {
  const { ws } = useVlcProgrammeWorkspace(true);

  if (!ws) {
    return (
      <SectionCard title="Programme performance" icon={ClipboardList}>
        <p className="text-sm text-muted-foreground">Loading programme data…</p>
      </SectionCard>
    );
  }

  const acts = ws.activities.filter((a) => a.status !== "cancelled");
  const completed = acts.filter((a) => a.status === "completed").length;
  const delayed = acts.filter(isActivityDelayed).length;
  const outstanding = ws.deliverables.filter(
    (d) => d.status === "pending" || d.status === "submitted",
  ).length;

  return (
    <SectionCard
      title="Programme performance"
      description={`${ws.programmes.length} programmes · ${acts.length} activities`}
      icon={ClipboardList}
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button onClick={() => onNavigate("programmes")} className="text-left">
          <StatCard
            label="Programmes"
            value={ws.programmes.length}
            icon={ClipboardList}
            tone="info"
            hint="Open workspace"
          />
        </button>
        <button onClick={() => onNavigate("programmes")} className="text-left">
          <StatCard
            label="Completed"
            value={completed}
            icon={CheckCircle2}
            tone="positive"
            hint="Verified activities"
          />
        </button>
        <button onClick={() => onNavigate("programmes")} className="text-left">
          <StatCard
            label="Delayed"
            value={delayed}
            icon={AlertCircle}
            tone={delayed ? "danger" : "positive"}
            hint="Past deadline"
          />
        </button>
        <button onClick={() => onNavigate("programmes")} className="text-left">
          <StatCard
            label="Outstanding deliverables"
            value={outstanding}
            icon={ListTodo}
            tone={outstanding ? "pending" : "positive"}
            hint="Pending or submitted"
          />
        </button>
      </div>
    </SectionCard>
  );
}
