import { taskError } from "@/lib/task-write";
/**
 * Executive Assistant — Application 5: Tasks & Follow-ups.
 * Coordination tasks assigned to the EA (emis_staff_tasks, incl. ED-assigned
 * tasks) and executive actions from reports (emis_executive_actions).
 *
 * Reuses the shared task lifecycle: todo → in_progress → pending_review → done.
 * The EA advances and submits work; the assigned reviewer (e.g. the Executive
 * Director) makes the final Done decision — the EA cannot self-approve.
 * Follow-up requests are sent as private messages linked to the recipient.
 */
import { useState } from "react";
import { ListTodo, Send, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import {
  PageHeader,
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
} from "../ui-primitives";
import { supabase } from "@/integrations/supabase/client";
import {
  type EaWorkspaceData,
  type EaTask,
  type ExecutiveAction,
  sendEaMessage,
  fmtDate,
  inputCls,
  labelCls,
} from "./EaShared";
import { StatusPill } from "./EaParts";

const PROG_LABEL: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  pending_review: "Pending Review",
  done: "Done",
};

export function EaTasks({ data, onRefresh }: { data: EaWorkspaceData; onRefresh: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [showFollowup, setShowFollowup] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState("");

  const leads = data.directory.filter((s) =>
    /(lead|director|manager|coordinator|officer|principal|head)/i.test(s.position ?? ""),
  );

  const advance = async (task: EaTask, next: string) => {
    setErr("");
    setBusyId(task.task_id);
    try {
      const { error } = await supabase
        .from("emis_staff_tasks")
        .update({ progression: next, updated_at: new Date().toISOString() })
        .eq("task_id", task.task_id)
        .select("task_id")
        .single();
      if (error) throw error;
      onRefresh();
    } catch (e) {
      setErr(taskError(e));
    } finally {
      setBusyId(null);
    }
  };

  const sendFollowup = async () => {
    setErr("");
    if (!recipient || !body.trim()) {
      setErr("Select a recipient and write a message.");
      return;
    }
    setSending(true);
    try {
      await sendEaMessage(data.selfStaffId, recipient, body.trim());
      setMsg(`Follow-up sent.`);
      setRecipient("");
      setBody("");
      setShowFollowup(false);
    } catch (e) {
      setErr((e as { message?: string })?.message ?? "Could not send the follow-up.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <PageHeader
          title="Tasks & Follow-ups"
          description="Coordination tasks assigned to you and follow-up requests."
          icon={ListTodo}
        />
        {!showFollowup && (
          <PrimaryButton onClick={() => setShowFollowup(true)}>
            <Send className="w-4 h-4" /> Send Follow-up
          </PrimaryButton>
        )}
      </div>

      {err && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {err}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}

      {showFollowup && (
        <SectionCard title="Send Follow-up" icon={Send}>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className={labelCls}>Recipient</label>
              <select
                className={inputCls}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              >
                <option value="">Select a Lead…</option>
                {leads.map((s) => (
                  <option key={s.staff_id} value={s.staff_id}>
                    {s.full_name} — {s.position}
                    {s.department_name ? ` · ${s.department_name}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Message</label>
              <textarea
                rows={3}
                className={`${inputCls} resize-none`}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Request information or follow up on an outstanding submission…"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <SecondaryButton onClick={() => setShowFollowup(false)} disabled={sending}>
                Cancel
              </SecondaryButton>
              <PrimaryButton onClick={sendFollowup} disabled={sending}>
                <Send className="w-4 h-4" /> Send
              </PrimaryButton>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard title="Assigned Tasks" description={`${data.tasks.length} task(s)`}>
        {data.tasks.length === 0 ? (
          <EmptyState
            message="No tasks assigned"
            hint="Tasks assigned by the Executive Director appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {data.tasks.map((t: EaTask) => (
              <div
                key={t.task_id}
                className="border border-border rounded-xl bg-card px-4 py-3 space-y-2"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold">{t.title}</span>
                  <StatusPill
                    status={
                      t.progression === "done"
                        ? "completed"
                        : t.progression === "pending_review"
                          ? "submitted"
                          : t.progression === "in_progress"
                            ? "in_progress"
                            : "pending"
                    }
                  />
                  <span className="text-[11px] text-muted-foreground">
                    {PROG_LABEL[t.progression] ?? t.progression}
                  </span>
                </div>
                {t.description && (
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {t.description}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Created {fmtDate(t.created_at)}
                  {t.due_date ? ` · Due ${fmtDate(t.due_date)}` : ""}
                </p>
                <div className="flex gap-2 flex-wrap">
                  {t.progression === "todo" && (
                    <SecondaryButton
                      size="sm"
                      onClick={() => advance(t, "in_progress")}
                      disabled={busyId === t.task_id}
                    >
                      <ArrowRight className="w-3.5 h-3.5" /> Start
                    </SecondaryButton>
                  )}
                  {t.progression === "in_progress" && (
                    <SecondaryButton
                      size="sm"
                      onClick={() => advance(t, "pending_review")}
                      disabled={busyId === t.task_id}
                    >
                      <Send className="w-3.5 h-3.5" /> Submit for Review
                    </SecondaryButton>
                  )}
                  {t.progression === "pending_review" && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="w-3.5 h-3.5" /> Awaiting reviewer decision
                    </span>
                  )}
                  {t.progression === "done" && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {data.actions.length > 0 && (
        <SectionCard
          title="Executive Actions"
          description={`${data.actions.length} action(s) from reports`}
        >
          <div className="space-y-2.5">
            {data.actions.map((a: ExecutiveAction) => (
              <div key={a.id} className="border border-border rounded-xl bg-card px-4 py-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold">
                    {a.report_title ?? "Executive action"}
                  </span>
                  <StatusPill status={a.status} />
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                  {a.description}
                </p>
                {a.due_at && (
                  <p className="text-xs text-muted-foreground mt-1">Due {fmtDate(a.due_at)}</p>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
