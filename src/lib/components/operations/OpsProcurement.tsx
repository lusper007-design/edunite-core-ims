/**
 * Procurement workflow:
 * Departmental request → Operations review → Budget confirmation → Approval →
 * Supplier selection → Purchase order → Goods received → Invoice submission → Payment processing.
 * Each stage gate is enforced by the database; this view collects the evidence for each step.
 */
import { useMemo, useState, type FormEvent } from "react";
import { Plus, Check, XCircle, ArrowRight } from "lucide-react";
import type { OpsProcurement as Request, OpsDoc } from "./opsTypes";
import { DEPARTMENT_OPTIONS, PROCUREMENT_FLOW, PROCUREMENT_STAGES } from "./opsTypes";
import {
  daysFromToday,
  dbWrite,
  db,
  formatDate,
  formatDateTime,
  labelOf,
  money,
  nullIfEmpty,
  numOrNull,
  todayIso,
  type OpsWorkspace,
} from "./opsData";
import {
  btnDanger,
  btnGhost,
  btnPrimary,
  cardCls,
  DocList,
  DocUploader,
  FormGrid,
  inputCls,
  Labeled,
  Modal,
  Notice,
  OpsTable,
  useOpsAction,
} from "./opsUi";
import { StatusBadge } from "../ui-primitives";

type GateField =
  | "comment"
  | "budget_amount"
  | "budget_ref"
  | "approval_ref"
  | "supplier"
  | "po_no"
  | "po_value"
  | "gnote"
  | "inv_no"
  | "inv_amt"
  | "inv_date"
  | "pay_ref"
  | "pay_date";

/** Evidence collected when a request moves INTO each stage. */
const GATES: Record<string, { title: string; fields: GateField[] }> = {
  operations_review: { title: "Send to operations review", fields: ["comment"] },
  budget_confirmation: { title: "Start budget confirmation", fields: ["comment"] },
  approval: {
    title: "Confirm budget and send for approval",
    fields: ["budget_amount", "budget_ref", "comment"],
  },
  supplier_selection: { title: "Approved — select supplier", fields: ["approval_ref", "comment"] },
  purchase_order: {
    title: "Supplier selected — raise purchase order",
    fields: ["supplier", "comment"],
  },
  goods_received: {
    title: "Purchase order issued — record goods received",
    fields: ["po_no", "po_value", "gnote"],
  },
  invoice_submitted: {
    title: "Goods received — record invoice",
    fields: ["inv_no", "inv_amt", "inv_date"],
  },
  payment_processing: { title: "Invoice submitted — send for payment", fields: ["comment"] },
  paid: { title: "Payment processed — close request", fields: ["pay_ref", "pay_date"] },
};

const nextStageOf = (stage: string): string | null => {
  const i = PROCUREMENT_FLOW.indexOf(stage);
  return i >= 0 && i < PROCUREMENT_FLOW.length - 1 ? (PROCUREMENT_FLOW[i + 1] ?? null) : null;
};

