import { useTaskRecipients } from "../useTaskRecipients";
/**
 * AssignTaskModal — VLC Lead assigns a new task to a VLC staff member.
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../../ims-context";
import { Field, PrimaryButton, SecondaryButton } from "../ui-primitives";
import { Plus, Send, AlertCircle, RefreshCw } from "lucide-react";
import { taskRecipient } from "../../task-write";
import { COLUMNS, type VlcStaff, type ProgressionStage } from "./types";

export function AssignTaskModal({
  staff: team,
  onClose,
  onSaved,
}: {
  staff: VlcStaff[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const staff = team.filter(useTaskRecipients());
  const { currentUser } = useIMS();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [progression, setProgression] = useState<ProgressionStage>("todo");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [tags, setTags] = useState("");
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("Task title is required.");
    if (!assignedTo) return setErr("Please select a staff member to assign this task to.");
    setErr(null);
    setSaving(true);
    try {
      const assigned = staff.find((s) => s.staff_id === assignedTo);
      // Scope the task to the assignee's real department code (e.g. "VLCD"),
      // not the generic "VLC" label: the task access policy requires the task's
      // department to match the assignee's own department.
      const { error: insErr } = await (supabase as any).from("emis_staff_tasks").insert({
        title: title.trim(),
        description: description.trim(),
        // The task belongs to the assignee's own department: the task access
        // policy rejects a task whose department differs from the recipient's.
        ...taskRecipient(assigned),
        // New assignments always start in To Do. Only the assignee moves work
        // forward, and only a reviewer can mark it Done.
        progression: "todo",
        priority,
        start_date: startDate || null,
        due_date: dueDate || null,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        estimated_hours: hours ? Number(hours) : null,
        position: 0,
        reminder_state: {},
        attachments: [],
      });
      if (insErr) throw insErr;
      if (assigned) {
        const actorName = currentUser.name || "Team Lead";
        void import("../../staff-submission-notifications.functions")
          .then(({ dispatchWorkflowNotificationFn }) =>
            dispatchWorkflowNotificationFn({
              data: {
                recipients: [assignedTo],
                type: "task_assigned",
                message: `${actorName} assigned you a new task: "${title.trim().slice(0, 200)}"${dueDate ? ` (due ${dueDate})` : ""}.`,
              },
            }),
          )
          .catch(() => {});
      }
      onSaved();
    } catch (e: any) {
      setErr(e?.message ?? "Could not assign task.");
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    "w-full h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Assign task"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-card border border-border rounded-xl shadow-2xl sm:my-8">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="font-bold text-lg text-foreground flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" /> Assign a VLC Task
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="size-11 shrink-0 text-muted-foreground hover:text-foreground text-xl leading-none"
          >
            ×
          </button>
        </div>
        <form onSubmit={submit} className="p-3 sm:p-5 space-y-4">
          <Field label="Task title" required>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Prepare VLC learner engagement report"
              className={inputCls}
            />
          </Field>
          <Field label="Description">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="What does this task involve?"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Assign to" required>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className={inputCls}
              >
                <option value="">Select staff member…</option>
                {staff.map((s) => (
                  <option key={s.staff_id} value={s.staff_id}>
                    {s.full_name} — {s.position}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className={inputCls}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Status">
              <select
                value={progression}
                onChange={(e) => setProgression(e.target.value as ProgressionStage)}
                className={inputCls}
              >
                {COLUMNS.filter((c) => c.id === "todo").map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Estimated hours">
              <input
                type="number"
                min="0"
                step="0.5"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="e.g. 4"
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Start date" hint="Beginning of the task's time period">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field
              label="Due date"
              hint="Approaching/elapsed due dates fire reminders automatically"
            >
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Tags (comma-separated)">
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g. Learner, Reporting, Compliance"
              className={inputCls}
            />
          </Field>
          {err && (
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle className="h-4 w-4" /> {err}
            </div>
          )}
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={onClose} disabled={saving}>
              Cancel
            </SecondaryButton>
            <PrimaryButton
              type="submit"
              disabled={saving}
              icon={
                saving ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )
              }
            >
              {saving ? "Assigning…" : "Assign"}
            </PrimaryButton>
          </div>
        </form>
      </div>
    </div>
  );
}
