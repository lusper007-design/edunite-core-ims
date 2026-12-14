import { RequisitionReader } from "../finance-lead/RequisitionReader";
/**
 * ExecutiveRequest — the Executive Director's financial requisition
 * detail view. Split out of ExecutiveFinanceRequisitions to keep each module
 * focused.
 *
 * Receives the requisition and action callbacks from the parent (which owns
 * the DB writes + notifications). Renders the original VLC request, CFO
 * review, the ED decision actions, the invoice-request action, and the
 * submitted-invoice review/feedback surface.
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Field, PrimaryButton, SecondaryButton } from "../ui-primitives";
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Send,
  Receipt,
  Download,
  AlertCircle,
} from "lucide-react";
import type { FinanceRequisition } from "../finance-lead/FinanceShared";
import { fmtDateTime, inputCls } from "../finance-lead/FinanceShared";
import {
  SignatureAction,
  SignatureBlock,
  SignatureFields,
  isSigned,
  useSignatureDraft,
} from "../signatures/DocumentSignature";

const ATTACHMENT_BUCKET = "emis-attachments";

export interface ExecFinanceActions {
  onDecide: (
    req: FinanceRequisition,
    mode: "approve" | "reject" | "return",
    comment: string,
    /** Present only for an approval — the signature travels with the document. */
    signature?: { image: string; name: string; title: string },
  ) => Promise<boolean>;
  onRequestInvoice: (req: FinanceRequisition, instructions: string) => void;
  onInvoiceFeedback: (req: FinanceRequisition, feedback: string, acknowledge: boolean) => void;
  /** Send a free-form message to the Finance Lead (CFO) at any workflow stage. */
  onMessageCfo: (req: FinanceRequisition, message: string) => Promise<boolean | undefined>;
}

