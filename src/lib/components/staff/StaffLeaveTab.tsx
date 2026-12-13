import { HistoryView } from "@/lib/components/HistoryView";
/**
 * StaffLeaveTab — Leave Request Form + HR Request Form + history.
 * Routes to the existing HR review workflow. No fake balances.
 *
 * Both the Leave and HR Request forms include a Cloud Storage-backed
 * document upload area so staff can attach supporting documents (e.g. a
 * medical certificate for sick leave) alongside their request.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../../ims-context";
import { PageHeader, PrimaryButton } from "../ui-primitives";
import { CalendarDays, Inbox, Send, Paperclip } from "lucide-react";
import { notifyStaffSubmissionFn } from "@/lib/staff-submission-notifications.functions";
import { TaskDocumentUploader } from "./TaskDocumentUploader";
import { TaskAttachment } from "./use-task-attachments";
import { SuggestionForm } from "./SuggestionForm";

const LEAVE_TYPES = [
  "Annual Leave",
  "Sick Leave",
  "Maternity Leave",
  "Compassionate Leave",
  "Study Leave",
  "Other",
];

interface HistoryRow {
  id: string;
  kind: "leave" | "hr";
  title: string;
  detail: string;
  status: string;
  date: string;
  feedback: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  submitted: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  rejected: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  returned: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  reviewed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
};

function label(s: string) {
  return (s || "pending").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function StaffLeaveTab() {
  const { currentUser } = useIMS();
  // Resolve real text staff_id from auth binding, not the auth UUID
  const [staffId, setStaffId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: authData } = await supabase.auth.getUser();
      const authUid = authData.user?.id;
      if (!authUid || !active) return;
      const { data: binding } = await supabase
        .from("emis_staff_auth_bindings")
        .select("staff_id")
        .eq("auth_user_id", authUid)
        .eq("is_active", true)
        .maybeSingle();
      if (active && binding?.staff_id) setStaffId(binding.staff_id as string);
    })();
    return () => {
      active = false;
    };
  }, []);

  const [leaveType, setLeaveType] = useState<string>(LEAVE_TYPES[0] ?? "Annual Leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [leaveAttachments, setLeaveAttachments] = useState<TaskAttachment[]>([]);

  const [hrType, setHrType] = useState("General Enquiry");
  const [hrSubject, setHrSubject] = useState("");
  const [hrDesc, setHrDesc] = useState("");
  const [hrAttachments, setHrAttachments] = useState<TaskAttachment[]>([]);

  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadHistory = async () => {
    if (!staffId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [lv, hr] = await Promise.all([
        (supabase as any)
          .from("emis_leave_requests")
          .select(
            "leave_id, category, start_date, end_date, status, employee_note, feedback, created_at",
          )
          .eq("staff_id", staffId)
          .order("created_at", { ascending: false })
          .limit(30),
        (supabase as any)
          .from("emis_hr_requests")
          .select("id, request_type, subject, status, feedback, created_at")
          .eq("staff_id", staffId)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      const rows: HistoryRow[] = [];
      for (const raw of lv.data || []) {
        const r = raw as {
          leave_id: string;
          category: string;
          start_date: string;
          end_date: string;
          status: string;
          employee_note: string;
          feedback?: string;
          created_at: string;
        };
        rows.push({
          id: `leave-${r.leave_id}`,
          kind: "leave",
          title: r.category || "Leave Request",
          detail: `${r.start_date}${r.end_date ? ` – ${r.end_date}` : ""}`,
          status: r.status || "pending",
          date: r.created_at,
          feedback: r.feedback || r.employee_note || null,
        });
      }
      for (const raw of hr.data || []) {
        const r = raw as {
          id: string;
          request_type: string;
          subject: string;
          status: string;
          feedback: string;
          created_at: string;
        };
        rows.push({
          id: `hr-${r.id}`,
          kind: "hr",
          title: r.request_type || "HR Request",
          detail: r.subject || "",
          status: r.status || "pending",
          date: r.created_at,
          feedback: r.feedback || null,
        });
      }
      rows.sort((a, b) => (a.date < b.date ? 1 : -1));
      setHistory(rows);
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

  const submitLeave = async () => {
    setMsg(null);
    setErr(null);
    if (!startDate || !endDate || !reason.trim()) {
      setErr("Please fill in the leave type, dates, and reason.");
      return;
    }
    setBusy(true);
    try {
      const attachmentMeta = (leaveAttachments ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
        storagePath: a.storagePath,
        uploadedAt: a.uploadedAt,
      }));
      const res = await supabase
        .from("emis_leave_requests")
        .insert({
          category: leaveType,
          client_request_id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          start_date: startDate,
          end_date: endDate,
          employee_note: reason.trim(),
          status: "submitted",
          staff_id: staffId ?? "",
          attachments: attachmentMeta,
        })
        .select("leave_id")
        .single();
      if (res.error) {
        setErr("Your leave request couldn't be submitted. Please try again.");
      } else {
        setMsg("Leave request submitted. HR will review it and get back to you.");
        setStartDate("");
        setEndDate("");
        setReason("");
        setLeaveAttachments([]);
        void loadHistory();
        void notifyStaffSubmissionFn({
          data: {
            staffId: staffId ?? "",
            kind: "leave",
            recordId: res.data?.leave_id,
            recordType: "leave",
            summary: `Leave request (${leaveType}) for ${startDate} to ${endDate}: ${reason.trim().slice(0, 120)}`,
          },
        });
      }
    } catch {
      setErr("Your leave request couldn't be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const submitHr = async () => {
    setMsg(null);
    setErr(null);
    if (!hrSubject.trim() || !hrDesc.trim()) {
      setErr("Please provide a subject and description for your HR request.");
      return;
    }
    setBusy(true);
    try {
      const attachmentMeta = (hrAttachments ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
        storagePath: a.storagePath,
        uploadedAt: a.uploadedAt,
      }));
      const res = await supabase
        .from("emis_hr_requests")
        .insert({
          staff_id: staffId ?? "",
          request_type: hrType,
          subject: hrSubject.trim(),
          description: hrDesc.trim(),
          status: "pending",
          attachments: attachmentMeta,
        })
        .select("id")
        .single();
      if (res.error) {
        setErr("Your request couldn't be submitted. Please try again.");
      } else {
        setMsg("Your HR request has been submitted.");
        setHrSubject("");
        setHrDesc("");
        setHrAttachments([]);
        void loadHistory();
        void notifyStaffSubmissionFn({
          data: {
            staffId: staffId ?? "",
            kind: "hr_request",
            recordId: res.data?.id,
            recordType: "hr_request",
            summary: `HR request (${hrType}): ${hrSubject.trim()}`,
          },
        });
      }
    } catch {
      setErr("Your request couldn't be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leave & HR Requests"
        description="Apply for leave or send a request to HR. Track the outcome here."
        icon={CalendarDays}
      />

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-300">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Leave request form */}
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Leave Request Form</h3>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Leave Type</label>
            <select
              className={inputCls}
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
            >
              {LEAVE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Start Date</label>
              <input
                type="date"
                className={inputCls}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">End Date</label>
              <input
                type="date"
                className={inputCls}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Reason</label>
            <textarea
              className={`${inputCls} min-h-[80px]`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly explain the reason for your leave"
            />
          </div>
          {/* Supporting documents (e.g. medical certificate) */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
              <Paperclip className="h-3 w-3" />
              Supporting Documents
            </div>
            <p className="text-[11px] text-muted-foreground">
              Attach a supporting document (e.g. a medical certificate). Any type up to 100 MB; no
              video.
            </p>
            <TaskDocumentUploader
              attachments={leaveAttachments}
              onAttachmentsChange={setLeaveAttachments}
              folder="leave-request"
              compact
            />
          </div>
          <PrimaryButton onClick={submitLeave} disabled={busy}>
            <Send className="w-4 h-4" /> {busy ? "Submitting…" : "Submit Leave Request"}
          </PrimaryButton>
        </div>

        {/* HR request form */}
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h3 className="text-sm font-bold text-foreground">HR Request Form</h3>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Request Type</label>
            <select className={inputCls} value={hrType} onChange={(e) => setHrType(e.target.value)}>
              <option>General Enquiry</option>
              <option>Document Request</option>
              <option>Profile Update</option>
              <option>Contract Question</option>
              <option>Other</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Subject</label>
            <input
              className={inputCls}
              value={hrSubject}
              onChange={(e) => setHrSubject(e.target.value)}
              placeholder="Short summary of your request"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Description</label>
            <textarea
              className={`${inputCls} min-h-[110px]`}
              value={hrDesc}
              onChange={(e) => setHrDesc(e.target.value)}
              placeholder="Describe your request"
            />
          </div>
          {/* Supporting documents */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
              <Paperclip className="h-3 w-3" />
              Supporting Documents
            </div>
            <p className="text-[11px] text-muted-foreground">
              Attach any supporting document — any type up to 100 MB; no video.
            </p>
            <TaskDocumentUploader
              attachments={hrAttachments}
              onAttachmentsChange={setHrAttachments}
              folder="hr-request"
              compact
            />
          </div>
          <PrimaryButton onClick={submitHr} disabled={busy}>
            <Send className="w-4 h-4" /> {busy ? "Submitting…" : "Submit HR Request"}
          </PrimaryButton>
        </div>
      </div>

      {/* History */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Inbox className="w-4 h-4 text-brand" />
          <h3 className="text-sm font-bold text-foreground">Request History</h3>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-4">Loading your requests…</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            You haven't submitted any leave or HR requests yet.
          </p>
        ) : (
          <HistoryView
            section="requests"
            rows={history}
            entry={(r) => String([r.kind, r.id, r.status].join("|"))}
          >
            {(visible) => (
              <div className="space-y-2">
                {visible.map((h) => (
                  <div key={h.id} className="rounded-lg border border-border/60 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {h.title}
                          <span className="ml-2 text-[10px] font-medium uppercase text-muted-foreground">
                            {h.kind === "leave" ? "Leave" : "HR"}
                          </span>
                        </p>
                        {h.detail && <p className="text-xs text-muted-foreground">{h.detail}</p>}
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          STATUS_STYLES[h.status] ?? "bg-muted text-muted-foreground"
                        }`}
                      >
                        {label(h.status)}
                      </span>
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
      </div>

      {/* Anonymous Suggestion Form */}
      <SuggestionForm />
    </div>
  );
}
