import { HistoryView } from "@/lib/components/HistoryView";
// RequestDetail — expandable detail panel for a single unified workflow request.
// Includes the lifecycle stage indicator, metadata, workflow actions (advance,
// reject, return, forward, remind), linked tasks, comments and activity history.
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  XCircle,
  Forward,
  Plus,
  Bell,
  MessageSquare,
  History as HistoryIcon,
  AlertTriangle,
} from "lucide-react";
import {
  StatusBadge,
  SectionCard,
  Field,
  PrimaryButton,
  SecondaryButton,
  InfoCallout,
  ProgressSteps,
  RefChip,
} from "../ui-primitives";
import { LIFECYCLE, nextStatuses, isOverdue, type WorkflowRequest } from "./unifiedWorkflowTypes";
import { Modal, inputCls, formatDate, formatDateTime, deptName, PriorityBadge } from "./uwfUi";
import type { useUnifiedWorkflow } from "./useUnifiedWorkflow";

export function RequestDetail({
  wf,
  request,
  onClose,
}: {
  wf: ReturnType<typeof useUnifiedWorkflow>;
  request: WorkflowRequest;
  onClose: () => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [returning, setReturning] = useState(false);
  const [forwarding, setForwarding] = useState(false);
  const [addTask, setAddTask] = useState(false);
  const [comment, setComment] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [returnNotes, setReturnNotes] = useState("");
  const [fwdDept, setFwdDept] = useState("");
  const [fwdNote, setFwdNote] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDeadline, setTaskDeadline] = useState("");
  const [taskPriority, setTaskPriority] = useState("Normal");

  const next = nextStatuses(request.status);
  const history = wf.history.filter((h) => h.request_id === request.id);
  const tasks = wf.tasks.filter((t) => t.request_id === request.id);
  const overdue = isOverdue(
    request.required_completion_date ?? request.due_date,
    request.completed_at,
  );
  const lifecycleIndex = Math.max(
    0,
    LIFECYCLE.findIndex((s) => s === request.status),
  );
  const terminal = ["Closed", "Rejected", "Cancelled"].includes(request.status);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <RefChip>{request.reference}</RefChip>
            <StatusBadge status={request.status} />
            <PriorityBadge priority={request.priority} />
          </div>
          {request.original_reference && (
            <p className="text-xs text-muted-foreground mt-1">
              Forwarded from <span className="font-mono">{request.original_reference}</span>
            </p>
          )}
          <h3 className="text-lg font-bold text-foreground mt-1">{request.title}</h3>
        </div>
        <SecondaryButton size="sm" onClick={onClose}>
          Close
        </SecondaryButton>
      </div>

      {overdue && !request.completed_at && (
        <InfoCallout tone="warning" icon={AlertTriangle}>
          This request is past its required completion date. Send a reminder to the responsible
          department.
        </InfoCallout>
      )}

      <ProgressSteps steps={[...LIFECYCLE]} currentIndex={lifecycleIndex} />

      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-border bg-background p-3 space-y-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">From → To</p>
          <p className="font-medium text-foreground">
            {deptName(request.originating_department_code, wf.departments)}{" "}
            <ArrowRight className="inline w-3.5 h-3.5 text-primary" />{" "}
            {deptName(request.receiving_department_code, wf.departments)}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-background p-3 space-y-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Category</p>
          <p className="font-medium text-foreground">{request.request_category ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border bg-background p-3 space-y-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Requesting Employee
          </p>
          <p className="font-medium text-foreground">{request.requesting_employee ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border bg-background p-3 space-y-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Assigned Reviewer
          </p>
          <p className="font-medium text-foreground">
            {request.assigned_reviewer ?? request.responsible_officer ?? "—"}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-background p-3 space-y-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Submitted</p>
          <p className="font-medium text-foreground">{formatDate(request.created_at)}</p>
        </div>
        <div className="rounded-lg border border-border bg-background p-3 space-y-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Required Completion
          </p>
          <p className={`font-medium ${overdue ? "text-amber-600" : "text-foreground"}`}>
            {formatDate(request.required_completion_date ?? request.due_date)}
          </p>
        </div>
      </div>

      {request.description && (
        <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm text-foreground whitespace-pre-wrap">
          {request.description}
        </div>
      )}

      {request.rejection_reason && (
        <InfoCallout tone="danger" icon={XCircle}>
          <span className="font-semibold">Rejection reason:</span> {request.rejection_reason}
        </InfoCallout>
      )}

      {!terminal && (
        <SectionCard title="Workflow Actions" icon={MessageSquare}>
          <div className="flex flex-wrap gap-2">
            {next.map((s) => (
              <PrimaryButton key={s} size="sm" onClick={() => wf.advanceStatus(request.id, s)}>
                <CheckCircle2 className="w-3.5 h-3.5" /> {s}
              </PrimaryButton>
            ))}
            <SecondaryButton size="sm" onClick={() => setReturning(true)}>
              <RotateCcw className="w-3.5 h-3.5" /> Return for Correction
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => setRejecting(true)}>
              <XCircle className="w-3.5 h-3.5" /> Reject
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => setForwarding(true)}>
              <Forward className="w-3.5 h-3.5" /> Forward to Dept
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => wf.sendReminder(request.id, "")}>
              <Bell className="w-3.5 h-3.5" /> Send Reminder
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => setAddTask(true)}>
              <Plus className="w-3.5 h-3.5" /> Add Task
            </SecondaryButton>
          </div>
        </SectionCard>
      )}

      {/* Comments */}
      <SectionCard title="Comments" icon={MessageSquare}>
        <div className="space-y-2 mb-3">
          {(
            (request.comments as unknown as { author: string; message: string; at: string }[]) ?? []
          ).length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
          {(
            (request.comments as unknown as { author: string; message: string; at: string }[]) ?? []
          ).map((c, i) => (
            <div key={i} className="rounded-lg border border-border bg-background p-2.5 text-sm">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">{c.author}</span>
                <span>{formatDateTime(c.at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{c.message}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            className={inputCls}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Add a comment…"
          />
          <PrimaryButton
            size="sm"
            onClick={() => {
              wf.addComment(request.id, comment);
              setComment("");
            }}
          >
            Post
          </PrimaryButton>
        </div>
      </SectionCard>

      {/* Linked tasks */}
      <SectionCard title="Linked Tasks" icon={CheckCircle2}>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tasks linked to this request.</p>
        ) : (
          <div className="space-y-2">
            {tasks.map((t) => (
              <div key={t.id} className="rounded-lg border border-border bg-background p-3 text-sm">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-medium text-foreground">{t.title}</span>
                  <StatusBadge status={t.status} />
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1">
                  <span>{t.responsible_employee ?? "Unassigned"}</span>
                  <span>· Due {formatDate(t.deadline)}</span>
                  <span>· {t.progress}%</span>
                </div>
                <div className="mt-2 h-1.5 rounded bg-muted overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${t.progress}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* History */}
      <SectionCard title="Activity History" icon={HistoryIcon}>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No history recorded.</p>
        ) : (
          <HistoryView section="activity" rows={history} entry={(r) => String(r.id)}>
            {(visible) => (
              <ol className="space-y-2">
                {visible.map((h) => (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-foreground">
                        <span className="font-semibold">{h.action}</span>
                        {h.to_status && (
                          <>
                            {` → `}
                            <span className="text-muted-foreground">{h.to_status}</span>
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {h.actor_name ?? "System"} · {formatDateTime(h.created_at)}
                      </p>
                      {h.comments && (
                        <p className="text-sm text-foreground/80 mt-0.5">{h.comments}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </HistoryView>
        )}
      </SectionCard>

      <Modal open={rejecting} onClose={() => setRejecting(false)} title="Reject request">
        <div className="space-y-3">
          <Field label="Rejection reason" required>
            <textarea
              className={inputCls}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Documented reason for rejection…"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setRejecting(false)}>Cancel</SecondaryButton>
            <PrimaryButton
              onClick={() => {
                wf.rejectRequest(request.id, rejectReason);
                setRejecting(false);
                setRejectReason("");
              }}
            >
              Confirm Rejection
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal open={returning} onClose={() => setReturning(false)} title="Return for correction">
        <div className="space-y-3">
          <Field label="Correction notes" required>
            <textarea
              className={inputCls}
              rows={3}
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              placeholder="What needs to be corrected…"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setReturning(false)}>Cancel</SecondaryButton>
            <PrimaryButton
              onClick={() => {
                wf.returnForCorrection(request.id, returnNotes);
                setReturning(false);
                setReturnNotes("");
              }}
            >
              Return
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={forwarding}
        onClose={() => setForwarding(false)}
        title="Forward to department"
        wide
      >
        <div className="space-y-3">
          <InfoCallout tone="info">
            The original reference, responsible department, history and supporting documentation are
            preserved. A new linked request is created for the receiving department.
          </InfoCallout>
          <Field label="Forward to" required>
            <select
              className={inputCls}
              value={fwdDept}
              onChange={(e) => setFwdDept(e.target.value)}
            >
              <option value="">Select department…</option>
              {wf.departments
                .filter((d) => d.code !== request.originating_department_code)
                .map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name} ({d.code})
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Note for receiving department">
            <textarea
              className={inputCls}
              rows={2}
              value={fwdNote}
              onChange={(e) => setFwdNote(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setForwarding(false)}>Cancel</SecondaryButton>
            <PrimaryButton
              onClick={() => {
                wf.forwardRequest(request.id, fwdDept, fwdNote);
                setForwarding(false);
                setFwdDept("");
                setFwdNote("");
              }}
            >
              Forward Request
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal open={addTask} onClose={() => setAddTask(false)} title="Create linked task" wide>
        <div className="space-y-3">
          <Field label="Task title" required>
            <input
              className={inputCls}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="What needs to be done"
            />
          </Field>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Responsible Employee">
              <select
                className={inputCls}
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
              >
                <option value="">Select staff…</option>
                {wf.staff.map((s) => (
                  <option key={s.staff_id} value={s.staff_id}>
                    {s.full_name} — {s.position}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Deadline">
              <input
                type="date"
                className={inputCls}
                value={taskDeadline}
                onChange={(e) => setTaskDeadline(e.target.value)}
              />
            </Field>
            <Field label="Priority">
              <select
                className={inputCls}
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value)}
              >
                {["Low", "Normal", "High", "Urgent"].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setAddTask(false)}>Cancel</SecondaryButton>
            <PrimaryButton
              onClick={() => {
                const assignee = wf.staff.find((s) => s.staff_id === taskAssignee);
                wf.createTask({
                  request_id: request.id,
                  title: taskTitle,
                  responsible_employee: assignee?.full_name ?? null,
                  responsible_staff_id: taskAssignee || null,
                  department_code: request.receiving_department_code,
                  deadline: taskDeadline || null,
                  priority: taskPriority,
                });
                setAddTask(false);
                setTaskTitle("");
                setTaskAssignee("");
                setTaskDeadline("");
              }}
            >
              Create Task
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
