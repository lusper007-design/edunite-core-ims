import { StaffTask, ProgressionStage, TaskAttachment } from "./task-jira-export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Sparkles, Trash2, ExternalLink, CalendarRange, Paperclip } from "lucide-react";
import { useState, useEffect } from "react";
import { TaskDocumentUploader } from "./TaskDocumentUploader";

interface TaskModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editingTask: StaffTask | null;
  defaultProgression: ProgressionStage;
  onSave: (taskData: {
    title: string;
    description: string;
    progression: ProgressionStage;
    priority: "low" | "medium" | "high" | "urgent";
    start_date: string | null;
    due_date: string | null;
    jira_key: string | null;
    jira_issue_type: string;
    tags: string[];
    estimated_hours: number | null;
    attachments?: TaskAttachment[];
  }) => Promise<void>;
  onDelete?: (taskId: string) => void;
  saving: boolean;
}

export function TaskModal({
  isOpen,
  onOpenChange,
  editingTask,
  defaultProgression,
  onSave,
  onDelete,
  saving,
}: TaskModalProps) {
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formProgression, setFormProgression] = useState<ProgressionStage>("todo");
  const [formPriority, setFormPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [formStartDate, setFormStartDate] = useState("");
  const [formDueDate, setFormDueDate] = useState("");
  const [formJiraKey, setFormJiraKey] = useState("");
  const [formJiraType, setFormJiraType] = useState("Task");
  const [formTags, setFormTags] = useState("");
  const [formHours, setFormHours] = useState("");
  const [formAttachments, setFormAttachments] = useState<TaskAttachment[]>([]);
  const [dateError, setDateError] = useState("");

  useEffect(() => {
    if (editingTask) {
      setFormTitle(editingTask.title);
      setFormDescription(editingTask.description || "");
      setFormProgression(editingTask.progression);
      setFormPriority(editingTask.priority);
      setFormStartDate(editingTask.start_date || "");
      setFormDueDate(editingTask.due_date || "");
      setFormJiraKey(editingTask.jira_key || "");
      setFormJiraType(editingTask.jira_issue_type || "Task");
      setFormTags((editingTask.tags || []).join(", "));
      setFormHours(editingTask.estimated_hours ? String(editingTask.estimated_hours) : "");
      setFormAttachments(editingTask.attachments ?? []);
    } else {
      setFormTitle("");
      setFormDescription("");
      setFormProgression(defaultProgression);
      setFormPriority("medium");
      setFormStartDate("");
      setFormDueDate("");
      setFormJiraKey("");
      setFormJiraType("Task");
      setFormTags("");
      setFormHours("");
      setFormAttachments([]);
    }
    setDateError("");
  }, [editingTask, defaultProgression, isOpen]);

  const handleSubmit = async () => {
    if (!formTitle.trim()) return;
    if (formStartDate && formDueDate && formStartDate > formDueDate) {
      setDateError("Start date cannot be after the due date.");
      return;
    }
    setDateError("");
    const tagArray = formTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const hoursNum = formHours ? parseFloat(formHours) : null;

    await onSave({
      title: formTitle.trim(),
      description: formDescription.trim(),
      progression: formProgression,
      priority: formPriority,
      start_date: formStartDate || null,
      due_date: formDueDate || null,
      jira_key: formJiraKey.trim() || null,
      jira_issue_type: formJiraType,
      tags: tagArray,
      estimated_hours: isNaN(hoursNum as any) ? null : hoursNum,
      attachments: formAttachments,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="h-5 w-5 text-primary" />
            {editingTask ? "Edit Task" : "Create Progression Task"}
          </DialogTitle>
          <DialogDescription>
            Attach the task to a time period. Approaching and elapsed due dates raise reminders.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-1">
          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Task Title *
            </label>
            <Input
              placeholder="e.g. Conduct weekly learner verification"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="text-sm"
              autoFocus
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Description / Notes
            </label>
            <Textarea
              placeholder="Detailed objectives, deliverables or notes..."
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              rows={2}
              className="text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
                Progression Stage
              </label>
              <select
                value={formProgression}
                onChange={(e) => setFormProgression(e.target.value as ProgressionStage)}
                className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 text-foreground"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="pending_review">Pending Review</option>
              </select>
              <p className="text-[10px] text-muted-foreground mt-1">
                Only your assigned Lead can mark a task Done.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
                Priority
              </label>
              <select
                value={formPriority}
                onChange={(e) => setFormPriority(e.target.value as any)}
                className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 text-foreground"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          {/* Time-period attachment */}
          <div className="p-2.5 rounded-lg border border-primary/30 bg-primary/5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
              <CalendarRange className="h-3 w-3" />
              Time Period / Due Date
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-muted-foreground block mb-0.5">Start date</label>
                <Input
                  type="date"
                  value={formStartDate}
                  onChange={(e) => setFormStartDate(e.target.value)}
                  className="text-xs h-8 bg-background"
                />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground block mb-0.5">Due date *</label>
                <Input
                  type="date"
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="text-xs h-8 bg-background"
                />
              </div>
            </div>
            {dateError && <p className="text-[11px] text-destructive font-medium">{dateError}</p>}
            {!dateError && (
              <p className="text-[11px] text-muted-foreground">
                Reminders fire 2 days before the due date and again once it elapses.
              </p>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Est. Hours
            </label>
            <Input
              type="number"
              step="0.5"
              min="0"
              placeholder="e.g. 4.0"
              value={formHours}
              onChange={(e) => setFormHours(e.target.value)}
              className="text-sm"
            />
          </div>

          {/* Jira Integration */}
          <div className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-blue-300">
              <ExternalLink className="h-3 w-3" />
              Jira Upload & Sync Details
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="Jira Key (EDU-101)"
                value={formJiraKey}
                onChange={(e) => setFormJiraKey(e.target.value)}
                className="text-xs h-8 bg-background"
              />
              <select
                value={formJiraType}
                onChange={(e) => setFormJiraType(e.target.value)}
                className="text-xs h-8 rounded-md border border-input bg-background px-2 text-foreground"
              >
                <option value="Task">Task</option>
                <option value="Story">Story</option>
                <option value="Bug">Bug</option>
                <option value="Sub-task">Sub-task</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Tags (Comma-separated)
            </label>
            <Input
              placeholder="e.g. Sprint-1, Compliance, Field"
              value={formTags}
              onChange={(e) => setFormTags(e.target.value)}
              className="text-sm"
            />
          </div>

          {/* Document attachments — any size / any type except video */}
          <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
              <Paperclip className="h-3 w-3" />
              Documents &amp; Attachments
            </div>
            <p className="text-[11px] text-muted-foreground">
              Attach supporting documents — any type (PDF, DOC, XLS, images, archives…) up to 100
              MB. Video is not allowed.
            </p>
            <TaskDocumentUploader
              attachments={formAttachments}
              onAttachmentsChange={setFormAttachments}
              folder={editingTask ? `task-${editingTask.task_id}` : "task-draft"}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          {editingTask && !editingTask.assigned_to_staff_id && onDelete && (
            <Button
              variant="destructive"
              type="button"
              onClick={() => onDelete(editingTask.task_id)}
              className="mr-auto text-xs"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              Delete
            </Button>
          )}
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !formTitle.trim() || !formDueDate}
            className="bg-primary text-primary-foreground"
          >
            {saving ? "Saving..." : editingTask ? "Update" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
