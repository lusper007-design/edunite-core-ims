import { taskError } from "@/lib/task-write";
import { toast } from "sonner";
/**
 * StaffMyTasksTab — Interactive Kanban & Task Progression Board.
 * Features:
 * - Add tasks with progression: To Do, In Progress, Pending Review, Done
 * - HTML5 drag-and-drop between columns and reordering
 * - Every task is attached to a time period (start + due date); approaching
 *   and elapsed due dates raise reminders through the notification bell.
 * - Export to Jira CSV format & Jira JSON format for upload into Jira
 * - Quick filter, priority badges, tags, and inline task updates
 * - Works seamlessly with Supabase persistence and localStorage fallback
 */
import { useState, useEffect } from "react";
import { PageHeader } from "../ui-primitives";
import {
  ListTodo,
  Plus,
  Download,
  FileSpreadsheet,
  FileCode,
  CheckCircle2,
  RefreshCw,
  Search,
  Filter,
  AlarmClock,
  Clock4,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import {
  StaffTask,
  ProgressionStage,
  isOverdue,
  isApproaching,
  exportTasksToJiraCSV,
  exportTasksToJiraJSON,
} from "./task-jira-export";
import { TaskModal } from "./TaskModal";
import { SubmitTaskReportModal } from "./SubmitTaskReportModal";
import { useStaffTasks } from "./use-staff-tasks";
import { COLUMNS, TaskCard } from "./TaskCard";
import { supabase } from "@/integrations/supabase/client";

export function StaffMyTasksTab() {
  const { tasks, delegated, loading, loadTasks, saveTask, deleteTask, moveTask } = useStaffTasks();

  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  const [touchTask, setTouchTask] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ProgressionStage | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StaffTask | null>(null);
  const [defaultColumn, setDefaultColumn] = useState<ProgressionStage>("todo");
  const [saving, setSaving] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Completed-task report submission modal
  const [reportTask, setReportTask] = useState<StaffTask | null>(null);

  // ── Reconcile task status from the Team Lead's review of the linked report ──
  // When a staff member submits a task report (opr.submit) the task moves to
  // Pending Review. The Lead reviews the report (accept → 'reviewed', return →
  // 'changes_requested') in their inbox. Here we sync the task progression and
  // capture the Lead's feedback so it shows on the card — no manual refresh
  // needed. This is read-only against the reporting workspace RPC.
  useEffect(() => {
    if (tasks.length === 0) return;
    let active = true;
    (async () => {
      const linked = tasks.filter(
        (t) =>
          t.linked_report_id &&
          (t.progression === "pending_review" || t.progression === "in_progress"),
      );
      if (linked.length === 0) return;
      try {
        const { data, error } = await (supabase.rpc as any)("emis_reporting_workspace");
        if (error || !active) return;
        const reports = ((data as any)?.operationalReports ?? []) as Array<{
          id: string;
          status: string;
          feedback: string;
        }>;
        const byId = new Map(reports.map((r) => [r.id, r]));
        for (const t of linked) {
          const rep = byId.get(t.linked_report_id as string);
          if (!rep) continue;
          let nextProgression: ProgressionStage | null = null;
          if (rep.status === "reviewed") nextProgression = "done";
          else if (rep.status === "changes_requested") nextProgression = "in_progress";
          if (nextProgression && nextProgression !== t.progression) {
            // Update DB (done is allowed here because it's driven by the Lead's
            // review decision, not a self-completion by the staff member).
            await supabase
              .from("emis_staff_tasks" as any)
              .update({
                progression: nextProgression,
                completed_at: nextProgression === "done" ? new Date().toISOString() : null,
                review_feedback: rep.feedback ?? null,
                updated_at: new Date().toISOString(),
              })
              .eq("task_id", t.task_id);
          } else if (rep.feedback && rep.feedback !== t.review_feedback) {
            await supabase
              .from("emis_staff_tasks" as any)
              .update({ review_feedback: rep.feedback })
              .eq("task_id", t.task_id);
          }
        }
        if (active) void loadTasks();
      } catch {
        // reconcile is best-effort
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks.length]);

  const handleOpenCreate = (progression: ProgressionStage = "todo") => {
    setEditingTask(null);
    setDefaultColumn(progression);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (task: StaffTask) => {
    setEditingTask(task);
    setDefaultColumn(task.progression);
    setIsModalOpen(true);
  };

  const handleSave = async (data: any) => {
    setSaving(true);
    try {
      await saveTask(editingTask, data);
      setIsModalOpen(false);
    } catch (e) {
      toast.error(taskError(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (taskId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!confirm("Are you sure you want to remove this task?")) return;
    try {
      await deleteTask(taskId);
    } catch (e) {
      toast.error(taskError(e));
      return;
    }
    if (editingTask?.task_id === taskId) {
      setIsModalOpen(false);
    }
  };

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
    setDraggedTaskId(taskId);
  };

  const handleDragOver = (e: React.DragEvent, colId: ProgressionStage) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCol !== colId) setDragOverCol(colId);
  };

  const handleDragLeave = (e: React.DragEvent, colId: ProgressionStage) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    if (dragOverCol === colId) setDragOverCol(null);
  };

  const handleDrop = async (e: React.DragEvent, targetCol: ProgressionStage) => {
    e.preventDefault();
    setDragOverCol(null);
    const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
    setDraggedTaskId(null);
    if (taskId && taskId === draggedTaskId) void changeStage(taskId, targetCol);
  };

  const changeStage = async (taskId: string, targetCol: ProgressionStage) => {
    if (tasks.find((t) => t.task_id === taskId)?.progression === targetCol) return;
    try {
      await moveTask(taskId, targetCol);
    } catch (e) {
      toast.error(taskError(e));
    }
  };

  const showNotification = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 4500);
  };

  const filteredTasks = tasks.filter((t) => {
    if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inTitle = t.title.toLowerCase().includes(q);
      const inDesc = (t.description || "").toLowerCase().includes(q);
      const inJira = (t.jira_key || "").toLowerCase().includes(q);
      const inTags = t.tags.some((tag) => tag.toLowerCase().includes(q));
      if (!inTitle && !inDesc && !inJira && !inTags) return false;
    }
    return true;
  });

  const overdueTasks = tasks.filter((t) => t.progression !== "done" && isOverdue(t.due_date));
  const approachingTasks = tasks.filter(
    (t) => t.progression !== "done" && !isOverdue(t.due_date) && isApproaching(t.due_date),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="My Tasks"
          description="Drag a card or tap Start task. Your lead reviews completed work."
          icon={ListTodo}
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={() => handleOpenCreate("todo")}
            className="gap-2 bg-primary text-primary-foreground shadow-sm hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            Add Task
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2 border-border/80">
                <Download className="h-4 w-4 text-primary" />
                <span>Sync / Export to Jira</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="text-xs text-muted-foreground uppercase font-semibold">
                Jira Importer Formats
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => {
                  exportTasksToJiraCSV(tasks);
                  showNotification(
                    "Exported Jira CSV successfully. Ready for Jira CSV Issue Importer.",
                  );
                }}
                className="gap-2.5 py-2 cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <div className="flex flex-col">
                  <span className="font-medium text-sm">Export Jira CSV</span>
                  <span className="text-[11px] text-muted-foreground">
                    Standard CSV for Jira Issue Importer
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  exportTasksToJiraJSON(tasks);
                  showNotification(
                    "Exported Jira JSON format. Compatible with Jira External System Importer.",
                  );
                }}
                className="gap-2.5 py-2 cursor-pointer"
              >
                <FileCode className="h-4 w-4 text-blue-600" />
                <div className="flex flex-col">
                  <span className="font-medium text-sm">Export Jira JSON</span>
                  <span className="text-[11px] text-muted-foreground">
                    Direct JSON for System Importer
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="p-2 text-[11px] text-muted-foreground bg-muted/40 rounded mx-1">
                Tip: In Jira, go to <strong>Settings → System → External System Import</strong>,
                upload the file and map fields.
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="ghost"
            size="icon"
            onClick={loadTasks}
            title="Refresh tasks"
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {exportNotice && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{exportNotice}</span>
        </div>
      )}

      {delegated.length > 0 && (
        <details className="rounded-xl border bg-card p-3">
          <summary className="cursor-pointer font-semibold">
            Assigned by me ({delegated.length})
          </summary>
          <ul className="mt-2 divide-y">
            {delegated.map((t) => (
              <li key={t.task_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">{t.title}</span>
                <span className="shrink-0 font-semibold">
                  {COLUMNS.find((col) => col.id === t.progression)?.label}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl border border-border/80 bg-card/60 backdrop-blur-sm">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search tasks, Jira keys, tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Filter className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
          <span className="text-xs text-muted-foreground hidden sm:inline">Priority:</span>
          <div className="flex items-center gap-1">
            {["all", "urgent", "high", "medium", "low"].map((p) => (
              <button
                key={p}
                onClick={() => setPriorityFilter(p)}
                className={`text-xs px-2.5 py-1 rounded-md transition-colors capitalize ${
                  priorityFilter === p
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {(overdueTasks.length > 0 || approachingTasks.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 rounded-lg border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-sm">
          {overdueTasks.length > 0 && (
            <span className="flex items-center gap-1.5 font-medium">
              <AlarmClock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              {overdueTasks.length} overdue
            </span>
          )}
          {approachingTasks.length > 0 && (
            <span className="flex items-center gap-1.5 font-medium">
              <Clock4 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              {approachingTasks.length} due within 2 days
            </span>
          )}
          <span className="text-[11px] text-amber-700/80 dark:text-amber-300/70">
            Reminders are sent to your notification bell.
          </span>
        </div>
      )}

      {touchTask && (
        <div className="fixed inset-x-2 top-20 z-50 grid grid-cols-3 gap-1 rounded-xl border bg-card p-2 shadow-xl">
          {COLUMNS.filter((col) => col.id !== "done").map((col) => (
            <div
              key={col.id}
              data-touch-stage={col.id}
              className={`grid min-h-16 place-items-center rounded-lg border-t-4 bg-muted p-2 text-center text-sm font-semibold ${col.accentBorder}`}
            >
              {col.label}
            </div>
          ))}
        </div>
      )}
      {/* Kanban Board with 4 progression columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
        {COLUMNS.map((col) => {
          const colTasks = filteredTasks.filter((t) => t.progression === col.id);
          const isOver = dragOverCol === col.id;
          // Done is Lead-only: staff cannot drop into it.
          const dropDisabled = col.id === "done";
          const ColIcon = col.icon;

          return (
            <div
              key={col.id}
              data-task-stage={col.id}
              onDragOver={(e) => (dropDisabled ? undefined : handleDragOver(e, col.id))}
              onDragLeave={(e) => (dropDisabled ? undefined : handleDragLeave(e, col.id))}
              onDrop={(e) => (dropDisabled ? undefined : handleDrop(e, col.id))}
              className={`flex flex-col rounded-xl border bg-card/70 border-border/80 shadow-xs transition-all duration-150 min-h-36 lg:min-h-[460px] ${
                isOver ? "ring-2 ring-primary bg-primary/5 border-primary/50" : ""
              } ${dropDisabled ? "opacity-90" : ""} border-t-4 ${col.accentBorder}`}
            >
              <div className="p-3.5 border-b border-border/60 flex items-center justify-between bg-muted/20">
                <div className="flex items-center gap-2">
                  <ColIcon className={`h-4 w-4 ${col.color}`} />
                  <h3 className="font-semibold text-sm text-foreground">{col.label}</h3>
                  <Badge variant="outline" className={`text-xs px-2 py-0 ${col.badgeClass}`}>
                    {colTasks.length}
                  </Badge>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={() => handleOpenCreate(col.id)}
                  title={`Add task in ${col.label}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto max-h-[640px]">
                {colTasks.length === 0 ? (
                  <div
                    className={`h-28 border-2 border-dashed rounded-lg flex flex-col items-center justify-center p-3 text-center transition-colors ${
                      isOver
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/60 text-muted-foreground/70"
                    }`}
                  >
                    {dropDisabled ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 mb-1 text-emerald-500/70" />
                        <p className="text-xs">Completed by your Lead</p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs">Drag tasks here</p>
                        <button
                          onClick={() => handleOpenCreate(col.id)}
                          className="text-[11px] text-primary mt-1 hover:underline flex items-center gap-1"
                        >
                          <Plus className="h-3 w-3" /> or click to add
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  colTasks.map((task) => (
                    <TaskCard
                      key={task.task_id}
                      task={task}
                      isDragged={draggedTaskId === task.task_id}
                      onDragStart={handleDragStart}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverCol(null);
                      }}
                      onMove={changeStage}
                      onTouchDrag={(id, active) => setTouchTask(active ? id : null)}
                      onClick={() => handleOpenEdit(task)}
                      onDelete={handleDelete}
                      onSubmitReport={(t) => setReportTask(t)}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <TaskModal
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
        editingTask={editingTask}
        defaultProgression={defaultColumn}
        onSave={handleSave}
        onDelete={(id) => handleDelete(id)}
        saving={saving}
      />

      <SubmitTaskReportModal
        task={reportTask}
        isOpen={!!reportTask}
        onClose={() => setReportTask(null)}
        onSubmitted={() => void loadTasks()}
      />
    </div>
  );
}
