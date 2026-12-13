import { useIsMobile } from "@/hooks/use-mobile";
import { taskError } from "@/lib/task-write";
/**
 * VlcTeamTasks — VLC Lead task assignment, Kanban tracking, and review.
 *
 * Stages: To Do → In Progress → Pending Review → Done
 *
 * The VLC Lead can:
 *  - Assign tasks to authorized VLC staff.
 *  - Review submitted work (Pending Review).
 *  - Return tasks to In Progress with feedback.
 *  - Mark reviewed tasks Done.
 *  - Comment on tasks.
 *
 * Staff move their own tasks through To Do → In Progress → Pending Review;
 * only the VLC Lead can move a task to Done.
 *
 * Notifications fire on assignment, status changes, and comments via the
 * existing dispatchWorkflowNotificationFn.
 */
import { useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  EmptyState,
  SubTabs,
} from "../ui-primitives";
import {
  Plus,
  RefreshCw,
  MessageSquare,
  AlertCircle,
  Send,
  RotateCcw,
  CheckCircle2,
  Search,
  X,
} from "lucide-react";
import type { VlcWorkspaceData, VlcStaff, LeadTask } from "./vlcShared";
import type { VlcViewId } from "../vlc-apps";
import { AssignTaskModal } from "../vlc-lead/AssignTaskModal";
import { CommentDrawer } from "../vlc-lead/CommentDrawer";
import { COLUMNS, PRIORITY_STYLES, isOverdue, type ProgressionStage } from "../vlc-lead/types";

const STAGES: ProgressionStage[] = ["todo", "in_progress", "pending_review", "done"];

