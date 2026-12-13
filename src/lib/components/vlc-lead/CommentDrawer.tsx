import { taskError } from "@/lib/task-write";
/**
 * CommentDrawer — VLC Lead views a task and posts comments on it.
 */
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../../ims-context";
import { StatusBadge, EmptyState, PrimaryButton } from "../ui-primitives";
import { MessageSquare, Send, AlertCircle, RefreshCw, Paperclip } from "lucide-react";
import {
  COLUMNS,
  PRIORITY_STYLES,
  isOverdue,
  type LeadTask,
  type TaskComment,
  type VlcStaff,
} from "./types";

export function CommentDrawer({
  task,
  staff,
  onClose,
  onSaved,
}: {
  task: LeadTask;
  staff: VlcStaff[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { currentUser } = useIMS();
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [localComments, setLocalComments] = useState<TaskComment[]>(task.comments ?? []);

  useEffect(() => setLocalComments(task.comments ?? []), [task.comments]);
  const assignedStaff = staff.find(
    (s) => s.staff_id === (task.assigned_to_staff_id ?? task.staff_id),
  );

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPosting(true);
    setErr(null);
    const actorName = currentUser.name || "Team Lead";
    const actorStaffId = currentUser.employeeId || null;
    try {
      const newComment: TaskComment = {
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: actorName,
        authorStaffId: actorStaffId,
        text: text.trim(),
        createdAt: new Date().toISOString(),
      };
      const nextComments = [...localComments, newComment];
      const { error: upErr } = await (supabase as any)
        .from("emis_staff_tasks")
        .update({ comments: nextComments, updated_at: new Date().toISOString() })
        .eq("task_id", task.task_id)
        .select("task_id")
        .single();
      if (upErr) throw upErr;
      setLocalComments(nextComments);
      setText("");
      if (task.assigned_to_staff_id) {
        void import("../../staff-submission-notifications.functions")
          .then(({ dispatchWorkflowNotificationFn }) =>
            dispatchWorkflowNotificationFn({
              data: {
                recipients: [task.assigned_to_staff_id!],
                type: "task_comment",
                message: `${actorName} commented on task "${task.title.slice(0, 180)}".`,
              },
            }),
          )
          .catch(() => {});
      }
      onSaved();
    } catch (e: any) {
      setErr(taskError(e));
    } finally {
      setPosting(false);
    }
  };

  const col = COLUMNS.find((c) => c.id === task.progression);
  const overdue = task.progression !== "done" && isOverdue(task.due_date);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Task and comments"
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm"
    >
      <div className="w-full max-w-md bg-card border-l border-border shadow-2xl h-dvh overflow-hidden flex flex-col [overflow-wrap:anywhere]">
        <div className="flex items-center justify-between shrink-0 px-4 py-2 border-b border-border">
          <h3 className="font-bold text-base text-foreground flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-primary" /> Task & Comments
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="size-11 shrink-0 text-muted-foreground hover:text-foreground text-xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="px-4 py-4 border-b border-border space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-foreground">{task.title}</h4>
              <StatusBadge
                status={col?.label ?? task.progression}
                className="text-[11px] !px-2 !py-0.5"
              />
            </div>
            {task.description && (
              <p className="text-[13px] text-muted-foreground whitespace-pre-wrap">
                {task.description}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 text-sm [&>div:nth-child(-n+2)]:col-span-2">
              <div>
                <span className="text-muted-foreground">Assigned to: </span>
                <span className="font-semibold text-foreground">
                  {assignedStaff?.full_name ?? "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Priority: </span>
                <span className="font-semibold text-foreground">
                  {PRIORITY_STYLES[task.priority]?.label ?? task.priority}
                </span>
              </div>
              {task.start_date && (
                <div>
                  <span className="text-muted-foreground">Starts: </span>
                  <span className="text-foreground">
                    {new Date(task.start_date + "T00:00:00").toLocaleDateString("en-GB")}
                  </span>
                </div>
              )}
              {task.due_date && (
                <div>
                  <span className="text-muted-foreground">Due: </span>
                  <span className={overdue ? "text-rose-600 font-semibold" : "text-foreground"}>
                    {new Date(task.due_date + "T00:00:00").toLocaleDateString("en-GB")}
                  </span>
                </div>
              )}
            </div>
            {task.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {task.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
            {task.attachments && task.attachments.length > 0 && (
              <div className="text-[12px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <Paperclip className="h-3.5 w-3.5" /> {task.attachments.length} document
                attachment(s)
              </div>
            )}
          </div>

          <div className="px-4 py-4 space-y-3">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Comments ({localComments.length})
            </div>
            {localComments.length === 0 ? (
              <EmptyState message="No comments yet" hint="Add the first comment below." />
            ) : (
              localComments
                .slice()
                .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
                .map((c) => (
                  <div key={c.id} className="flex gap-2.5">
                    <div className="h-7 w-7 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-semibold shrink-0">
                      {c.author.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-foreground">
                          {c.author}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(c.createdAt).toLocaleString("en-GB", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </span>
                      </div>
                      <p className="text-[13px] text-foreground whitespace-pre-wrap mt-0.5">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
        <div className="shrink-0 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-border">
          {err && (
            <div className="text-[12px] text-destructive mb-2 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" /> {err}
            </div>
          )}
          <form onSubmit={post} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              aria-label="Comment"
              placeholder="Write a comment…"
              className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
            <PrimaryButton
              type="submit"
              disabled={posting || !text.trim()}
              icon={
                posting ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )
              }
              size="sm"
            >
              {posting ? "Posting…" : "Post"}
            </PrimaryButton>
          </form>
        </div>
      </div>
    </div>
  );
}
