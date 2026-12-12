/**
 * FinancePayments — payment management linked to existing requisitions.
 *
 * Payment requests, vouchers, processing records, confirmation, references,
 * status, supporting receipts and payment history. Payments can be linked to
 * an existing approved requisition via requisition_id — no duplicate workflow.
 */
import { useState, useMemo, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
  Field,
} from "../ui-primitives";
import { CreditCard, Plus, X, RefreshCw, AlertCircle, CheckCircle2, Download } from "lucide-react";
import { TaskDocumentUploader } from "../staff/TaskDocumentUploader";
import type { TaskAttachment } from "../staff/use-task-attachments";
import type { FinanceExpansionData, FinancePaymentRow } from "./FinanceExpansionShared";
import { fmtMoney } from "./FinanceExpansionShared";
import type { FinanceRequisition } from "./FinanceShared";
import { fmtDate, fmtDateTime, inputCls, resolveStaffId } from "./FinanceShared";

const PAYMENT_STATUSES = [
  "requested",
  "voucher_prepared",
  "processed",
  "confirmed",
  "failed",
  "reversed",
];

export function FinancePayments({
  expansion,
  requisitions,
  onRefresh,
  refreshing,
}: {
  expansion: FinanceExpansionData;
  requisitions: FinanceRequisition[];
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { payments } = expansion;
  const [showForm, setShowForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [open, setOpen] = useState<FinancePaymentRow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const filtered = useMemo(
    () => (statusFilter === "all" ? payments : payments.filter((p) => p.status === statusFilter)),
    [payments, statusFilter],
  );

  const pending = payments.filter((p) => p.status !== "confirmed" && p.status !== "reversed");
  const confirmed = payments.filter((p) => p.status === "confirmed");
  const totalConfirmed = confirmed.reduce((s, p) => s + p.amount, 0);

  const reqById = useMemo(() => new Map(requisitions.map((r) => [r.id, r])), [requisitions]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Payment Management
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Payment requests, vouchers, processing, confirmation and receipts
          </p>
        </div>
        <div className="flex gap-2">
          <SecondaryButton onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </SecondaryButton>
          <PrimaryButton onClick={() => setShowForm(true)} icon={<Plus className="w-4 h-4" />}>
            New Payment
          </PrimaryButton>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            Pending Payments
          </p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{pending.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            Confirmed Payments
          </p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{confirmed.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">Total Paid Out</p>
          <p className="text-2xl font-bold text-foreground mt-1">{fmtMoney(totalConfirmed)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
        >
          <option value="all">All statuses</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <SectionCard title="Payment Records" icon={CreditCard}>
          <EmptyState
            message="No payment records match your filters"
            hint="Create payment requests and link them to approved requisitions. Process, confirm and attach receipts."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="Payment Records"
          icon={CreditCard}
          description={`${filtered.length} record(s)`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                  <th className="py-2 pr-3 font-semibold">Reference</th>
                  <th className="py-2 pr-3 font-semibold">Payee</th>
                  <th className="py-2 pr-3 font-semibold">Amount</th>
                  <th className="py-2 pr-3 font-semibold">Requisition</th>
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const req = p.requisition_id ? reqById.get(p.requisition_id) : null;
                  return (
                    <tr key={p.id} className="border-b border-border/60 hover:bg-muted/20">
                      <td className="py-2.5 pr-3 font-mono text-xs font-bold text-primary">
                        {p.payment_ref}
                      </td>
                      <td className="py-2.5 pr-3">{p.payee || "—"}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-medium">
                        {fmtMoney(p.amount, p.currency)}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {req ? req.reference : "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {fmtDate(p.payment_date)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge
                          status={p.status.replace("_", " ")}
                          className="text-[11px] !px-2 !py-0.5"
                        />
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => setOpen(p)}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {showForm && (
        <PaymentForm
          requisitions={requisitions.filter(
            (r) =>
              r.status === "Approved by Executive Director" || r.status === "Invoice Submitted",
          )}
          onClose={() => setShowForm(false)}
          onDone={(m) => {
            setMsg(m);
            setShowForm(false);
            onRefresh();
          }}
          onError={setErr}
        />
      )}

      {open && (
        <PaymentDetail
          row={open}
          requisition={open.requisition_id ? (reqById.get(open.requisition_id) ?? null) : null}
          onClose={() => setOpen(null)}
          onRefresh={onRefresh}
          onMessage={setMsg}
          onError={setErr}
        />
      )}
    </div>
  );
}

function PaymentForm({
  requisitions,
  onClose,
  onDone,
  onError,
}: {
  requisitions: FinanceRequisition[];
  onClose: () => void;
  onDone: (m: string) => void;
  onError: (e: string) => void;
}) {
  const [paymentRef, setPaymentRef] = useState(
    `PMT-${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
  );
  const [requisitionId, setRequisitionId] = useState("");
  const [procurementId, setProcurementId] = useState("");
  const [procurementChoices, setProcurementChoices] = useState<
    Array<{
      id: string;
      reference: string;
      title: string;
      department_code: string | null;
      invoice_amount: number;
      currency: string;
    }>
  >([]);
  const [procurementError, setProcurementError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const { data, error } = await (supabase as any).rpc("finance_eligible_procurements");
      if (!live) return;
      if (error) setProcurementError("Finance-linked procurement options are not available.");
      else setProcurementChoices(data ?? []);
    })();
    return () => {
      live = false;
    };
  }, []);
  const [voucherRef, setVoucherRef] = useState("");
  const [payee, setPayee] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("MWK");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    onError("");
    const amt = Number(amount);
    if (!paymentRef.trim()) {
      onError("Payment reference is required.");
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      onError("Enter an amount greater than zero.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await (supabase as any).from("emis_finance_payments").insert({
        payment_ref: paymentRef.trim(),
        requisition_id: requisitionId || null,
        procurement_request_id: procurementId || null,
        voucher_ref: voucherRef.trim(),
        payee: payee.trim(),
        amount: amt,
        currency,
        payment_method: paymentMethod,
        payment_reference: paymentReference.trim(),
        payment_date: paymentDate,
        status: "requested",
      });
      if (error) throw error;
      onDone("Payment request created.");
    } catch (e: any) {
      onError(e?.message ?? "Could not create the payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="font-bold text-foreground">New Payment Request</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <Field label="Linked Requisition (optional)">
            <select
              className={inputCls}
              value={requisitionId}
              onChange={(e) => setRequisitionId(e.target.value)}
            >
              <option value="">— None —</option>
              {requisitions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reference} — {r.title.slice(0, 40)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Linked procurement request (optional)">
            <select
              className={inputCls}
              value={procurementId}
              onChange={(e) => {
                const id = e.target.value;
                setProcurementId(id);
                const selected = procurementChoices.find((p) => p.id === id);
                if (selected) {
                  setCurrency(selected.currency);
                  setAmount(String(selected.invoice_amount));
                }
              }}
            >
              <option value="">No linked procurement request</option>
              {procurementChoices.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.reference} — {p.title.slice(0, 50)} ({p.currency}{" "}
                  {Number(p.invoice_amount).toLocaleString()})
                </option>
              ))}
            </select>
            {procurementError && <p className="text-xs text-destructive">{procurementError}</p>}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Payment Reference" required>
              <input
                className={inputCls}
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
              />
            </Field>
            <Field label="Voucher Reference">
              <input
                className={inputCls}
                value={voucherRef}
                onChange={(e) => setVoucherRef(e.target.value)}
                placeholder="PV-2026-001"
              />
            </Field>
          </div>
          <Field label="Payee">
            <input className={inputCls} value={payee} onChange={(e) => setPayee(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount" required>
              <input
                className={inputCls}
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Currency">
              <select
                className={inputCls}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="MWK">MWK</option>
                <option value="USD">USD</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Payment Method">
              <select
                className={inputCls}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option>Bank Transfer</option>
                <option>Cheque</option>
                <option>Mobile Money</option>
                <option>Cash</option>
              </select>
            </Field>
            <Field label="Payment Date">
              <input
                className={inputCls}
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Payment Reference / Cheque No.">
            <input
              className={inputCls}
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
            />
          </Field>
          <div className="flex gap-2 justify-end pt-2 border-t border-border">
            <SecondaryButton onClick={onClose} disabled={busy}>
              Cancel
            </SecondaryButton>
            <PrimaryButton onClick={submit} disabled={busy}>
              {busy ? "Saving…" : "Create Payment Request"}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaymentDetail({
  row,
  requisition,
  onClose,
  onRefresh,
  onMessage,
  onError,
}: {
  row: FinancePaymentRow;
  requisition: FinanceRequisition | null;
  onClose: () => void;
  onRefresh: () => void;
  onMessage: (m: string) => void;
  onError: (e: string) => void;
}) {
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const advance = async (newStatus: "voucher_prepared" | "processed" | "confirmed" | "failed") => {
    setBusy(true);
    onError("");
    try {
      const patch: Record<string, unknown> = { status: newStatus };
      if (newStatus === "confirmed") {
        if (!attachments[0] && !row.receipt_storage_path) {
          throw new Error("Attach the payment receipt before confirming disbursement.");
        }
        // The database, not the client, stamps the authorized confirmer and time.
        if (attachments[0]) {
          patch["receipt_storage_path"] = attachments[0].storagePath;
          patch["receipt_name"] = attachments[0].name;
        }
      }
      const { error } = await (supabase as any)
        .from("emis_finance_payments")
        .update(patch)
        .eq("id", row.id);
      if (error) throw error;
      onMessage(`Payment ${row.payment_ref} marked ${newStatus.replace("_", " ")}.`);
      onRefresh();
      onClose();
    } catch (e: any) {
      onError(e?.message ?? "Could not update the payment.");
    } finally {
      setBusy(false);
    }
  };

  const downloadReceipt = async () => {
    if (!row.receipt_storage_path) return;
    setDownloading(true);
    try {
      const { data, error } = await supabase.storage
        .from("emis-attachments")
        .createSignedUrl(row.receipt_storage_path, 300);
      if (error || !data?.signedUrl) return;
      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.download = row.receipt_name ?? "receipt";
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h3 className="font-bold text-foreground">{row.payment_ref}</h3>
            <p className="text-xs text-muted-foreground">{row.payee || "—"}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <Detail label="Amount" value={fmtMoney(row.amount, row.currency)} />
            <Detail label="Method" value={row.payment_method || "—"} />
            <Detail label="Payment Reference" value={row.payment_reference || "—"} />
            <Detail label="Voucher" value={row.voucher_ref || "—"} />
            <Detail label="Payment Date" value={fmtDate(row.payment_date)} />
            <Detail
              label="Confirmed"
              value={row.confirmed_at ? fmtDateTime(row.confirmed_at) : "—"}
            />
            <Detail label="Status" value={row.status.replace("_", " ")} />
            <Detail label="Linked Requisition" value={requisition ? requisition.reference : "—"} />
          </div>

          {row.status === "confirmed" && row.receipt_storage_path ? (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="text-sm flex-1">{row.receipt_name ?? "Receipt attached"}</span>
              <button
                onClick={downloadReceipt}
                disabled={downloading}
                className="text-xs font-semibold text-primary hover:underline disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 inline" /> Download
              </button>
            </div>
          ) : (
            <>
              {row.status !== "confirmed" && (
                <div className="rounded-lg border border-border p-3 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Attach Receipt (for confirmation)
                  </p>
                  <TaskDocumentUploader
                    attachments={attachments}
                    onAttachmentsChange={setAttachments}
                    folder="finance-receipts"
                    compact
                  />
                </div>
              )}
            </>
          )}

          {row.notes && <p className="text-muted-foreground">{row.notes}</p>}

          <div className="flex flex-wrap gap-2 justify-end pt-2 border-t border-border">
            {row.status === "requested" && (
              <PrimaryButton onClick={() => advance("voucher_prepared")} disabled={busy}>
                Prepare Voucher
              </PrimaryButton>
            )}
            {row.status === "voucher_prepared" && (
              <PrimaryButton onClick={() => advance("processed")} disabled={busy}>
                Mark Processed
              </PrimaryButton>
            )}
            {row.status === "processed" && (
              <PrimaryButton onClick={() => advance("confirmed")} disabled={busy}>
                Confirm Payment
              </PrimaryButton>
            )}
            {row.status !== "confirmed" && row.status !== "failed" && (
              <SecondaryButton onClick={() => advance("failed")} disabled={busy}>
                Mark Failed
              </SecondaryButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="text-foreground mt-0.5">{value}</p>
    </div>
  );
}
