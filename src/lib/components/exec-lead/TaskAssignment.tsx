/**
 * Executive — Task Assignment application.
 */
import { useState } from "react";
import { Send } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { assignExecutiveTask } from "../../executive.functions";
import type { TaskRow, StaffRow } from "./execShared";
import { EmptyState, FormField, PROGRESSION_COLORS } from "./execUi";
import { fmtDate, todayISO } from "./execShared";
import { PrimaryButton } from "../ui-primitives";

export function TaskAssignment({
  tasks,
  leadStaff,
  onAssigned,
}: {
  tasks: TaskRow[];
  leadStaff: StaffRow[];
  onAssigned: () => void;
}) {
  const assignFn = useServerFn(assignExecutiveTask);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState("medium");
  const [startDate, setStartDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);

  const assigned = tasks.filter((t) =>
    leadStaff.some((l) => l.staff_id === t.assigned_to_staff_id),
  );

  const submit = async () => {
    if (!title.trim() || !description.trim() || !assignee || !dueDate) {
      toast.error("Please complete all required fields.");
      return;
    }
    setBusy(true);
    try {
      const res = (await assignFn({
        data: {
          title: title.trim(),
          description: description.trim(),
          assignedToStaffId: assignee,
          priority,
          startDate,
          dueDate,
        },
      })) as any;
      if (res.ok) {
        toast.success("Task assigned. The Lead has been notified.");
        setTitle("");
        setDescription("");
        setAssignee("");
        setPriority("medium");
        setDueDate("");
        onAssigned();
      } else {
        toast.error(res.error || "Could not assign task.");
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not assign task.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="border border-border rounded-2xl bg-card p-5 space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Assign New Task
          </h3>
          <FormField label="Task title *">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-base"
              placeholder="e.g. Submit Q1 departmental plan"
            />
          </FormField>
          <FormField label="Description *">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="input-base"
              placeholder="Describe the task…"
            />
          </FormField>
          <FormField label="Assigned Lead *">
            <select
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="input-base"
            >
              <option value="">Select a Lead…</option>
              {leadStaff.map((l) => (
                <option key={l.staff_id} value={l.staff_id}>
                  {l.full_name} — {l.department_name ?? l.department_code}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 [&>*]:min-w-0">
            <FormField label="Priority">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="input-base"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </FormField>
            <FormField label="Start date">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input-base"
              />
            </FormField>
            <FormField label="Due date *">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="input-base"
              />
            </FormField>
          </div>
          <PrimaryButton className="w-full sm:w-auto" onClick={submit} disabled={busy}>
            <Send className="w-4 h-4" /> {busy ? "Assigning…" : "Assign"}
          </PrimaryButton>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Assigned Tasks ({assigned.length})
          </h3>
          {assigned.length === 0 ? (
            <EmptyState text="No tasks assigned to leads yet." />
          ) : (
            <div className="space-y-2">
              {assigned.map((t) => {
                const lead = leadStaff.find((l) => l.staff_id === t.assigned_to_staff_id);
                const overdue =
                  t.due_date &&
                  t.due_date < todayISO() &&
                  t.progression !== "done" &&
                  !t.completed_at;
                return (
                  <div key={t.task_id} className="p-4 rounded-xl border border-border bg-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-foreground">{t.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${PROGRESSION_COLORS[t.progression] ?? "bg-muted text-muted-foreground"}`}
                      >
                        {t.progression}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {lead?.full_name ?? "—"} · Due {fmtDate(t.due_date)}
                      {overdue ? (
                        <span className="text-rose-600 dark:text-rose-400 font-semibold ml-2">
                          Overdue
                        </span>
                      ) : null}
                    </p>
                    {t.description && (
                      <p className="text-xs text-muted-foreground mt-1">{t.description}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