export function VlcTeamTasks({
  data,
  onNavigate,
  onRefresh,
  refreshing,
}: {
  data: VlcWorkspaceData;
  onNavigate: (v: VlcViewId) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [showAssign, setShowAssign] = useState(false);
  const [openTask, setOpenTask] = useState<LeadTask | null>(null);
  const [search, setSearch] = useState("");
  const [staffFilter, setStaffFilter] = useState("all");
  const mobile = useIsMobile();
  const [stageFilter, setStageFilter] = useState<ProgressionStage | null>(null);
  const [view, setView] = useState<"board" | "list">("board");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const staff = data.staff;
  const tasks = data.tasks;

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (staffFilter !== "all") {
        const assigned = t.assigned_to_staff_id ?? t.staff_id ?? "unassigned";
        if (assigned !== staffFilter) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const inTitle = t.title.toLowerCase().includes(q);
        const inDesc = (t.description || "").toLowerCase().includes(q);
        if (!inTitle && !inDesc) return false;
      }
      return true;
    });
  }, [tasks, staffFilter, search]);

  const byStage = useMemo(() => {
    const m: Record<ProgressionStage, LeadTask[]> = {
      todo: [],
      in_progress: [],
      pending_review: [],
      done: [],
    };
    for (const t of filtered) m[t.progression as ProgressionStage]?.push(t);
    return m;
  }, [filtered]);

  const staffName = useCallback(
    (id: string | null | undefined) => {
      if (!id) return "Unassigned";
      return staff.find((s) => s.staff_id === id)?.full_name ?? "Unassigned";
    },
    [staff],
  );

  /** Move a task to a new stage. Only the Lead can move to Done. */
  const moveTask = useCallback(
    async (task: LeadTask, target: ProgressionStage, feedback?: string) => {
      setErr(null);
      setBusy(true);
      try {
        const patch: Record<string, unknown> = {
          progression: target,
          updated_at: new Date().toISOString(),
        };
        if (target === "done") patch["completed_at"] = new Date().toISOString();
        if (target === "in_progress" && feedback?.trim()) {
          const comment = {
            id: `c-${Date.now()}`,
            author: "VLC Lead",
            authorStaffId: null,
            text: feedback.trim(),
            createdAt: new Date().toISOString(),
          };
          patch["comments"] = [...(task.comments ?? []), comment];
        }
        const { error } = await (supabase as any)
          .from("emis_staff_tasks")
          .update(patch)
          .eq("task_id", task.task_id)
          .select("task_id")
          .single();
        if (error) throw error;
        const recipient = task.assigned_to_staff_id ?? task.staff_id;
        if (recipient) {
          let msg = "";
          if (target === "done")
            msg = `Your task "${task.title.slice(0, 180)}" has been reviewed and marked Done.`;
          else if (target === "in_progress" && feedback)
            msg = `Your task "${task.title.slice(0, 180)}" requires corrections. View the Lead's feedback.`;
          else if (target === "pending_review")
            msg = `Your task "${task.title.slice(0, 180)}" is now in review.`;
          if (msg) {
            void import("../../staff-submission-notifications.functions")
              .then(({ dispatchWorkflowNotificationFn }) =>
                dispatchWorkflowNotificationFn({
                  data: { recipients: [recipient], type: "task_comment", message: msg },
                }),
              )
              .catch(() => {});
          }
        }
        onRefresh();
      } catch (e: any) {
        setErr(taskError(e));
      } finally {
        setBusy(false);
      }
    },
    [onRefresh],
  );

  const renderCard = (t: LeadTask) => (
    <TaskMiniCard
      key={t.task_id}
      task={t}
      staffName={staffName(t.assigned_to_staff_id ?? t.staff_id)}
      onOpen={() => setOpenTask(t)}
      onMove={(target, fb) => moveTask(t, target, fb)}
      busy={busy}
    />
  );
  const visibleTasks = stageFilter
    ? byStage[stageFilter]
    : [...byStage.pending_review, ...byStage.todo, ...byStage.in_progress, ...byStage.done];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Team Tasks
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Assign work to VLC staff. Review submissions and mark them done or return them for
            changes.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 sm:flex sm:w-auto gap-2">
          <SecondaryButton onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </SecondaryButton>
          <PrimaryButton icon={<Plus className="w-4 h-4" />} onClick={() => setShowAssign(true)}>
            Assign
          </PrimaryButton>
        </div>
      </div>

      {err && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-sm">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {err}
        </div>
      )}

      {staff.length === 0 ? (
        <SectionCard title="No VLC staff">
          <EmptyState
            message="No VLC staff found"
            hint="Staff appear here once assigned to the VLC department by the Super Admin."
          />
        </SectionCard>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full md:flex-1 md:min-w-[180px] md:max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                aria-label="Search tasks"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks…"
                className="w-full min-h-11 pl-8 pr-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by staff"
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="w-full md:w-auto max-w-full md:max-w-xs min-h-11 px-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
            >
              <option value="all">All staff</option>
              {staff.map((s) => (
                <option key={s.staff_id} value={s.staff_id}>
                  {s.full_name}
                </option>
              ))}
            </select>
            {!mobile && (
              <SubTabs
                tabs={[
                  { id: "board", label: "Board" },
                  { id: "list", label: "List" },
                ]}
                active={view}
                onChange={(t) => setView(t as "board" | "list")}
              />
            )}
          </div>

          {mobile ? (
            <div className="space-y-3">
              <div role="group" aria-label="Filter by status" className="grid grid-cols-2 gap-2">
                {COLUMNS.map(({ id, label, icon: Icon, color }) => (
                  <button
                    key={id}
                    aria-pressed={stageFilter === id}
                    onClick={() => setStageFilter(stageFilter === id ? null : id)}
                    className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-2 text-left text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary/10"
                  >
                    <Icon className={`size-4 shrink-0 ${color}`} />
                    {id === "pending_review" ? "Review" : label}
                    <span className="ml-auto">{byStage[id].length}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <h2 className="font-bold" aria-live="polite">
                  {stageFilter ? COLUMNS.find((c) => c.id === stageFilter)?.label : "All tasks"} (
                  {visibleTasks.length})
                </h2>
                {stageFilter && (
                  <button
                    className="min-h-11 text-sm font-semibold text-primary"
                    onClick={() => setStageFilter(null)}
                  >
                    Show all
                  </button>
                )}
              </div>
              {visibleTasks.length ? (
                visibleTasks.map(renderCard)
              ) : (
                <p className="text-muted-foreground text-sm">
                  {tasks.length
                    ? "No matching tasks. Try another filter."
                    : "No tasks yet. Tap Assign to give someone a task."}
                </p>
              )}
            </div>
          ) : view === "board" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {STAGES.map((stage) => {
                const col = COLUMNS.find((c) => c.id === stage)!;
                const items = byStage[stage];
                return (
                  <div
                    key={stage}
                    className={`rounded-xl border border-border bg-muted/20 flex flex-col min-h-[200px] border-t-4 ${col.accentBorder}`}
                  >
                    <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
                      <div className="flex items-center gap-1.5">
                        <col.icon className={`w-4 h-4 ${col.color}`} />
                        <span className="text-sm font-bold text-foreground">{col.label}</span>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {items.length}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-2 flex-1">
                      {items.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6">No tasks</p>
                      ) : (
                        items.map(renderCard)
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <SectionCard title="All VLC Tasks" icon={Plus}>
              {filtered.length === 0 ? (
                <EmptyState message="No tasks match your filters" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                        <th className="py-2 pr-3 font-semibold">Task</th>
                        <th className="py-2 pr-3 font-semibold">Assigned To</th>
                        <th className="py-2 pr-3 font-semibold">Priority</th>
                        <th className="py-2 pr-3 font-semibold">Due</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((t) => {
                        const col = COLUMNS.find((c) => c.id === t.progression);
                        const overdue = t.progression !== "done" && isOverdue(t.due_date);
                        return (
                          <tr key={t.task_id} className="border-b border-border/60">
                            <td className="py-2.5 pr-3">
                              <button
                                onClick={() => setOpenTask(t)}
                                className="font-semibold text-foreground hover:text-primary text-left"
                              >
                                {t.title}
                              </button>
                            </td>
                            <td className="py-2.5 pr-3 text-muted-foreground">
                              {staffName(t.assigned_to_staff_id ?? t.staff_id)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                  PRIORITY_STYLES[t.priority]?.className ?? ""
                                }`}
                              >
                                {PRIORITY_STYLES[t.priority]?.label ?? t.priority}
                              </span>
                            </td>
                            <td
                              className={`py-2.5 pr-3 ${overdue ? "text-rose-600 font-semibold" : "text-muted-foreground"}`}
                            >
                              {t.due_date
                                ? new Date(t.due_date + "T00:00:00").toLocaleDateString("en-GB")
                                : "—"}
                            </td>
                            <td className="py-2.5 pr-3">
                              <StatusBadge
                                status={col?.label ?? t.progression}
                                className="text-[11px] !px-2 !py-0.5"
                              />
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                onClick={() => setOpenTask(t)}
                                className="text-xs font-semibold text-primary hover:underline"
                              >
                                Open
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}

      {showAssign && (
        <AssignTaskModal
          staff={staff}
          onClose={() => setShowAssign(false)}
          onSaved={() => {
            setShowAssign(false);
            onRefresh();
          }}
        />
      )}

      {openTask && (
        <CommentDrawer
          task={openTask}
          staff={staff}
          onClose={() => setOpenTask(null)}
          onSaved={() => {
            onRefresh();
            // refresh the open task reference after a comment save
            void supabase
              .from("emis_staff_tasks")
              .select("*")
              .eq("task_id", openTask.task_id)
              .maybeSingle()
              .then(({ data }) => {
                if (data) setOpenTask({ ...openTask, comments: (data as any).comments ?? [] });
              });
          }}
        />
      )}
    </div>
  );
}

/* ── Mini card for the Kanban board ──────────────────────────────────────── */

function TaskMiniCard({
  task,
  staffName,
  onOpen,
  onMove,
  busy,
}: {
  task: LeadTask;
  staffName: string;
  onOpen: () => void;
  onMove: (target: ProgressionStage, feedback?: string) => void;
  busy: boolean;
}) {
  const [showReturn, setShowReturn] = useState(false);
  const [feedback, setFeedback] = useState("");
  const overdue = task.progression !== "done" && isOverdue(task.due_date);
  const col = COLUMNS.find((c) => c.id === task.progression)!;

  return (
    <div className="p-3 [overflow-wrap:anywhere] rounded-lg border border-border/80 bg-card hover:border-primary/40 transition-colors">
      <div className={`mb-1 flex items-center gap-1 text-xs font-bold md:hidden ${col.color}`}>
        <col.icon className="size-4" />
        {col.label}
      </div>
      <button onClick={onOpen} className="block w-full text-left">
        <p className="text-sm font-semibold text-foreground line-clamp-2">{task.title}</p>
      </button>
      <p className="text-sm text-muted-foreground mt-1">Assigned to {staffName}</p>
      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
        <span
          className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
            PRIORITY_STYLES[task.priority]?.className ?? ""
          }`}
        >
          {PRIORITY_STYLES[task.priority]?.label ?? task.priority}
        </span>
        {task.due_date && (
          <span
            className={`text-xs ${overdue ? "text-rose-600 font-semibold" : "text-muted-foreground"}`}
          >
            {overdue ? "Overdue" : "Due"}{" "}
            {new Date(task.due_date + "T00:00:00").toLocaleDateString("en-GB")}
          </span>
        )}
      </div>

      {/* Lead review actions on Pending Review */}
      {task.progression === "pending_review" && (
        <div className="mt-2 pt-2 border-t border-border/60 space-y-1.5">
          {!showReturn ? (
            <div className="flex gap-1.5">
              <button
                disabled={busy}
                onClick={() => onMove("done")}
                className="flex-1 min-h-11 text-sm font-semibold px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-1"
              >
                <CheckCircle2 className="w-3 h-3" /> Done
              </button>
              <button
                disabled={busy}
                onClick={() => setShowReturn(true)}
                className="flex-1 min-h-11 text-sm font-semibold px-2 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Return
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                rows={2}
                placeholder="What needs correcting?"
                className="w-full text-xs rounded border border-input bg-background px-2 py-1 resize-none focus:ring-2 focus:ring-primary focus:outline-none"
              />
              <div className="flex gap-1.5">
                <button
                  disabled={busy || !feedback.trim()}
                  onClick={() => {
                    onMove("in_progress", feedback);
                    setShowReturn(false);
                    setFeedback("");
                  }}
                  className="flex-1 min-h-11 text-sm font-semibold px-2 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  <Send className="w-3 h-3" /> Send
                </button>
                <button
                  aria-label="Cancel return"
                  onClick={() => setShowReturn(false)}
                  className="min-h-11 text-sm px-2 py-1 rounded border border-border text-muted-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        onClick={onOpen}
        className="mt-2 pt-2 border-t border-border/60 w-full min-h-11 text-sm font-semibold text-primary hover:underline flex items-center justify-center gap-1"
      >
        <MessageSquare className="size-4" /> Comments ({task.comments?.length ?? 0})
      </button>
    </div>
  );
}
