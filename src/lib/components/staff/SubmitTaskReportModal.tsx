/**
 * SubmitTaskReportModal — Completed Task Report form.
 *
 * Lets a staff member report completed work for an assigned task to their
 * authorized Team Lead. The Team Lead dropdown is populated from the staff
 * member's real operational reporting relationships (emis_reporting_workspace),
 * so only authorized Leads can be selected — no hard-coded names.
 *
 * On submit:
 *  1. Creates an operational report via emis_reporting_save (opr.submit) routed
 *     to the selected Lead — this is what appears in the Lead's review inbox.
 *  2. Links the report to the task (linked_report_id) and moves the task to
 *     Pending Review.
 *  3. Notifies the Lead in-app + email.
 *
 * When the Lead reviews (accept/return) the report, the task status syncs back
 * (see StaffMyTasksTab reconcile effect): accepted → Done, returned → In Progress.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Send, AlertCircle, CheckCircle2, Paperclip } from "lucide-react";
import { TaskDocumentUploader } from "./TaskDocumentUploader";
import type { TaskAttachment } from "./use-task-attachments";
import { notifyStaffSubmissionFn } from "@/lib/staff-submission-notifications.functions";
import type { StaffTask } from "./task-jira-export";
import type { ReportingWorkspace } from "../../types/reporting-framework";

function attachmentMeta(att: TaskAttachment[]) {
  return (att ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    mimeType: a.mimeType,
    size: a.size,
    storagePath: a.storagePath,
    uploadedAt: a.uploadedAt,
  }));
}

export function SubmitTaskReportModal({
  task,
  isOpen,
  onClose,
  onSubmitted,
}: {
  task: StaffTask | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [routes, setRoutes] = useState<ReportingWorkspace["routes"]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [recipientId, setRecipientId] = useState("");
  const [period, setPeriod] = useState("");
  const [summary, setSummary] = useState("");
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // Load the staff member's authorized operational reporting routes (Team Leads).
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingRoutes(true);
    (async () => {
      try {
        const { data, error } = await (supabase.rpc as any)("emis_reporting_workspace");
        if (error) throw error;
        const ws = data as unknown as ReportingWorkspace;
        const opr = (ws?.routes ?? []).filter((r) => r.category === "operational" && r.is_active);
        if (!active) return;
        setRoutes(opr);
        // Auto-select when only one eligible Lead.
        const first = opr[0];
        if (opr.length === 1 && first) setRecipientId(first.recipient_staff_id);
        else if (
          opr.length > 0 &&
          first &&
          !opr.some((r) => r.recipient_staff_id === recipientId)
        ) {
          setRecipientId(first.recipient_staff_id);
        }
      } catch {
        if (active) setRoutes([]);
      } finally {
        if (active) setLoadingRoutes(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Reset fields when opening for a new task.
  useEffect(() => {
    if (isOpen) {
      setPeriod("");
      setSummary("");
      setAttachments([]);
      setErr("");
      setMsg("");
    }
  }, [isOpen, task?.task_id]);

  const selectedRoute = routes.find((r) => r.recipient_staff_id === recipientId);

  const handleSubmit = async () => {
    setErr("");
    setMsg("");
    if (!task) return;
    if (!recipientId) {
      setErr("Select the Team Lead to submit this report to.");
      return;
    }
    if (!summary.trim()) {
      setErr("Describe the work you completed before submitting.");
      return;
    }
    if (!period.trim()) {
      setErr("Enter the reporting period (e.g. Week 49, Dec 2026).");
      return;
    }
    setBusy(true);
    try {
      // 1. Create the operational report routed to the selected Lead.
      const { data: repData, error: repErr } = await (supabase.rpc as any)("emis_reporting_save", {
        p_action: "opr.submit",
        p_data: {
          recipient_staff_id: recipientId,
          department_code: selectedRoute?.department_code ?? "",
          report_category: "Task Report",
          period_label: period.trim(),
          title: `Task Report: ${task.title}`,
          summary: summary.trim(),
          achievements: "",
          challenges: "",
          next_steps: "",
          attachments: attachmentMeta(attachments),
        },
      });
      if (repErr) throw repErr;
      const reportId = (repData as any)?.id as string | undefined;

      // 2. Link the report to the task and move the task to Pending Review.
      if (reportId && !task.task_id.startsWith("local-")) {
        const { error: linkError } = await supabase
          .from("emis_staff_tasks" as any)
          .update({
            progression: "pending_review",
            linked_report_id: reportId,
            updated_at: new Date().toISOString(),
          })
          .eq("task_id", task.task_id)
          .select("task_id")
          .single();
        if (linkError) {
          setMsg(
            "Report submitted. The task could not be updated. Refresh your board and contact your lead before resubmitting.",
          );
          onSubmitted();
          return;
        }
      }

      // 3. Notify the Lead in-app + email (staffId resolved from the session
      //    binding inside the server function — never the task id).
      void notifyStaffSubmissionFn({
        data: {
          kind: "operational_report",
          summary: `Completed task report for "${task.title}" submitted to ${selectedRoute?.recipient_name ?? "Team Lead"} for review.`,
          category: "operational",
          ...(reportId ? { recordId: reportId } : {}),
          recordType: "operational_report",
        },
      });

      setMsg(
        "Task report submitted. Your Team Lead will review it and the task is now Pending Review.",
      );
      onSubmitted();
      setTimeout(onClose, 900);
    } catch (e: any) {
      setErr(e?.message ?? "Could not submit the task report. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Send className="h-5 w-5 text-primary" />
            Submit Task Report
          </DialogTitle>
          <DialogDescription>
            Report completed work to your authorized Team Lead for review.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-1">
          {/* Linked task title (read-only) */}
          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Task
            </label>
            <div className="w-full rounded-md border border-input bg-muted/40 px-3 py-2 text-sm text-foreground">
              {task?.title ?? "—"}
            </div>
          </div>

          {loadingRoutes ? (
            <p className="text-xs text-muted-foreground">Loading your authorized Team Leads…</p>
          ) : routes.length === 0 ? (
            <div className="p-3 rounded-lg border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
              No operational reporting route is configured for your account. Contact the Super Admin
              to assign your Team Lead so you can submit task reports.
            </div>
          ) : (
            <div>
              <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
                Recipient Team Lead *
              </label>
              <select
                className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 text-foreground"
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
              >
                {routes.map((r) => (
                  <option key={r.recipient_staff_id} value={r.recipient_staff_id}>
                    {r.recipient_name} — {r.recipient_position}
                    {r.recipient_dept_name ? ` · ${r.recipient_dept_name}` : ""}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-muted-foreground mt-1">
                Only your authorized reporting Leads are listed.
              </p>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Reporting Period *
            </label>
            <Input
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="e.g. Week 49, Dec 2026"
              className="text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground uppercase tracking-wider block mb-1">
              Work Completed / Summary *
            </label>
            <Textarea
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe the work you completed, deliverables, and outcomes…"
              className="text-sm"
            />
          </div>

          {/* Supporting document (optional) */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
              <Paperclip className="h-3 w-3" />
              Supporting Document (optional)
            </div>
            <TaskDocumentUploader
              attachments={attachments}
              onAttachmentsChange={setAttachments}
              folder={`task-report-${task?.task_id ?? "draft"}`}
              compact
            />
          </div>

          {err && (
            <p className="text-sm text-destructive flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 mt-0.5" /> {err}
            </p>
          )}
          {msg && (
            <p className="text-sm text-emerald-700 dark:text-emerald-400 flex items-start gap-1.5">
              <CheckCircle2 className="w-4 h-4 mt-0.5" /> {msg}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={busy || !!msg || routes.length === 0}
            className="bg-primary text-primary-foreground"
          >
            <Send className="w-4 h-4" />
            {busy ? "Submitting…" : "Submit Report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
