/**
 * Executive — Report Detail page with review workflow.
 * Review → status flips to "reviewed" → email dispatched → Lead notified.
 */
import { useEffect, useState } from "react";
import { Send, Download, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { ExecReport, StaffRow } from "./execShared";
import { reviewExecutiveReport } from "../../executive.functions";
import { StatusBadge, EmptyState, BackButton, DetailField, FormField } from "./execUi";
import { fmtDateTime } from "./execShared";
import { PrimaryButton } from "../ui-primitives";
import {
  SignatureBlock,
  SignatureFields,
  documentFingerprint,
  signDocument,
  useSignatureDraft,
} from "../signatures/DocumentSignature";

const ATTACHMENT_BUCKET = "emis-attachments";

export function ReportDetail({
  reportId,
  reports,
  leadStaff,
  onBack,
  onReviewed,
}: {
  reportId?: string | null | undefined;
  reports: ExecReport[];
  leadStaff?: StaffRow[];
  onBack?: (() => void) | undefined;
  onReviewed?: (() => void) | undefined;
}) {
  const reviewFn = useServerFn(reviewExecutiveReport);
  const report = reports.find((r) => r.id === reportId) || null;
  const [recipient, setRecipient] = useState("");
  const [outcome, setOutcome] = useState<"correct" | "refinements_needed">("correct");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const signature = useSignatureDraft();

  useEffect(() => {
    if (report) setRecipient(report.author_staff_id);
  }, [report]);

  // Build the list of selectable Leads: every Lead registered in the system
  // by the super admin (passed in from the dashboard), de-duplicated, with the
  // report's author/recipient always available as a fallback.
  const selectableLeads: StaffRow[] = (() => {
    const map = new Map<string, StaffRow>();
    const seed: StaffRow[] = [];
    if (report?.author_staff_id)
      seed.push({
        staff_id: report.author_staff_id,
        full_name: report.author_name ?? "Report author",
        position: report.author_position ?? "",
        department_code: report.department_code ?? null,
        department_name: report.author_dept_name ?? null,
        email: report.author_email ?? null,
        status: "active",
      });
    for (const s of leadStaff ?? []) map.set(s.staff_id, s);
    for (const s of seed) if (!map.has(s.staff_id)) map.set(s.staff_id, s);
    return Array.from(map.values()).sort((a, b) => a.full_name.localeCompare(b.full_name));
  })();

  const downloadAttachment = async (att: any, idx: number) => {
    const path: string | undefined = att.storagePath || att.path;
    if (!path) {
      toast.error("This attachment has no stored file path.");
      return;
    }
    const key = att.id ?? `att-${idx}`;
    setDownloadingId(key);
    try {
      const { data, error } = await supabase.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrl(path, 300);
      if (error || !data?.signedUrl) {
        toast.error(error?.message || "Could not generate a download link.");
        return;
      }
      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.download = att.name || att.filename || `attachment-${idx + 1}`;
      a.rel = "noopener";
      a.target = "_blank";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloadingId(null);
    }
  };

  if (!report) {
    return (
      <div className="space-y-4">
        <BackButton onBack={onBack} />
        <EmptyState text="Report not found or you do not have access." />
      </div>
    );
  }

  const isPending = report.status === "submitted";
  const isReviewed = report.status === "reviewed";
  const outcomeLabel = report.feedback?.startsWith("[Refinements Needed]")
    ? "Refinements Needed"
    : report.feedback?.startsWith("[Report Correct]")
      ? "Report Correct"
      : null;

  const sendReview = async () => {
    if (!recipient || !message.trim()) {
      toast.error("Select a Lead and write a message.");
      return;
    }
    // An approval is signed on the document itself. Returning a report for
    // refinements is not an approval, so it is never signed.
    const approving = outcome === "correct";
    if (approving && !signature.ready) {
      toast.error("Sign the document before approving it.");
      return;
    }
    setBusy(true);
    setEmailStatus(null);
    try {
      if (approving) {
        const hash = await documentFingerprint([
          report.reference,
          report.title,
          report.author_name,
          report.period_label,
          report.executive_summary,
          report.key_achievements,
          report.challenges,
          report.resource_needs,
        ]);
        const signed = await signDocument({
          type: "executive_report",
          id: report.id,
          image: signature.image ?? "",
          name: signature.name,
          title: signature.title,
          hash,
          decision: "approved",
        });
        if (!signed.ok) {
          setEmailStatus(signed.error);
          toast.error(signed.error);
          return;
        }
        signature.reset();
      }
      const res = (await reviewFn({
        data: {
          reportId: report.id,
          recipientStaffId: recipient,
          outcome,
          message: message.trim(),
          idempotencyKey: `${report.id}-${Date.now()}`,
        },
      })) as any;
      if (res.ok) {
        toast.success("Review sent. Report marked as Reviewed.");
        if (res.email) {
          setEmailStatus(
            res.email.success
              ? `Email dispatched to the Lead${res.email.messageId ? ` (ID: ${res.email.messageId})` : ""}.`
              : `Review saved, but email failed: ${res.email.error || "unknown error"}`,
          );
        }
        setMessage("");
        onReviewed?.();
      } else {
        toast.error(res.error || "Could not save review.");
        setEmailStatus(res.error || "Could not save review.");
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not save review.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      <BackButton onBack={onBack} />
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-lg font-bold text-foreground">{report.title}</h2>
        <StatusBadge status={report.status} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          <div className="border border-border rounded-2xl bg-card p-5 space-y-4">
            <DetailField label="Reference" value={report.reference} />
            <div className="grid sm:grid-cols-2 gap-4">
              <DetailField label="Submitting Lead" value={report.author_name} />
              <DetailField label="Department" value={report.department_code} />
              <DetailField label="Reporting Period" value={report.period_label} />
              <DetailField label="Submission Date" value={fmtDateTime(report.created_at)} />
            </div>
            <DetailField label="Executive Summary" value={report.executive_summary} multiline />
            {report.key_achievements && (
              <DetailField label="Key Achievements" value={report.key_achievements} multiline />
            )}
            {report.challenges && (
              <DetailField label="Challenges" value={report.challenges} multiline />
            )}
            {report.resource_needs && (
              <DetailField label="Resource Needs" value={report.resource_needs} multiline />
            )}
          </div>

          {report.attachments && report.attachments.length > 0 && (
            <div className="border border-border rounded-2xl bg-card p-5 space-y-2">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Attachments
              </h3>
              {report.attachments.map((att: any, i: number) => {
                const key = att.id ?? `att-${i}`;
                const isDownloading = downloadingId === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => downloadAttachment(att, i)}
                    className="w-full flex items-center gap-2 text-sm text-primary hover:underline text-left"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}{" "}
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {att.name || att.filename || `Attachment ${i + 1}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {isReviewed && report.feedback && (
            <div className="border border-border rounded-2xl bg-card p-5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Executive Feedback
              </h3>
              {outcomeLabel && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${outcomeLabel === "Refinements Needed" ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" : "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"}`}
                >
                  {outcomeLabel}
                </span>
              )}
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {report.feedback.replace(/^\[.*?\]\n?/, "")}
              </p>
              <p className="text-xs text-muted-foreground">
                Reviewed {fmtDateTime(report.reviewed_at)}
              </p>
              <SignatureBlock record={report} />
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="border border-border rounded-2xl bg-card p-5 space-y-4 sticky top-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {isPending ? "Message Lead" : "Review Recorded"}
            </h3>
            <FormField label="Select Lead">
              <select
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="input-base"
                disabled={!isPending}
              >
                {selectableLeads.length === 0 && (
                  <option value={report.author_staff_id}>
                    {report.author_name ?? "Report author"}
                  </option>
                )}
                {selectableLeads.map((s) => (
                  <option key={s.staff_id} value={s.staff_id}>
                    {s.full_name}
                    {s.position ? ` — ${s.position}` : ""}
                    {s.department_code ? ` (${s.department_code})` : ""}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Review outcome">
              <div className="flex gap-2">
                <button
                  onClick={() => setOutcome("correct")}
                  disabled={!isPending}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border ${outcome === "correct" ? "border-[#008A65] bg-[#008A65]/10 text-[#008A65]" : "border-border text-muted-foreground"}`}
                >
                  Report Correct
                </button>
                <button
                  onClick={() => setOutcome("refinements_needed")}
                  disabled={!isPending}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border ${outcome === "refinements_needed" ? "border-amber-500 bg-amber-500/10 text-amber-600" : "border-border text-muted-foreground"}`}
                >
                  Refinements Needed
                </button>
              </div>
            </FormField>
            <FormField label="Message">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                disabled={!isPending}
                className="input-base"
                placeholder="Write your review feedback to the Lead…"
              />
            </FormField>
            {isPending && outcome === "correct" && (
              <SignatureFields
                image={signature.image}
                onImage={signature.setImage}
                name={signature.name}
                onName={signature.setName}
                title={signature.title}
                onTitle={signature.setTitle}
                disabled={busy}
                note="Approving signs this report. Your signature stays on the document as it moves on."
              />
            )}
            {isPending ? (
              <PrimaryButton onClick={sendReview} disabled={busy} className="w-full">
                <Send className="w-4 h-4" /> {busy ? "Sending…" : "Send Review"}
              </PrimaryButton>
            ) : (
              <p className="text-xs text-muted-foreground">
                This report has already been reviewed. The Lead has been notified.
              </p>
            )}
            {emailStatus && (
              <div
                className={`text-xs p-3 rounded-lg ${emailStatus.includes("failed") ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"}`}
              >
                {emailStatus}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
