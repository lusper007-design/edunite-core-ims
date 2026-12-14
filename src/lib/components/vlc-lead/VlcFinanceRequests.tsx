import { HistoryView } from "@/lib/components/HistoryView";
/**
 * VlcFinanceRequests — VLC Lead submits financial requisitions to the Finance
 * Lead (CFO).
 *
 * Reuses the existing EMIS cross-department request architecture: a financial
 * requisition is an emis_cross_dept_requests row with
 * receiving_department_code = 'FD' (Finance Department). The CFO receives it in
 * the Finance Lead Dashboard → Requisitions. Feedback, the ED's decision, and
 * the invoice status all flow back to the VLC Lead on the same record — no
 * duplicate systems, no separate finance table.
 *
 * The originating department is resolved dynamically from the authenticated
 * VLC Lead's emis_staff row (department_code), so the row-level INSERT policy
 * (originating_department_code must match the caller's department) always
 * holds — no hard-coded department code.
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
import { Wallet, Send, AlertCircle, RefreshCw, Paperclip, RotateCcw } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { dispatchWorkflowNotificationFn } from "@/lib/staff-submission-notifications.functions";
import { TaskDocumentUploader } from "../staff/TaskDocumentUploader";
import { type TaskAttachment } from "../staff/use-task-attachments";
import { resolveStaffId, fmtDate, fmtDateTime, inputCls } from "./vlcShared";
import { SignatureBlock } from "../signatures/DocumentSignature";
import { FINANCE_DEPT } from "../finance-lead/FinanceShared";

interface FinanceRow {
  id: string;
  reference: string;
  title: string;
  amount: number | null;
  currency: string | null;
  description: string | null;
  status: string;
  cfo_comments: string | null;
  ed_decision: string | null;
  ed_feedback: string | null;
  invoice_reference: string | null;
  invoice_submitted_at: string | null;
  comments: any[] | null;
  created_at: string;
  /** The Executive's approval signature, carried on the document itself. */
  signature_image: string | null;
  signature_name: string | null;
  signature_title: string | null;
  signature_provider: string | null;
  signature_reference: string | null;
  signed_at: string | null;
}

const CURRENCIES = ["USD", "KES", "EUR", "GBP", "MWK"];

