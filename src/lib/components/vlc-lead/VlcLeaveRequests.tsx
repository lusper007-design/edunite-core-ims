import { HistoryView } from "@/lib/components/HistoryView";
/**
 * VlcLeaveRequests — VLC Lead personal leave applications.
 *
 * Reuses the existing HR leave workflow (emis_leave_requests). The VLC Lead
 * submits leave → HR reviews → authorized Executive Director decides → VLC
 * Lead notified. The VLC Lead cannot approve their own leave. No separate VLC
 * leave database or approval workflow is created.
 */
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
  Field,
} from "../ui-primitives";
import { CalendarClock, Send, AlertCircle, RefreshCw, Paperclip } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { notifyStaffSubmissionFn } from "@/lib/staff-submission-notifications.functions";
import { TaskDocumentUploader } from "../staff/TaskDocumentUploader";
import { type TaskAttachment } from "../staff/use-task-attachments";
import type { VlcViewId } from "../vlc-apps";
import { resolveStaffId, fmtDate, inputCls } from "./vlcShared";

const LEAVE_TYPES = [
  "Annual Leave",
  "Sick Leave",
  "Maternity Leave",
  "Compassionate Leave",
  "Study Leave",
  "Other",
];

interface LeaveRow {
  leave_id: string;
  category: string;
  start_date: string;
  end_date: string;
  status: string;
  employee_note: string;
  feedback: string | null;
  created_at: string;
}

function labelStatus(s: string): string {
  return (s || "pending").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function VlcLeaveRequests({
  onNavigate,
  onRefresh,
}: {
  onNavigate: (v: VlcViewId) => void;
  onRefresh: () => void;
}) {
  const notifySubmission = useServerFn(notifyStaffSubmissionFn);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0] ?? "Annual Leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [history, setHistory] = useState<LeaveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const id = await resolveStaffId();
      if (active) setStaffId(id);
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadHistory = async () => {
    if (!staffId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from("emis_leave_requests")
        .select(
          "leave_id, category, start_date, end_date, status, employee_note, feedback, created_at",
        )
        .eq("staff_id", staffId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      setHistory((data ?? []) as LeaveRow[]);
    } catch {
      // history optional
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffId]);

  const submit = async () => {
    setMsg(null);
    setErr(null);
    if (!startDate || !endDate || !reason.trim()) {
      setErr("Please fill in the leave type, dates, and reason.");
      return;
    }
    setBusy(true);
    try {
      const attachmentMeta = (attachments ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
        storagePath: a.storagePath,
        uploadedAt: a.uploadedAt,
      }));
      const res = await supabase.from("emis_leave_requests").insert({
        category: leaveType,
        client_request_id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        start_date: startDate,
        end_date: endDate,
        employee_note: reason.trim(),
        status: "submitted",
        staff_id: staffId ?? "",
        attachments: attachmentMeta,
      });
      if (res.error) throw res.error;
      setMsg("Leave request submitted. HR will review it and get back to you.");
      setStartDate("");
      setEndDate("");
      setReason("");
      setAttachments([]);
      void loadHistory();
      void notifySubmission({
        data: {
          staffId: staffId ?? "",
          kind: "leave",
          summary: `Leave request (${leaveType}) for ${startDate} to ${endDate}: ${reason.trim().slice(0, 120)}`,
        },
      }).catch(() => {});
      onRefresh();
    } catch (e: any) {
      setErr(e?.message ?? "Your leave request couldn't be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Leave Requests
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Apply for personal leave — reviewed by HR, approved by the Executive Director
          </p>
        </div>
        <SecondaryButton onClick={() => void loadHistory()}>
          <RefreshCw className="w-4 h-4" /> Refresh
        </SecondaryButton>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {err && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-sm">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {err}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Leave Request Form" icon={CalendarClock}>
          <div className="space-y-3">
            <Field label="Leave Type">
              <select
                className={inputCls}
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start Date" required>
                <input
                  type="date"
                  className={inputCls}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field label="End Date" required>
                <input
                  type="date"
                  className={inputCls}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Reason" required>
              <textarea
                className={`${inputCls} min-h-[80px] resize-none`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly explain the reason for your leave"
              />
            </Field>
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                <Paperclip className="h-3 w-3" /> Supporting Document
              </div>
              <TaskDocumentUploader
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                folder="vlc-leave"
                compact
              />
            </div>
            <PrimaryButton onClick={submit} disabled={busy} icon={<Send className="w-4 h-4" />}>
              {busy ? "Submitting…" : "Submit to HR"}
            </PrimaryButton>
          </div>
        </SectionCard>

        <SectionCard title="Leave History" icon={CalendarClock}>
          {loading ? (
            <p className="text-sm text-muted-foreground text-center py-6">Loading…</p>
          ) : history.length === 0 ? (
            <EmptyState
              message="No leave requests yet"
              hint="Your submitted leave requests and decisions appear here."
            />
          ) : (
            <HistoryView
              section="leave"
              rows={history}
              entry={(r) => String(r.leave_id + "|" + r.status)}
            >
              {(visible) => (
                <div className="space-y-2.5">
                  {visible.map((h) => (
                    <div key={h.leave_id} className="rounded-lg border border-border/70 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{h.category}</p>
                          <p className="text-xs text-muted-foreground">
                            {fmtDate(h.start_date)}
                            {h.end_date ? ` – ${fmtDate(h.end_date)}` : ""}
                          </p>
                        </div>
                        <StatusBadge
                          status={labelStatus(h.status)}
                          className="text-[11px] !px-2 !py-0.5"
                        />
                      </div>
                      {h.feedback && (
                        <p className="text-xs text-muted-foreground mt-1.5 border-t border-border/40 pt-1.5">
                          Feedback: {h.feedback}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </HistoryView>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
