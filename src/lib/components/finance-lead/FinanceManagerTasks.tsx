import { taskRecipient, taskError } from "@/lib/task-write";
/**
 * FinanceManagerTasks — CFO assigns tasks to the Finance Manager and reviews
 * completion. Stages: To Do → In Progress → Pending Review → Done.
 *
 * The CFO can assign, comment, and mark Done (authorized reviewer). The
 * Finance Manager receives assigned tasks and moves them through To Do →
 * In Progress → Pending Review. Updates reflect in both workspaces.
 */
import { useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  EmptyState,
  Field,
} from "../ui-primitives";
import {
  Plus,
  RefreshCw,
  AlertCircle,
  Send,
  CheckCircle2,
  RotateCcw,
  X,
  Search,
} from "lucide-react";
import type { FinanceWorkspaceData, FinanceStaff, FinanceTask } from "./FinanceShared";
import type { FinanceViewId } from "../finance-apps";
import { fmtDate, inputCls, todayISO } from "./FinanceShared";

const STAGES = ["todo", "in_progress", "pending_review", "done"] as const;
const STAGE_LABELS: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  pending_review: "Pending Review",
  done: "Done",
};

export function FinanceManagerTasks({
  data,
  onNavigate,
  onRefresh,
  refreshing,
}: {
  data: FinanceWorkspaceData;
  onNavigate: (v: FinanceViewId) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [showAssign, setShowAssign] = useState(false);
  const [openTask, setOpenTask] = useState<FinanceTask | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const managers = data.financeManagers;

  const filtered = useMemo(() => {
    return data.tasks.filter((t) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!t.title.toLowerCase().includes(q) && !(t.description ?? "").toLowerCase().includes(q))
          return false;
      }
      return true;
    });
  }, [data.tasks, search]);

  const byStage = useMemo(() => {
    const m: Record<string, FinanceTask[]> = {
      todo: [],
      in_progress: [],
      pending_review: [],
      done: [],
    };
    for (const t of filtered) m[t.progression]?.push(t);
    return m;
  }, [filtered]);

  const moveTask = useCallback(
    async (task: FinanceTask, target: (typeof STAGES)[number], feedback?: string) => {
      setErr(null);
      setMsg(null);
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
            author: "Finance Lead (CFO)",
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
          let nmsg = "";
          if (target === "done")
            nmsg = `Task "${task.title.slice(0, 140)}" reviewed and marked Done by the CFO.`;
          else if (target === "in_progress" && feedback)
            nmsg = `Task "${task.title.slice(0, 140)}" returned for correction. ${feedback.trim().slice(0, 140)}`;
          if (nmsg) {
            void import("../../staff-submission-notifications.functions")
              .then(({ dispatchWorkflowNotificationFn }) =>
                dispatchWorkflowNotificationFn({
                  data: { recipients: [recipient], type: "task_comment", message: nmsg },
                }),
              )
              .catch(() => {});
          }
        }
        setMsg(`Task "${task.title}" updated to ${STAGE_LABELS[target]}.`);
        setOpenTask(null);
        onRefresh();
      } catch (e: any) {
        setErr(taskError(e));
      } finally {
        setBusy(false);
      }
    },
    [onRefresh],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Finance Manager Tasks
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Assign work to the Finance Manager and review completion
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

      {managers.length === 0 ? (
        <SectionCard title="No Finance Manager available">
          <EmptyState
            message="No Finance Manager is configured"
            hint="The Super Admin must assign staff to the Finance department before you can assign tasks."
          />
        </SectionCard>
      ) : (
        <>
          <div className="relative max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {STAGES.map((stage) => {
              const stageTasks = byStage[stage] ?? [];
              return (
                <div
                  key={stage}
                  className="rounded-xl border border-border bg-muted/20 flex flex-col min-h-[200px] border-t-4 border-t-primary/40"
                >
                  <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
                    <span className="text-sm font-bold text-foreground">{STAGE_LABELS[stage]}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                      {stageTasks.length}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-2 flex-1">
                    {stageTasks.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No tasks</p>
                    ) : (
                      stageTasks.map((t) => (
                        <TaskMiniCard
                          key={t.task_id}
                          task={t}
                          onOpen={() => setOpenTask(t)}
                          onMove={(tgt, fb) => moveTask(t, tgt, fb)}
                          busy={busy}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {showAssign && (
        <AssignTaskModal
          managers={managers}
          onClose={() => setShowAssign(false)}
          onSaved={() => {
            setShowAssign(false);
            onRefresh();
          }}
        />
      )}

      {openTask && (
        <TaskDetail
          task={openTask}
          onClose={() => setOpenTask(null)}
          onMove={(tgt, fb) => moveTask(openTask, tgt, fb)}
          busy={busy}
        />
      )}
    </div>
  );
}

function TaskMiniCard({
  task,
  onOpen,
  onMove,
  busy,
}: {
  task: FinanceTask;
  onOpen: () => void;
  onMove: (target: (typeof STAGES)[number], feedback?: string) => void;
  busy: boolean;
}) {
  const [showReturn, setShowReturn] = useState(false);
  const [feedback, setFeedback] = useState("");
  return (
    <div className="p-2.5 rounded-lg border border-border/80 bg-card hover:border-primary/40 transition-colors">
      <button onClick={onOpen} className="block w-full text-left">
        <p className="text-sm font-semibold text-foreground line-clamp-2">{task.title}</p>
      </button>
      <p className="text-[11px] text-muted-foreground mt-1 truncate">
        {task.assigned_to_name ?? "Unassigned"}
      </p>
      {task.due_date && (
        <p className="text-[10px] text-muted-foreground mt-0.5">Due {fmtDate(task.due_date)}</p>
      )}
      {task.progression === "pending_review" && (
        <div className="mt-2 pt-2 border-t border-border/60 space-y-1.5">
          {!showReturn ? (
            <div className="flex gap-1.5">
              <button
                disabled={busy}
                onClick={() => onMove("done")}
                className="flex-1 text-[11px] font-semibold px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-1"
              >
                <CheckCircle2 className="w-3 h-3" /> Done
              </button>
              <button
                disabled={busy}
                onClick={() => setShowReturn(true)}
                className="flex-1 text-[11px] font-semibold px-2 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 flex items-center justify-center gap-1"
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
                  className="flex-1 text-[11px] font-semibold px-2 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  <Send className="w-3 h-3" /> Send
                </button>
                <button
                  onClick={() => setShowReturn(false)}
                  className="text-[11px] px-2 py-1 rounded border border-border text-muted-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AssignTaskModal({
  managers,
  onClose,
  onSaved,
}: {
  managers: FinanceStaff[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState(managers[0]?.staff_id ?? "");
  const [priority, setPriority] = useState("Normal");
  const [startDate, setStartDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const assign = async () => {
    setErr(null);
    if (!title.trim() || !assignedTo) {
      setErr("Title and Finance Manager are required.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await (supabase as any).from("emis_staff_tasks").insert({
        title: title.trim(),
        description: description.trim(),
        progression: "todo",
        priority,
        start_date: startDate || null,
        due_date: dueDate || null,
        ...taskRecipient(managers.find((m) => m.staff_id === assignedTo)),
        comments: [],
      });
      if (error) throw error;

      void import("../../staff-submission-notifications.functions")
        .then(({ dispatchWorkflowNotificationFn }) =>
          dispatchWorkflowNotificationFn({
            data: {
              recipients: [assignedTo],
              type: "task_assigned",
              message: `New task "${title.trim().slice(0, 140)}" assigned to you by the CFO.`,
            },
          }),
        )
        .catch(() => {});

      onSaved();
    } catch (e: any) {
      setErr(taskError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Assign task"
      className="fixed inset-0 z-50 flex items-start overflow-y-auto justify-center bg-black/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="font-bold text-foreground">Assign Task to Finance Manager</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="size-11 shrink-0 grid place-items-center text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <Field label="Task Title" required>
            <input
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Prepare Q4 reconciliation"
            />
          </Field>
          <Field label="Description">
            <textarea
              className={`${inputCls} min-h-[70px] resize-none`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What the Finance Manager should do"
            />
          </Field>
          <Field label="Assigned Finance Manager" required>
            <select
              className={inputCls}
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
            >
              {managers.map((m) => (
                <option key={m.staff_id} value={m.staff_id}>
                  {m.full_name} — {m.position}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 [&>*]:min-w-0">
            <Field label="Priority">
              <select
                className={inputCls}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                <option>Low</option>
                <option>Normal</option>
                <option>High</option>
                <option>Urgent</option>
              </select>
            </Field>
            <Field label="Start Date">
              <input
                type="date"
                className={inputCls}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </Field>
            <Field label="Due Date">
              <input
                type="date"
                className={inputCls}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
          </div>
          {err && (
            <div className="flex items-center gap-1.5 text-sm text-destructive">
              <AlertCircle className="h-4 w-4" /> {err}
            </div>
          )}
          <div className="flex gap-2 justify-end pt-2 border-t border-border">
            <SecondaryButton onClick={onClose} disabled={busy}>
              Cancel
            </SecondaryButton>
            <PrimaryButton onClick={assign} disabled={busy} icon={<Plus className="w-4 h-4" />}>
              {busy ? "Assigning…" : "Assign"}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function TaskDetail({
  task,
  onClose,
  onMove,
  busy,
}: {
  task: FinanceTask;
  onClose: () => void;
  onMove: (target: (typeof STAGES)[number], feedback?: string) => void;
  busy: boolean;
}) {
  const [feedback, setFeedback] = useState("");
  const comments = Array.isArray(task.comments) ? task.comments : [];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="min-w-0">
            <h3 className="font-bold text-foreground truncate">{task.title}</h3>
            <p className="text-xs text-muted-foreground">{STAGE_LABELS[task.progression]}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Assigned To
              </p>
              <p className="text-foreground mt-0.5">{task.assigned_to_name ?? "—"}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Priority</p>
              <p className="text-foreground mt-0.5">{task.priority}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Start</p>
              <p className="text-foreground mt-0.5">{fmtDate(task.start_date)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Due</p>
              <p className="text-foreground mt-0.5">{fmtDate(task.due_date)}</p>
            </div>
          </div>
          {task.description && (
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Description
              </p>
              <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">
                {task.description}
              </p>
            </div>
          )}
          {comments.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Comments</p>
              <ol className="space-y-1.5 text-sm">
                {comments.map((c: any, i: number) => (
                  <li key={i} className="rounded-lg border border-border/60 p-2.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{c.author ?? "—"}</span>
                      <span>{fmtDate(c.createdAt ?? c.at)}</span>
                    </div>
                    <p className="text-xs mt-0.5 text-foreground">{c.text ?? c.message}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {task.review_feedback && (
            <div className="rounded-lg bg-muted/40 p-3 text-sm">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Review Feedback
              </p>
              <p className="text-foreground mt-0.5 whitespace-pre-wrap">{task.review_feedback}</p>
            </div>
          )}
          {task.progression === "pending_review" && (
            <div className="space-y-2 border-t border-border pt-3">
              <Field label="Return comment (required to return)">
                <textarea
                  className={`${inputCls} min-h-[60px] resize-none`}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="What needs correcting?"
                />
              </Field>
              <div className="flex gap-2 justify-end">
                <SecondaryButton
                  onClick={() => onMove("in_progress", feedback)}
                  disabled={busy || !feedback.trim()}
                  icon={<RotateCcw className="w-4 h-4" />}
                >
                  Return for Correction
                </SecondaryButton>
                <PrimaryButton
                  onClick={() => onMove("done")}
                  disabled={busy}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                >
                  Mark Done
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
