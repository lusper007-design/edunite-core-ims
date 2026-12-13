import React from "react";
import {
  StaffTask,
  ProgressionStage,
  isOverdue,
  isApproaching,
  daysUntilDue,
} from "./task-jira-export";
import {
  GripVertical,
  Calendar,
  CalendarRange,
  Tag,
  Trash2,
  Clock,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  AlarmClock,
  Paperclip,
  Send,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const COLUMNS: {
  id: ProgressionStage;
  label: string;
  color: string;
  badgeClass: string;
  accentBorder: string;
  icon: typeof Clock;
}[] = [
  {
    id: "todo",
    label: "To Do",
    color: "text-amber-700 dark:text-amber-400",
    badgeClass:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800",
    accentBorder: "border-t-amber-500",
    icon: Clock,
  },
  {
    id: "in_progress",
    label: "In Progress",
    color: "text-blue-700 dark:text-blue-400",
    badgeClass:
      "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300 dark:border-blue-800",
    accentBorder: "border-t-blue-500",
    icon: RefreshCw,
  },
  {
    id: "pending_review",
    label: "Pending Review",
    color: "text-purple-700 dark:text-purple-400",
    badgeClass:
      "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300 dark:border-purple-800",
    accentBorder: "border-t-purple-500",
    icon: AlertCircle,
  },
  {
    id: "done",
    label: "Done",
    color: "text-emerald-700 dark:text-emerald-400",
    badgeClass:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
    accentBorder: "border-t-emerald-500",
    icon: CheckCircle2,
  },
];

export const PRIORITY_STYLES: Record<string, { label: string; className: string }> = {
  low: {
    label: "Low",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  medium: {
    label: "Medium",
    className: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  },
  high: {
    label: "High",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  urgent: {
    label: "Urgent",
    className: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-semibold",
  },
};

interface TaskCardProps {
  task: StaffTask;
  isDragged: boolean;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
  onMove: (id: string, stage: ProgressionStage) => void;
  onTouchDrag: (id: string, active: boolean) => void;
  onClick: () => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  /** Open the completed-task report form for this task. */
  onSubmitReport?: (task: StaffTask) => void;
}

export function TaskCard({
  task,
  isDragged,
  onDragStart,
  onDragEnd,
  onMove,
  onTouchDrag,
  onClick,
  onDelete,
  onSubmitReport,
}: TaskCardProps) {
  const overdue = task.progression !== "done" && isOverdue(task.due_date);
  const approaching = task.progression !== "done" && isApproaching(task.due_date);
  const days = daysUntilDue(task.due_date);

  return (
    <div
      draggable={task.progression !== "done"}
      onDragEnd={onDragEnd}
      onDragStart={(e) => onDragStart(e, task.task_id)}
      onClick={onClick}
      className={`group relative p-3 rounded-lg border border-border/80 bg-card hover:border-primary/50 hover:shadow-md cursor-grab active:cursor-grabbing transition-all ${
        isDragged ? "opacity-40 scale-[0.98]" : ""
      }`}
    >
      {/* Due-alert strip */}
      {(overdue || approaching) && (
        <div
          className={`absolute -top-px left-2 right-2 h-0.5 rounded-full ${
            overdue ? "bg-rose-500" : "bg-amber-500"
          }`}
        />
      )}

      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          {task.progression !== "done" && (
            <span
              title="Drag to move"
              className="grid size-10 -ml-2 shrink-0 touch-none select-none place-items-center text-muted-foreground md:size-7"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse") return;
                e.currentTarget.setPointerCapture(e.pointerId);
                onTouchDrag(task.task_id, true);
              }}
              onLostPointerCapture={() => onTouchDrag(task.task_id, false)}
              onPointerUp={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const stage = document
                  .elementFromPoint(e.clientX, e.clientY)
                  ?.closest<HTMLElement>("[data-touch-stage]")?.dataset["touchStage"];
                if (stage === "todo" || stage === "in_progress" || stage === "pending_review")
                  onMove(task.task_id, stage);
                onTouchDrag(task.task_id, false);
              }}
            >
              <GripVertical className="size-5" />
            </span>
          )}
          {task.jira_key ? (
            <Badge
              variant="outline"
              className="text-[10px] font-mono px-1.5 py-0 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200"
            >
              {task.jira_key}
            </Badge>
          ) : (
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
              {task.jira_issue_type || "Task"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
              PRIORITY_STYLES[task.priority]?.className ?? ""
            }`}
          >
            {PRIORITY_STYLES[task.priority]?.label ?? task.priority}
          </span>
          {!task.assigned_to_staff_id && (
            <button
              onClick={(e) => onDelete(task.task_id, e)}
              className="opacity-0 group-hover:opacity-100 h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-rose-600 transition-opacity"
              title="Delete task"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <h4 className="text-sm font-semibold text-foreground line-clamp-2 mb-1 group-hover:text-primary transition-colors">
        {task.title}
      </h4>

      {task.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mb-2 font-normal">
          {task.description}
        </p>
      )}

      {task.tags && task.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {task.tags.map((tag) => (
            <span
              key={tag}
              className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground flex items-center gap-0.5"
            >
              <Tag className="h-2.5 w-2.5" />
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Review feedback returned by the Team Lead on the linked report */}
      {task.review_feedback && (
        <div className="mb-2 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-1.5">
          <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wide">
            Lead feedback
          </p>
          <p className="text-[11px] text-foreground whitespace-pre-wrap line-clamp-3">
            {task.review_feedback}
          </p>
        </div>
      )}

      {task.progression === "todo" && (
        <button
          className="mb-2 min-h-11 w-full rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground"
          onClick={(e) => {
            e.stopPropagation();
            onMove(task.task_id, "in_progress");
          }}
        >
          Start task
        </button>
      )}
      {/* Submit / review-status action */}
      {task.progression !== "done" && (
        <div className="mb-2">
          {task.linked_report_id && task.progression === "pending_review" ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
              <AlertCircle className="h-3 w-3" /> Submitted for review
            </span>
          ) : (
            onSubmitReport && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSubmitReport(task);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                title="Report completed work to your Team Lead"
              >
                <Send className="h-3 w-3" /> Submit Task Report
              </button>
            )
          )}
        </div>
      )}

      {/* Time-period footer */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1.5 border-t border-border/40">
        <div className="flex items-center gap-1.5 min-w-0">
          {task.start_date && (
            <span
              className="flex items-center gap-0.5 text-muted-foreground/70"
              title={`Starts ${task.start_date}`}
            >
              <CalendarRange className="h-3 w-3" />
              {new Date(task.start_date + "T00:00:00").toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
              })}
            </span>
          )}
          {task.start_date && task.due_date && <span className="text-muted-foreground/40">→</span>}
          {task.due_date ? (
            <span
              className={`flex items-center gap-0.5 ${
                overdue
                  ? "text-rose-600 dark:text-rose-400 font-semibold"
                  : approaching
                    ? "text-amber-600 dark:text-amber-400 font-medium"
                    : ""
              }`}
              title={
                overdue
                  ? "Overdue — reminder sent"
                  : approaching
                    ? "Due soon — reminder sent"
                    : "Due date"
              }
            >
              {overdue ? <AlarmClock className="h-3 w-3" /> : <Calendar className="h-3 w-3" />}
              {new Date(task.due_date + "T00:00:00").toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
              })}
            </span>
          ) : (
            <span className="text-[10px] text-muted-foreground/60">No due date</span>
          )}
          {task.attachments && task.attachments.length > 0 && (
            <span
              className="flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400"
              title={`${task.attachments.length} document attachment(s)`}
            >
              <Paperclip className="h-3 w-3" />
              {task.attachments.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {task.estimated_hours && (
            <span className="text-[10px] font-mono bg-muted/60 px-1.5 py-0.5 rounded">
              {task.estimated_hours}h
            </span>
          )}
          {task.progression !== "done" && days !== null && (
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                overdue
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                  : approaching
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    : "text-muted-foreground/70"
              }`}
            >
              {overdue ? `${Math.abs(days!)}d late` : days === 0 ? "Today" : `${days}d left`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