export function ExecutiveRequest({
  req,
  onClose,
  actions,
  busy,
  err,
  msg,
}: {
  req: FinanceRequisition;
  onClose: () => void;
  actions: ExecFinanceActions;
  busy: boolean;
  err: string | null;
  msg: string | null;
}) {
  const signature = useSignatureDraft();
  const [signErr, setSignErr] = useState<string | null>(null);
  const [signNote, setSignNote] = useState<string | null>(null);
  const [decisionComment, setDecisionComment] = useState("");
  const [invoiceInstructions, setInvoiceInstructions] = useState("");
  const [invoiceFeedback, setInvoiceFeedback] = useState("");
  const [cfoMessage, setCfoMessage] = useState("");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  const isAwaitingDecision = req.status === "Forwarded to Executive Director";
  const isApproved =
    req.status === "Approved by Executive Director" || req.ed_decision === "Approved";
  const isRejected = req.status === "Rejected by Executive Director";
  const isReturned = req.status === "Returned by Executive Director";
  const invoiceRequested = req.status === "Invoice Requested" || !!req.invoice_requested_at;
  const invoiceSubmitted = !!req.invoice_submitted_at;

  const downloadInvoice = async () => {
    setDownloadErr(null);
    if (!req.invoice_storage_path) {
      setDownloadErr("No invoice document is attached.");
      return;
    }
    try {
      const { data, error } = await supabase.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrl(req.invoice_storage_path, 300);
      if (error || !data?.signedUrl) {
        setDownloadErr(error?.message ?? "Could not generate a download link.");
        return;
      }
      setDownloadUrl(data.signedUrl);
      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.download = req.invoice_reference || "invoice";
      a.rel = "noopener";
      a.target = "_blank";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e: any) {
      setDownloadErr(e?.message ?? "Could not download the invoice.");
    }
  };

  return (
    <RequisitionReader req={req} onClose={onClose}>
      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {err && (
        <div className="flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" /> {err}
        </div>
      )}

      {/* The signature stays on the document once approved. */}
      <SignatureBlock record={req} className="mt-3" />

      <details>
        <summary className="cursor-pointer py-3 text-sm font-semibold text-primary">
          Message Finance Lead
        </summary>
        <div className="flex items-end gap-2">
          <textarea
            maxLength={1000}
            aria-label="Message Finance Lead"
            rows={2}
            className={inputCls + " min-w-0 flex-1"}
            value={cfoMessage}
            onChange={(e) => setCfoMessage(e.target.value)}
            placeholder="Write a message…"
          />
          <PrimaryButton
            className="!w-11 !px-0 shrink-0"
            aria-label="Send to CFO"
            disabled={busy || !cfoMessage.trim()}
            onClick={async () => {
              if (await actions.onMessageCfo(req, cfoMessage)) setCfoMessage("");
            }}
          >
            <Send className="size-4" />
          </PrimaryButton>
        </div>
      </details>
      {/* ED decision actions */}
      {isAwaitingDecision && (
        <div className="space-y-3 border-t border-border pt-4">
          <Field
            label="Decision Comments"
            hint="Required for Reject / Return. Visible to the CFO and the requesting Lead."
          >
            <textarea
              className={`${inputCls} min-h-[80px] resize-none`}
              value={decisionComment}
              onChange={(e) => setDecisionComment(e.target.value)}
              placeholder="Add decision notes for the Finance Lead and requesting department…"
            />
          </Field>
          <SignatureFields
            image={signature.image}
            onImage={signature.setImage}
            name={signature.name}
            onName={signature.setName}
            title={signature.title}
            onTitle={signature.setTitle}
            disabled={busy}
            note="Approving signs this requisition. Your signature stays on the document as it moves to Finance and the requesting department."
          />
          {signErr && (
            <p role="alert" className="text-xs text-destructive">
              {signErr}
            </p>
          )}
          <div className="flex flex-wrap gap-2 justify-end [&>button]:flex-auto [&>button]:!px-2 [&>button]:!text-sm">
            <SecondaryButton
              onClick={() => actions.onDecide(req, "return", decisionComment)}
              disabled={busy || !decisionComment.trim()}
              icon={<RotateCcw className="w-4 h-4" />}
            >
              Return
            </SecondaryButton>
            <SecondaryButton
              onClick={() => actions.onDecide(req, "reject", decisionComment)}
              disabled={busy || !decisionComment.trim()}
              icon={<XCircle className="w-4 h-4" />}
            >
              Reject
            </SecondaryButton>
            <PrimaryButton
              onClick={async () => {
                if (!signature.ready) {
                  setSignErr("Sign the document before approving it.");
                  return;
                }
                setSignErr(null);
                const ok = await actions.onDecide(req, "approve", decisionComment, {
                  image: signature.image ?? "",
                  name: signature.name,
                  title: signature.title,
                });
                if (ok) signature.reset();
              }}
              disabled={busy || !signature.ready}
              icon={<CheckCircle2 className="w-4 h-4" />}
            >
              Approve &amp; Sign
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* Request invoice (approved, not yet requested) */}
      {isApproved && !invoiceRequested && !isRejected && !isReturned && (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400 font-semibold">
            <CheckCircle2 className="w-4 h-4" /> Approved — eligible for an invoice request
          </div>
          {/* An approval recorded before signing can still be signed here. */}
          {!isSigned(req) && (
            <SignatureAction
              type="finance_requisition"
              id={req.id}
              hashParts={[req.reference, req.title, req.amount != null ? String(req.amount) : null]}
              label="Sign approved requisition"
              onSigned={() => setSignNote("Signature recorded on the document.")}
            />
          )}
          {signNote && <p className="text-xs text-emerald-700 dark:text-emerald-300">{signNote}</p>}
          <Field label="Instructions to CFO (optional)">
            <textarea
              className={`${inputCls} min-h-[70px] resize-none`}
              value={invoiceInstructions}
              onChange={(e) => setInvoiceInstructions(e.target.value)}
              placeholder="e.g. Please submit the vendor invoice for the approved amount…"
            />
          </Field>
          <div className="flex justify-end">
            <PrimaryButton
              onClick={() => actions.onRequestInvoice(req, invoiceInstructions)}
              disabled={busy}
              icon={<Receipt className="w-4 h-4" />}
            >
              Request Invoice
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* Invoice request summary */}
      {invoiceRequested && !invoiceSubmitted && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          <p className="text-[11px] font-semibold uppercase text-primary">Invoice Requested</p>
          <p className="text-foreground mt-0.5">
            Requested {fmtDateTime(req.invoice_requested_at)}. Awaiting the Finance Lead (CFO) to
            submit the invoice.
          </p>
          {req.invoice_request_instructions && (
            <p className="text-xs text-muted-foreground mt-1">
              Your instructions: {req.invoice_request_instructions}
            </p>
          )}
        </div>
      )}

      {/* Submitted invoice + feedback */}
      {invoiceSubmitted && (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="rounded-lg border border-border p-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">
              Submitted Invoice
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Detail label="Invoice Number" value={req.invoice_reference ?? "—"} />
              <Detail label="Submitted" value={fmtDateTime(req.invoice_submitted_at)} />
            </div>
            <div className="flex items-center gap-2">
              <SecondaryButton
                onClick={downloadInvoice}
                disabled={busy}
                icon={<Download className="w-4 h-4" />}
              >
                Download Document
              </SecondaryButton>
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noopener"
                  className="text-xs text-primary hover:underline"
                >
                  Open in new tab
                </a>
              )}
            </div>
            {downloadErr && (
              <p className="text-xs text-destructive flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5" /> {downloadErr}
              </p>
            )}
            {req.invoice_feedback && (
              <p className="text-xs text-muted-foreground mt-1">
                Previous feedback: {req.invoice_feedback}
              </p>
            )}
          </div>
          <Field label="Feedback to CFO (optional for acknowledgement)">
            <textarea
              className={`${inputCls} min-h-[70px] resize-none`}
              value={invoiceFeedback}
              onChange={(e) => setInvoiceFeedback(e.target.value)}
              placeholder="Clarification or correction notes for the Finance Lead…"
            />
          </Field>
          <div className="flex flex-wrap gap-2 justify-end [&>button]:flex-auto [&>button]:!px-2 [&>button]:!text-sm">
            <SecondaryButton
              onClick={() => actions.onInvoiceFeedback(req, invoiceFeedback, false)}
              disabled={busy || !invoiceFeedback.trim()}
              icon={<Send className="w-4 h-4" />}
            >
              Send Feedback
            </SecondaryButton>
            <PrimaryButton
              onClick={() => actions.onInvoiceFeedback(req, invoiceFeedback, true)}
              disabled={busy}
              icon={<CheckCircle2 className="w-4 h-4" />}
            >
              Acknowledge Receipt
            </PrimaryButton>
          </div>
        </div>
      )}
    </RequisitionReader>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground mt-0.5">{value}</p>
    </div>
  );
}