function refGen(): string {
  return `E2S-FIN-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
}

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

export function VlcFinanceRequests() {
  const dispatch = useServerFn(dispatchWorkflowNotificationFn);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [deptCode, setDeptCode] = useState<string | null>(null);
  const [history, setHistory] = useState<FinanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);

  // Resubmit (revise) state for returned requisitions
  const [revise, setRevise] = useState<FinanceRow | null>(null);
  const [revTitle, setRevTitle] = useState("");
  const [revPurpose, setRevPurpose] = useState("");
  const [revAmount, setRevAmount] = useState("");
  const [revCurrency, setRevCurrency] = useState("USD");
  const [revAttachments, setRevAttachments] = useState<TaskAttachment[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const id = await resolveStaffId();
      if (!active) return;
      setStaffId(id);
      if (id) {
        const { data: staff } = await supabase
          .from("emis_staff")
          .select("department_code")
          .eq("staff_id", id)
          .maybeSingle();
        if (active) setDeptCode((staff?.department_code as string) ?? null);
      }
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
    setError(null);
    try {
      const { data, error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .select(
          "id, reference, title, amount, currency, description, status, cfo_comments, ed_decision, ed_feedback, invoice_reference, invoice_submitted_at, comments, created_at, signature_image, signature_name, signature_title, signature_provider, signature_reference, signed_at",
        )
        .eq("created_by_staff_id", staffId)
        .eq("receiving_department_code", FINANCE_DEPT)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      setHistory((data ?? []) as FinanceRow[]);
    } catch (e: any) {
      setError(e?.message ?? "Could not load finance requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffId]);

  const submit = async () => {
    setFormErr(null);
    setMsg(null);
    if (!staffId || !deptCode) {
      setFormErr("Your staff profile could not be resolved. Reopen the dashboard and try again.");
      return;
    }
    if (!title.trim() || !purpose.trim() || !amount) {
      setFormErr("Title, purpose, and amount are required.");
      return;
    }
    const amt = Number(amount);
    if (Number.isNaN(amt) || amt <= 0) {
      setFormErr("Amount must be a positive number.");
      return;
    }
    setBusy(true);
    try {
      const reference = refGen();
      const { data: savedRequest, error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .insert({
          reference,
          title: title.trim(),
          description: purpose.trim(),
          amount: amt,
          currency,
          originating_department_code: deptCode,
          receiving_department_code: FINANCE_DEPT,
          created_by_staff_id: staffId,
          priority: "Normal",
          status: "Submitted",
          supporting_docs: attachmentMeta(attachments),
        })
        .select("id")
        .single();
      if (error) throw error;

      // Notify the Finance Department (CFO / Finance Lead) in-app.
      void dispatch({
        data: {
          departmentCode: FINANCE_DEPT,
          type: "cross_dept_request",
          recordId: savedRequest.id,
          recordType: "finance_requisition",
          message: `New financial requisition ${reference} (${currency} ${amt.toLocaleString()}) from VLC: "${title.trim().slice(0, 120)}".`,
        },
      }).catch(() => {});

      setMsg(`Financial requisition ${reference} submitted to the Finance Lead (CFO).`);
      setTitle("");
      setPurpose("");
      setAmount("");
      setAttachments([]);
      void loadHistory();
    } catch (e: any) {
      setFormErr(e?.message ?? "Could not submit the finance request.");
    } finally {
      setBusy(false);
    }
  };

  const openRevise = (r: FinanceRow) => {
    setRevise(r);
    setRevTitle(r.title);
    setRevPurpose(r.description ?? "");
    setRevAmount(r.amount != null ? String(r.amount) : "");
    setRevCurrency(r.currency ?? "USD");
    setRevAttachments([]);
    setFormErr(null);
    setMsg(null);
  };

  const resubmit = async () => {
    if (!revise || !staffId) return;
    setFormErr(null);
    setMsg(null);
    if (!revTitle.trim() || !revPurpose.trim() || !revAmount) {
      setFormErr("Title, purpose, and amount are required.");
      return;
    }
    const amt = Number(revAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      setFormErr("Amount must be a positive number.");
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const existingComments = Array.isArray((revise as any).comments)
        ? (revise as any).comments
        : [];
      const patch: Record<string, unknown> = {
        title: revTitle.trim(),
        description: revPurpose.trim(),
        amount: amt,
        currency: revCurrency,
        status: "Resubmitted",
        updated_at: nowIso,
        // Clear the prior CFO/ED state so the requisition is reviewed fresh.
        cfo_comments: null,
        forwarded_to_ed_at: null,
        ed_decision: null,
        ed_decision_at: null,
        ed_decided_by_staff_id: null,
        ed_feedback: null,
        comments: [
          ...existingComments,
          {
            author: "VLC Lead",
            at: nowIso,
            action: "resubmitted",
            message: "Requisition revised and resubmitted to the Finance Lead (CFO).",
          },
        ],
      };
      if (revAttachments.length > 0) {
        patch["supporting_docs"] = attachmentMeta(revAttachments);
      }
      const { error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .update(patch)
        .eq("id", revise.id);
      if (error) throw error;

      void dispatch({
        data: {
          departmentCode: FINANCE_DEPT,
          type: "cross_dept_update",
          recordId: revise.id,
          recordType: "finance_requisition",
          message: `Requisition ${revise.reference} was revised and resubmitted by the VLC Lead.`,
        },
      }).catch(() => {});

      setMsg(`Requisition ${revise.reference} resubmitted to the Finance Lead (CFO).`);
      setRevise(null);
      void loadHistory();
    } catch (e: any) {
      setFormErr(e?.message ?? "Could not resubmit the requisition.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Finance Requests
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Submit financial requisitions to the Finance Lead (CFO) for review and forwarding to the
            Executive Director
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
      {error && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Request form */}
        <SectionCard title="New Finance Requisition" icon={Wallet}>
          <div className="space-y-3">
            <Field label="Request Title" required>
              <input
                className={inputCls}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. VLC learner engagement materials"
              />
            </Field>
            <Field label="Purpose / Justification" required>
              <textarea
                className={`${inputCls} min-h-[80px] resize-none`}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Explain why this request is needed"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" required>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputCls}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
              </Field>
              <Field label="Currency">
                <select
                  className={inputCls}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                <Paperclip className="h-3 w-3" /> Supporting Attachments (optional)
              </div>
              <TaskDocumentUploader
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                folder="vlc-finance"
                compact
              />
            </div>
            {formErr && !revise && (
              <div className="flex items-center gap-1.5 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" /> {formErr}
              </div>
            )}
            <PrimaryButton onClick={submit} disabled={busy} icon={<Send className="w-4 h-4" />}>
              {busy ? "Submitting…" : "Submit Requisition"}
            </PrimaryButton>
          </div>
        </SectionCard>

        {/* History */}
        <SectionCard title="My Finance Requests" icon={Wallet}>
          {loading ? (
            <p className="text-sm text-muted-foreground text-center py-6">Loading…</p>
          ) : history.length === 0 ? (
            <EmptyState
              message="No finance requests yet"
              hint="Submitted requisitions and Finance / Executive feedback appear here."
            />
          ) : (
            <HistoryView
              section="finance-requests"
              rows={history}
              entry={(r) =>
                String([r.id, r.status, r.comments?.length, r.invoice_submitted_at].join("|"))
              }
            >
              {(visible, remove) => (
                <div className="space-y-2.5">
                  {visible.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-border/70 p-3 [overflow-wrap:anywhere]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 [overflow-wrap:anywhere]">
                          <p className="text-sm font-semibold text-foreground">{r.title}</p>
                          <p className="text-xs text-muted-foreground font-mono">{r.reference}</p>
                        </div>
                        {remove(r, r.title)}
                      </div>
                      <StatusBadge
                        status={r.status}
                        className="text-[11px] !px-2 !py-0.5 !whitespace-normal"
                      />
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                        <span>
                          {r.currency ?? ""}{" "}
                          {r.amount != null ? Number(r.amount).toLocaleString() : "—"}
                        </span>
                        <span>{fmtDate(r.created_at)}</span>
                      </div>
                      {r.cfo_comments && (
                        <p className="text-xs text-foreground mt-1.5 border-t border-border/40 pt-1.5">
                          <span className="font-semibold text-muted-foreground">CFO: </span>
                          {r.cfo_comments}
                        </p>
                      )}
                      {Array.isArray(r.comments) &&
                        r.comments.filter((c: any) => c.author && c.author !== "VLC Lead").length >
                          0 && (
                          <div className="text-xs mt-1.5 border-t border-border/40 pt-1.5 space-y-1">
                            {r.comments
                              .filter((c: any) => c.author && c.author !== "VLC Lead")
                              .map((c: any, i: number) => (
                                <p key={i} className="text-foreground">
                                  <span className="font-semibold text-muted-foreground">
                                    {c.author}:
                                  </span>{" "}
                                  {c.message}
                                  <span className="text-muted-foreground/70">
                                    {" "}
                                    · {fmtDateTime(c.at)}
                                  </span>
                                </p>
                              ))}
                          </div>
                        )}
                      {r.ed_decision && (
                        <p className="text-xs mt-1">
                          <span className="font-semibold text-muted-foreground">ED decision: </span>
                          <span
                            className={
                              r.ed_decision === "Approved"
                                ? "text-emerald-600 font-semibold"
                                : r.ed_decision === "Rejected"
                                  ? "text-rose-600 font-semibold"
                                  : "text-amber-600 font-semibold"
                            }
                          >
                            {r.ed_decision}
                          </span>
                          {r.ed_feedback && (
                            <span className="text-muted-foreground"> — {r.ed_feedback}</span>
                          )}
                        </p>
                      )}
                      {r.invoice_submitted_at && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                          Invoice {r.invoice_reference ?? ""} submitted{" "}
                          {fmtDate(r.invoice_submitted_at)}
                        </p>
                      )}
                      {r.signed_at && (
                        <SignatureBlock
                          record={{
                            signature_image: r.signature_image,
                            signature_name: r.signature_name,
                            signature_title: r.signature_title,
                            signature_provider: r.signature_provider,
                            signature_reference: r.signature_reference,
                            signed_at: r.signed_at,
                          }}
                          className="mt-2"
                        />
                      )}
                      {(r.status === "Returned for Correction" ||
                        r.status === "Returned by Executive Director") && (
                        <div className="mt-2 pt-2 border-t border-border/60">
                          <SecondaryButton
                            size="sm"
                            onClick={() => openRevise(r)}
                            icon={<RotateCcw className="w-3.5 h-3.5" />}
                          >
                            Revise &amp; Resubmit
                          </SecondaryButton>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </HistoryView>
          )}
        </SectionCard>
      </div>

      {revise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="min-w-0">
                <h3 className="font-bold text-foreground">Revise &amp; Resubmit</h3>
                <p className="text-xs text-muted-foreground font-mono">{revise.reference}</p>
              </div>
              <button
                onClick={() => setRevise(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3">
              {revise.cfo_comments && (
                <div className="rounded-lg bg-muted/40 p-3 text-sm">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                    CFO correction request
                  </p>
                  <p className="text-foreground mt-0.5 whitespace-pre-wrap">
                    {revise.cfo_comments}
                  </p>
                </div>
              )}
              <Field label="Request Title" required>
                <input
                  className={inputCls}
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                />
              </Field>
              <Field label="Purpose / Justification" required>
                <textarea
                  className={`${inputCls} min-h-[80px] resize-none`}
                  value={revPurpose}
                  onChange={(e) => setRevPurpose(e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount" required>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputCls}
                    value={revAmount}
                    onChange={(e) => setRevAmount(e.target.value)}
                  />
                </Field>
                <Field label="Currency">
                  <select
                    className={inputCls}
                    value={revCurrency}
                    onChange={(e) => setRevCurrency(e.target.value)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  <Paperclip className="h-3 w-3" /> Replacement Attachments (optional)
                </div>
                <TaskDocumentUploader
                  attachments={revAttachments}
                  onAttachmentsChange={setRevAttachments}
                  folder="vlc-finance"
                  compact
                />
              </div>
              {formErr && (
                <div className="flex items-center gap-1.5 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" /> {formErr}
                </div>
              )}
              <div className="flex gap-2 justify-end pt-2 border-t border-border">
                <SecondaryButton onClick={() => setRevise(null)} disabled={busy}>
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  onClick={resubmit}
                  disabled={busy}
                  icon={<Send className="w-4 h-4" />}
                >
                  {busy ? "Resubmitting…" : "Resubmit Requisition"}
                </PrimaryButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