export function OpsProcurement({ ws, reload }: { ws: OpsWorkspace; reload: () => Promise<void> }) {
  const [filter, setFilter] = useState("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const canManage = ws.me.canManageProcurement;

  const open = ws.procurement.filter((p) => p.stage !== "paid" && p.stage !== "rejected");
  const awaitingMe = canManage
    ? open.length
    : open.filter((p) => p.requested_by_staff_id === ws.me.staffId).length;
  const committed = open.reduce(
    (s, p) => s + Number(p.purchase_order_value ?? p.estimated_cost ?? 0),
    0,
  );
  const paidTotal = ws.procurement
    .filter((p) => p.stage === "paid")
    .reduce((s, p) => s + Number(p.invoice_amount ?? p.purchase_order_value ?? 0), 0);

  const rows = useMemo(() => {
    if (filter === "open")
      return ws.procurement.filter((p) => p.stage !== "paid" && p.stage !== "rejected");
    if (filter === "closed")
      return ws.procurement.filter((p) => p.stage === "paid" || p.stage === "rejected");
    return ws.procurement;
  }, [ws.procurement, filter]);

  const selected = ws.procurement.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={canManage ? "Open requests" : "My open requests"} value={awaitingMe} />
        <Stat label="Value in progress" value={money(committed)} />
        <Stat label="Paid" value={money(paidTotal)} />
        <Stat
          label="Requests overdue (30+ days idle)"
          value={
            ws.procurement.filter(
              (p) =>
                p.stage !== "paid" &&
                p.stage !== "rejected" &&
                (daysFromToday(p.created_at.slice(0, 10)) ?? 0) <= -30,
            ).length
          }
        />
      </div>

      <FlowStrip />

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {[
              { id: "open", label: "Open" },
              { id: "closed", label: "Closed" },
              { id: "all", label: "All" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${filter === t.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New departmental request
          </button>
        </div>

        <OpsTable
          empty="No procurement requests in this view."
          headers={[
            "Reference",
            "Request",
            "Department",
            "Requested by",
            "Stage",
            "Estimate",
            "Raised",
          ]}
          rows={rows.map((p) => [
            <button
              key="r"
              type="button"
              className="font-mono text-xs font-semibold text-primary hover:underline"
              onClick={() => setSelectedId(p.id)}
            >
              {p.reference}
            </button>,
            p.title,
            p.department_code ?? "—",
            p.requested_by_name ?? "—",
            <StatusBadge key="s" status={labelOf(PROCUREMENT_STAGES, p.stage)} />,
            money(p.estimated_cost, p.currency),
            formatDate(p.created_at.slice(0, 10)),
          ])}
        />
      </div>

      {selected && (
        <RequestDetail
          ws={ws}
          request={selected}
          canManage={canManage}
          onClose={() => setSelectedId(null)}
          onSaved={reload}
        />
      )}
      {creating && <NewRequestForm ws={ws} onClose={() => setCreating(false)} onSaved={reload} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={`${cardCls} p-4`}>
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-bold text-foreground">{value}</div>
    </div>
  );
}

function FlowStrip() {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card p-3">
      <ol className="flex min-w-max items-center gap-1 text-xs">
        {PROCUREMENT_FLOW.map((s, i) => (
          <li key={s} className="flex items-center gap-1">
            <span className="rounded-full border border-border bg-muted/40 px-2.5 py-1 font-medium text-foreground">
              {i + 1}. {labelOf(PROCUREMENT_STAGES, s)}
            </span>
            {i < PROCUREMENT_FLOW.length - 1 && (
              <ArrowRight className="h-3 w-3 text-muted-foreground" />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function RequestDetail({
  ws,
  request,
  canManage,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  request: Request;
  canManage: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [advanceTo, setAdvanceTo] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [docs, setDocs] = useState<OpsDoc[]>(request.documents);
  const { busy, flash, run } = useOpsAction(onSaved);
  const closed = request.stage === "paid" || request.stage === "rejected";
  const next = nextStageOf(request.stage);
  const currentIdx = PROCUREMENT_FLOW.indexOf(request.stage);

  const saveDocs = (next: OpsDoc[]) => {
    setDocs(next);
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_procurement_requests").update({ documents: next }).eq("id", request.id),
      );
      if (!ok) throw new Error("Documents could not be saved.");
    }, "Documents saved.");
  };

  return (
    <div className={`${cardCls} p-4 space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-mono text-xs font-semibold text-primary">{request.reference}</div>
          <h3 className="text-base font-bold text-foreground">{request.title}</h3>
          <p className="text-xs text-muted-foreground">
            {request.department_code ?? "—"} · Requested by {request.requested_by_name ?? "—"} ·
            Estimate {money(request.estimated_cost, request.currency)}
          </p>
          {request.description && <p className="text-sm text-foreground">{request.description}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge status={labelOf(PROCUREMENT_STAGES, request.stage)} />
          <button type="button" className={btnGhost} onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <ol className="grid grid-cols-2 md:grid-cols-5 gap-1.5 text-[11px]">
        {PROCUREMENT_FLOW.map((s, i) => {
          const done = currentIdx >= 0 && i < currentIdx;
          const active = s === request.stage;
          return (
            <li
              key={s}
              className={`rounded-md border px-2 py-1.5 ${active ? "border-primary bg-primary/10 font-semibold text-primary" : done ? "border-border bg-muted/50 text-foreground" : "border-border text-muted-foreground"}`}
            >
              {done ? <Check className="mr-1 inline h-3 w-3" /> : null}
              {labelOf(PROCUREMENT_STAGES, s)}
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <Facts request={request} />
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Documents
          </h4>
          {canManage ? (
            <DocUploader
              folder="procurement"
              docs={docs}
              onChange={saveDocs}
              label="Quotes, specs, PO, delivery note, invoice"
            />
          ) : (
            <DocList docs={docs} />
          )}
        </div>
      </div>

      {request.rejection_reason && (
        <Notice tone="error" text={`Rejected: ${request.rejection_reason}`} />
      )}

      {canManage && !closed && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {next && (
            <button type="button" className={btnPrimary} onClick={() => setAdvanceTo(next)}>
              <ArrowRight className="h-4 w-4" /> {GATES[next]?.title ?? "Advance"}
            </button>
          )}
          <button type="button" className={btnDanger} onClick={() => setRejecting(true)}>
            <XCircle className="h-4 w-4" /> Reject request
          </button>
        </div>
      )}
      {flash && <Notice tone={flash.tone} text={flash.text} />}

      <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
        Audit trail
      </h4>
      <OpsTable
        empty="No movement recorded yet."
        headers={["When", "From", "To", "By", "Note"]}
        rows={[...request.history]
          .reverse()
          .map((h) => [
            formatDateTime(h.at),
            h.from ? labelOf(PROCUREMENT_STAGES, h.from) : "—",
            labelOf(PROCUREMENT_STAGES, h.to ?? null),
            h.by ?? "—",
            h.note ?? "—",
          ])}
      />

      {advanceTo && (
        <AdvanceForm
          ws={ws}
          request={request}
          target={advanceTo}
          onClose={() => setAdvanceTo(null)}
          onSaved={onSaved}
        />
      )}
      {rejecting && (
        <RejectForm request={request} onClose={() => setRejecting(false)} onSaved={onSaved} />
      )}
    </div>
  );
}

function Facts({ request }: { request: Request }) {
  const rows: [string, string | null | undefined][] = [
    ["Budget reference", request.budget_reference],
    [
      "Confirmed budget",
      request.budget_confirmed_amount
        ? money(request.budget_confirmed_amount, request.currency)
        : null,
    ],
    ["Approval reference", request.approval_reference],
    ["Supplier", request.supplier_name],
    ["Purchase order", request.purchase_order_no],
    [
      "Goods received",
      request.goods_received_at ? formatDateTime(request.goods_received_at) : null,
    ],
    [
      "Invoice",
      request.invoice_number
        ? `${request.invoice_number} · ${money(request.invoice_amount, request.currency)}`
        : null,
    ],
    ["Payment reference", request.payment_reference],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] font-semibold text-muted-foreground">{k}</dt>
          <dd className="text-foreground">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function AdvanceForm({
  ws,
  request,
  target,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  request: Request;
  target: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const gate = GATES[target] ?? { title: "Advance", fields: ["comment"] as GateField[] };
  const [v, setV] = useState({
    comment: request.operations_comment ?? "",
    budget_amount: request.budget_confirmed_amount ? String(request.budget_confirmed_amount) : "",
    budget_id: request.budget_id ?? "",
    approval_ref: request.approval_reference ?? "",
    supplier: request.supplier_id ?? "",
    po_no: request.purchase_order_no ?? "",
    po_value: request.purchase_order_value ? String(request.purchase_order_value) : "",
    gnote: request.goods_received_note ?? "",
    inv_no: request.invoice_number ?? "",
    inv_amt: request.invoice_amount ? String(request.invoice_amount) : "",
    inv_date: request.invoice_date ?? todayIso(),
    payment_id: request.payment_id ?? "",
    pay_date: request.payment_date ?? todayIso(),
  });
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((p) => ({ ...p, [k]: e.target.value }));
  const has = (f: GateField) => gate.fields.includes(f);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(
      async () => {
        const payload: Record<string, unknown> = {
          stage: target,
          operations_comment: nullIfEmpty(v.comment),
        };
        if (has("budget_amount")) payload["budget_confirmed_amount"] = numOrNull(v.budget_amount);
        if (has("budget_ref")) {
          payload["budget_id"] = v.budget_id || null;
          payload["budget_reference"] = v.budget_id || null;
        }
        if (has("approval_ref")) payload["approval_reference"] = nullIfEmpty(v.approval_ref);
        if (has("supplier")) payload["supplier_id"] = nullIfEmpty(v.supplier);
        if (has("po_no")) payload["purchase_order_no"] = nullIfEmpty(v.po_no);
        if (has("po_value")) payload["purchase_order_value"] = numOrNull(v.po_value);
        if (has("gnote")) payload["goods_received_note"] = nullIfEmpty(v.gnote);
        if (has("inv_no")) payload["invoice_number"] = nullIfEmpty(v.inv_no);
        if (has("inv_amt")) payload["invoice_amount"] = numOrNull(v.inv_amt);
        if (has("inv_date")) payload["invoice_date"] = v.inv_date || null;
        if (has("pay_ref")) {
          const match = ws.confirmedPayments.find((p) => p.id === v.payment_id);
          payload["payment_id"] = v.payment_id || null;
          payload["payment_reference"] = match?.payment_reference ?? null;
          payload["payment_date"] = match?.payment_date ?? null;
        }
        if (has("pay_date")) payload["payment_date"] = v.pay_date || null;
        const ok = await dbWrite(
          db.from("ops_procurement_requests").update(payload).eq("id", request.id),
        );
        if (!ok) throw new Error("The stage could not be advanced.");
        onClose();
      },
      `Moved to ${labelOf(PROCUREMENT_STAGES, target)}.`,
    );
  };

  return (
    <Modal
      title={gate.title}
      description={`${request.reference} · ${request.title}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          {has("budget_amount") && (
            <Labeled label="Confirmed budget amount" required>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                className={inputCls}
                value={v.budget_amount}
                onChange={set("budget_amount")}
              />
            </Labeled>
          )}
          {has("budget_ref") && (
            <Labeled label="Approved Finance budget" required>
              <select required className={inputCls} value={v.budget_id} onChange={set("budget_id")}>
                <option value="">Select a verified budget allocation</option>
                {ws.approvedBudgets
                  .filter(
                    (b) =>
                      b.currency === request.currency &&
                      (!b.department_code || b.department_code === request.department_code),
                  )
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} · {b.fiscal_year} · {b.currency}{" "}
                      {Number(b.approved_limit).toLocaleString()}
                    </option>
                  ))}
              </select>
            </Labeled>
          )}
          {has("approval_ref") && (
            <Labeled label="Approval reference" required span>
              <input
                required
                className={inputCls}
                value={v.approval_ref}
                onChange={set("approval_ref")}
                placeholder="Minute or approval number"
              />
            </Labeled>
          )}
          {has("supplier") && (
            <Labeled label="Selected supplier" required span>
              <select required className={inputCls} value={v.supplier} onChange={set("supplier")}>
                <option value="">Select supplier</option>
                {ws.suppliers
                  .filter((s) => s.status === "active")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.reference})
                    </option>
                  ))}
              </select>
            </Labeled>
          )}
          {has("po_no") && (
            <Labeled label="Purchase order number" required>
              <input required className={inputCls} value={v.po_no} onChange={set("po_no")} />
            </Labeled>
          )}
          {has("po_value") && (
            <Labeled label="Purchase order value">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputCls}
                value={v.po_value}
                onChange={set("po_value")}
              />
            </Labeled>
          )}
          {has("gnote") && (
            <Labeled label="Goods received note" required span>
              <textarea
                required
                rows={2}
                className={inputCls}
                value={v.gnote}
                onChange={set("gnote")}
                placeholder="What was delivered, condition, quantities checked"
              />
            </Labeled>
          )}
          {has("inv_no") && (
            <Labeled label="Invoice number" required>
              <input required className={inputCls} value={v.inv_no} onChange={set("inv_no")} />
            </Labeled>
          )}
          {has("inv_amt") && (
            <Labeled label="Invoice amount" required>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                className={inputCls}
                value={v.inv_amt}
                onChange={set("inv_amt")}
              />
            </Labeled>
          )}
          {has("inv_date") && (
            <Labeled label="Invoice date">
              <input
                type="date"
                className={inputCls}
                value={v.inv_date}
                onChange={set("inv_date")}
              />
            </Labeled>
          )}
          {has("pay_ref") && (
            <Labeled label="Confirmed Finance payment" required>
              <select
                required
                className={inputCls}
                value={v.payment_id}
                onChange={set("payment_id")}
              >
                <option value="">Select a confirmed payment, not a typed reference</option>
                {ws.confirmedPayments
                  .filter(
                    (p) =>
                      p.currency === request.currency &&
                      Number(p.amount) >= Number(request.invoice_amount ?? 0),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.payment_ref} · {p.currency} {Number(p.amount).toLocaleString()} ·{" "}
                      {p.payment_reference}
                    </option>
                  ))}
              </select>
            </Labeled>
          )}
          {has("pay_date") && (
            <Labeled label="Payment date">
              <input
                type="date"
                className={inputCls}
                value={v.pay_date}
                onChange={set("pay_date")}
              />
            </Labeled>
          )}
          <Labeled label="Operations comment" span>
            <textarea rows={2} className={inputCls} value={v.comment} onChange={set("comment")} />
          </Labeled>
        </FormGrid>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Confirm and advance
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RejectForm({
  request,
  onClose,
  onSaved,
}: {
  request: Request;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const { busy, flash, run } = useOpsAction(onSaved);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const ok = await dbWrite(
        db
          .from("ops_procurement_requests")
          .update({ stage: "rejected", rejection_reason: reason.trim() })
          .eq("id", request.id),
      );
      if (!ok) throw new Error("The request could not be rejected.");
      onClose();
    }, "Request rejected.");
  };
  return (
    <Modal
      title="Reject procurement request"
      description="The reason is recorded in the audit trail."
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <Labeled label="Reason for rejection" required>
          <textarea
            required
            rows={3}
            className={inputCls}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Labeled>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnDanger} disabled={busy || !reason.trim()}>
            Reject
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NewRequestForm({
  ws,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({
    title: "",
    description: "",
    department_code: ws.staff.find((s) => s.staff_id === ws.me.staffId)?.department_code ?? "",
    estimated_cost: "",
    currency: "USD",
  });
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cost = numOrNull(f.estimated_cost);
    if (!cost || cost <= 0) return;
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_procurement_requests").insert({
          title: f.title.trim(),
          description: nullIfEmpty(f.description),
          department_code: nullIfEmpty(f.department_code),
          requested_by_staff_id: ws.me.staffId,
          requested_by_name: ws.me.name || null,
          estimated_cost: cost,
          currency: f.currency,
          stage: "departmental_request",
          created_by_name: ws.me.name || null,
        }),
      );
      if (!ok) throw new Error("The request could not be submitted.");
      onClose();
    }, "Procurement request submitted.");
  };

  return (
    <Modal
      title="New departmental procurement request"
      description="Operations will review, confirm budget and route for approval."
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="What is needed?" required span>
            <input
              required
              className={inputCls}
              value={f.title}
              onChange={set("title")}
              placeholder="e.g. 500 workbooks for learner centres"
            />
          </Labeled>
          <Labeled label="Department">
            <select
              className={inputCls}
              value={f.department_code}
              onChange={set("department_code")}
            >
              <option value="">—</option>
              {DEPARTMENT_OPTIONS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Estimated cost" required>
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              className={inputCls}
              value={f.estimated_cost}
              onChange={set("estimated_cost")}
            />
          </Labeled>
          <Labeled label="Justification and specification" span>
            <textarea
              rows={3}
              className={inputCls}
              value={f.description}
              onChange={set("description")}
            />
          </Labeled>
        </FormGrid>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Submit request
          </button>
        </div>
      </form>
    </Modal>
  );
}
