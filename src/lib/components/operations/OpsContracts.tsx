/**
 * Contract management: organisational agreements with parties, commencement and expiry dates,
 * responsible departments, supporting documents and renewal reminders.
 * Access is restricted to operations managers by the database.
 */
import { useMemo, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Bell } from "lucide-react";
import type { OpsContract } from "./opsTypes";
import { CONTRACT_STATUSES, CONTRACT_TYPES } from "./opsTypes";
import {
  daysFromToday,
  db,
  dbWrite,
  formatDate,
  labelOf,
  money,
  nullIfEmpty,
  numOrNull,
  type OpsWorkspace,
} from "./opsData";
import {
  btnGhost,
  btnPrimary,
  cardCls,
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
import type { OpsDoc } from "./opsTypes";

const linkBtn = "text-xs font-semibold text-primary hover:underline disabled:opacity-40";

/** Renewal reminder state from end date and the notice period. */
function reminderState(c: OpsContract): { label: string; urgent: boolean; due: boolean } {
  if (!c.end_date || (c.status !== "active" && c.status !== "renewed"))
    return { label: "—", urgent: false, due: false };
  const days = daysFromToday(c.end_date) ?? 0;
  if (days < 0) return { label: `Expired ${Math.abs(days)} days ago`, urgent: true, due: true };
  if (days <= c.renewal_notice_days)
    return { label: `Renewal due in ${days} days`, urgent: true, due: true };
  return { label: `Reminder in ${days - c.renewal_notice_days} days`, urgent: false, due: false };
}

export function OpsContracts({ ws, reload }: { ws: OpsWorkspace; reload: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<OpsContract | "new" | null>(null);
  const manager = ws.me.isManager;

  const live = ws.contracts.filter((c) => c.status === "active" || c.status === "renewed");
  const dueCount = live.filter((c) => reminderState(c).due).length;
  const expiring90 = live.filter((c) => {
    const d = daysFromToday(c.end_date);
    return d !== null && d >= 0 && d <= 90;
  }).length;
  const liveValue = live.reduce((s, c) => s + Number(c.value ?? 0), 0);

  const selected = ws.contracts.find((c) => c.id === selectedId) ?? null;
  const sorted = useMemo(
    () =>
      [...ws.contracts].sort((a, b) => (a.end_date ?? "9999").localeCompare(b.end_date ?? "9999")),
    [ws.contracts],
  );

  if (!manager) {
    return (
      <Notice
        tone="info"
        text="Contracts are maintained by operations managers. Contact the Operations team for a copy of an agreement."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Live contracts" value={live.length} />
        <Stat
          label="Renewal reminders due"
          value={dueCount}
          tone={dueCount ? "danger" : undefined}
        />
        <Stat label="Expiring within 90 days" value={expiring90} />
        <Stat label="Live contract value" value={money(liveValue)} />
      </div>

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Bell className="h-3.5 w-3.5" /> Sorted by expiry. Reminders fire from end date minus
            the notice period.
          </p>
          <button type="button" className={btnPrimary} onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> New contract
          </button>
        </div>
        <OpsTable
          empty="No contracts recorded."
          headers={[
            "Reference",
            "Contract",
            "Type",
            "Counterparty",
            "Dept",
            "Owner",
            "Term",
            "Value",
            "Renewal",
            "Status",
          ]}
          rows={sorted.map((c) => {
            const rem = reminderState(c);
            return [
              <button
                key="r"
                type="button"
                className="font-mono text-xs font-semibold text-primary hover:underline"
                onClick={() => setSelectedId(c.id)}
              >
                {c.reference}
              </button>,
              <span key="t" className="font-semibold">
                {c.title}
              </span>,
              labelOf(CONTRACT_TYPES, c.contract_type),
              c.counterparty_name,
              c.responsible_department,
              c.owner_name ?? "—",
              `${formatDate(c.start_date)} → ${c.end_date ? formatDate(c.end_date) : "open-ended"}`,
              money(c.value, c.currency),
              <span
                key="rn"
                className={rem.urgent ? "font-semibold text-destructive" : "text-muted-foreground"}
              >
                {rem.label}
              </span>,
              <StatusBadge key="s" status={labelOf(CONTRACT_STATUSES, c.status)} />,
            ];
          })}
        />
      </div>

      {selected && (
        <ContractDetail
          ws={ws}
          contract={selected}
          onEdit={() => setEditing(selected)}
          onClose={() => setSelectedId(null)}
          onSaved={reload}
        />
      )}
      {editing && (
        <ContractForm
          ws={ws}
          contract={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "danger" | undefined;
}) {
  return (
    <div className={`${cardCls} p-4`}>
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div
        className={`mt-1 text-xl font-bold ${tone === "danger" ? "text-destructive" : "text-foreground"}`}
      >
        {value}
      </div>
    </div>
  );
}

function ContractDetail({
  ws,
  contract,
  onEdit,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  contract: OpsContract;
  onEdit: () => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [renewing, setRenewing] = useState(false);
  const [docs, setDocs] = useState<OpsDoc[]>(contract.documents);
  const { busy, flash, run } = useOpsAction(onSaved);
  const rem = reminderState(contract);

  const saveDocs = (next: OpsDoc[]) => {
    setDocs(next);
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_contracts").update({ documents: next }).eq("id", contract.id),
      );
      if (!ok) throw new Error("Documents could not be saved.");
    }, "Documents saved.");
  };

  const terminate = () =>
    run(async () => {
      const ok = await dbWrite(
        db.from("ops_contracts").update({ status: "terminated" }).eq("id", contract.id),
      );
      if (!ok) throw new Error("The contract could not be terminated.");
    }, "Contract terminated.");

  return (
    <div className={`${cardCls} p-4 space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-mono text-xs font-semibold text-primary">{contract.reference}</div>
          <h3 className="text-base font-bold text-foreground">{contract.title}</h3>
          <p className="text-xs text-muted-foreground">
            {labelOf(CONTRACT_TYPES, contract.contract_type)} · {contract.responsible_department} ·
            Owner {contract.owner_name ?? "—"} · {money(contract.value, contract.currency)}
          </p>
          {contract.notes && <p className="text-sm text-foreground">{contract.notes}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge status={labelOf(CONTRACT_STATUSES, contract.status)} />
          <button type="button" className={btnGhost} onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {rem.due && (
        <Notice
          tone="error"
          text={`${rem.label}. Notice period is ${contract.renewal_notice_days} days${contract.auto_renewal ? "; auto-renewal applies" : ""}.`}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          <div>
            <dt className="text-[11px] font-semibold text-muted-foreground">Counterparty</dt>
            <dd>{contract.counterparty_name}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold text-muted-foreground">Contact</dt>
            <dd>{contract.counterparty_contact ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold text-muted-foreground">Commencement</dt>
            <dd>{formatDate(contract.start_date)}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold text-muted-foreground">Expiry</dt>
            <dd>{contract.end_date ? formatDate(contract.end_date) : "Open-ended"}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold text-muted-foreground">Auto-renewal</dt>
            <dd>
              {contract.auto_renewal ? `Yes · ${contract.renewal_notice_days}-day notice` : "No"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold text-muted-foreground">Finance reference</dt>
            <dd>{contract.finance_reference ?? "—"}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-[11px] font-semibold text-muted-foreground">Linked supplier</dt>
            <dd>{ws.suppliers.find((s) => s.id === contract.supplier_id)?.name ?? "—"}</dd>
          </div>
        </dl>
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Parties
          </h4>
          {contract.parties.length === 0 ? (
            <p className="text-sm text-muted-foreground">No parties recorded.</p>
          ) : (
            <ul className="space-y-1">
              {contract.parties.map((p, i) => (
                <li key={i} className="text-sm text-foreground">
                  <span className="font-semibold">{p.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">· {p.role}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Supporting documents
        </h4>
        <DocUploader
          folder="contracts"
          docs={docs}
          onChange={saveDocs}
          label="Signed agreement, schedules, amendments"
        />
      </div>

      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <button type="button" className={btnGhost} onClick={onEdit}>
          Edit details
        </button>
        {(contract.status === "active" ||
          contract.status === "renewed" ||
          contract.status === "expired") && (
          <button type="button" className={btnPrimary} onClick={() => setRenewing(true)}>
            <RefreshCw className="h-4 w-4" /> Record renewal
          </button>
        )}
        {(contract.status === "active" || contract.status === "renewed") && (
          <button
            type="button"
            className={btnGhost}
            disabled={busy}
            onClick={() => void terminate()}
          >
            Terminate
          </button>
        )}
      </div>
      {flash && <Notice tone={flash.tone} text={flash.text} />}

      {renewing && (
        <RenewForm contract={contract} onClose={() => setRenewing(false)} onSaved={onSaved} />
      )}
    </div>
  );
}

function RenewForm({
  contract,
  onClose,
  onSaved,
}: {
  contract: OpsContract;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({
    end_date: contract.end_date ?? "",
    value: String(contract.value ?? 0),
  });
  const { busy, flash, run } = useOpsAction(onSaved);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const ok = await dbWrite(
        db
          .from("ops_contracts")
          .update({
            status: "renewed",
            end_date: f.end_date || null,
            value: numOrNull(f.value) ?? contract.value,
          })
          .eq("id", contract.id),
      );
      if (!ok) throw new Error("The renewal could not be recorded.");
      onClose();
    }, "Renewal recorded.");
  };

  return (
    <Modal
      title="Record renewal"
      description={`${contract.reference} · ${contract.title}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="New expiry date" required>
            <input
              type="date"
              required
              className={inputCls}
              value={f.end_date}
              onChange={(e) => setF((p) => ({ ...p, end_date: e.target.value }))}
            />
          </Labeled>
          <Labeled label="Contract value">
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputCls}
              value={f.value}
              onChange={(e) => setF((p) => ({ ...p, value: e.target.value }))}
            />
          </Labeled>
        </FormGrid>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy || !f.end_date}>
            Record renewal
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ContractForm({
  ws,
  contract,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  contract?: OpsContract | undefined;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({
    title: contract?.title ?? "",
    contract_type: contract?.contract_type ?? "service",
    counterparty_name: contract?.counterparty_name ?? "",
    counterparty_contact: contract?.counterparty_contact ?? "",
    responsible_department: contract?.responsible_department ?? ws.departments[0]?.code ?? "",
    owner_staff_id: contract?.owner_staff_id ?? "",
    start_date: contract?.start_date ?? "",
    end_date: contract?.end_date ?? "",
    value: contract ? String(contract.value) : "0",
    currency: contract?.currency ?? "USD",
    status: contract?.status ?? "draft",
    auto_renewal: contract?.auto_renewal ?? false,
    renewal_notice_days: String(contract?.renewal_notice_days ?? 60),
    supplier_id: contract?.supplier_id ?? "",
    finance_reference: contract?.finance_reference ?? "",
    parties: (contract?.parties ?? []).map((p) => `${p.name} | ${p.role}`).join("\n"),
    notes: contract?.notes ?? "",
  });
  const [docs, setDocs] = useState<OpsDoc[]>(contract?.documents ?? []);
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (f.end_date && f.start_date && f.end_date < f.start_date) {
      return;
    }
    void run(async () => {
      const owner = ws.staff.find((s) => s.staff_id === f.owner_staff_id);
      const parties = f.parties
        .split("\n")
        .map((line) => line.split("|").map((s) => s.trim()))
        .filter((p) => p[0])
        .map(([name, role]) => ({ name, role: role || "Party" }));
      const payload = {
        title: f.title.trim(),
        contract_type: f.contract_type,
        counterparty_name: f.counterparty_name.trim(),
        counterparty_contact: nullIfEmpty(f.counterparty_contact),
        responsible_department: f.responsible_department,
        owner_staff_id: owner?.staff_id ?? null,
        owner_name: owner?.full_name ?? null,
        start_date: f.start_date,
        end_date: f.end_date || null,
        value: numOrNull(f.value) ?? 0,
        currency: f.currency,
        status: f.status,
        auto_renewal: f.auto_renewal,
        renewal_notice_days: Math.min(365, Math.max(0, Number(f.renewal_notice_days) || 0)),
        supplier_id: f.supplier_id || null,
        finance_reference: nullIfEmpty(f.finance_reference),
        parties,
        documents: docs,
        notes: nullIfEmpty(f.notes),
      };
      const ok = contract
        ? await dbWrite(db.from("ops_contracts").update(payload).eq("id", contract.id))
        : await dbWrite(db.from("ops_contracts").insert(payload));
      if (!ok) throw new Error("The contract could not be saved.");
      onClose();
    }, "Contract saved.");
  };

  return (
    <Modal
      title={contract ? "Edit contract" : "New contract"}
      description="Use one line per party in the form Name | Role."
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="Contract title" required span>
            <input required className={inputCls} value={f.title} onChange={set("title")} />
          </Labeled>
          <Labeled label="Contract type">
            <select className={inputCls} value={f.contract_type} onChange={set("contract_type")}>
              {CONTRACT_TYPES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Status">
            <select className={inputCls} value={f.status} onChange={set("status")}>
              {CONTRACT_STATUSES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Counterparty" required>
            <input
              required
              className={inputCls}
              value={f.counterparty_name}
              onChange={set("counterparty_name")}
            />
          </Labeled>
          <Labeled label="Counterparty contact">
            <input
              className={inputCls}
              value={f.counterparty_contact}
              onChange={set("counterparty_contact")}
            />
          </Labeled>
          <Labeled label="Responsible department">
            <select
              className={inputCls}
              value={f.responsible_department}
              onChange={set("responsible_department")}
            >
              {ws.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Contract owner">
            <select className={inputCls} value={f.owner_staff_id} onChange={set("owner_staff_id")}>
              <option value="">Unassigned</option>
              {ws.staff.map((s) => (
                <option key={s.staff_id} value={s.staff_id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Commencement date" required>
            <input
              type="date"
              required
              className={inputCls}
              value={f.start_date}
              onChange={set("start_date")}
            />
          </Labeled>
          <Labeled label="Expiry date">
            <input type="date" className={inputCls} value={f.end_date} onChange={set("end_date")} />
          </Labeled>
          <Labeled label="Value">
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputCls}
              value={f.value}
              onChange={set("value")}
            />
          </Labeled>
          <Labeled label="Currency">
            <input className={inputCls} value={f.currency} onChange={set("currency")} />
          </Labeled>
          <Labeled label="Linked supplier">
            <select className={inputCls} value={f.supplier_id} onChange={set("supplier_id")}>
              <option value="">None</option>
              {ws.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Finance reference">
            <input
              className={inputCls}
              value={f.finance_reference}
              onChange={set("finance_reference")}
            />
          </Labeled>
          <Labeled label="Renewal reminder (days before expiry)">
            <input
              type="number"
              min={0}
              max={365}
              className={inputCls}
              value={f.renewal_notice_days}
              onChange={set("renewal_notice_days")}
            />
          </Labeled>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={f.auto_renewal}
              onChange={(e) => setF((p) => ({ ...p, auto_renewal: e.target.checked }))}
            />
            Renews automatically
          </label>
          <Labeled label="Parties (Name | Role, one per line)" span>
            <textarea
              rows={3}
              className={inputCls}
              value={f.parties}
              onChange={set("parties")}
              placeholder="Edunite2Serve | Client&#10;Supplier Ltd | Service provider"
            />
          </Labeled>
          <Labeled label="Notes" span>
            <textarea rows={2} className={inputCls} value={f.notes} onChange={set("notes")} />
          </Labeled>
        </FormGrid>
        <DocUploader
          folder="contracts"
          docs={docs}
          onChange={setDocs}
          label="Signed agreement and schedules"
        />
        {f.end_date && f.start_date && f.end_date < f.start_date && (
          <Notice tone="error" text="The expiry date cannot be before commencement." />
        )}
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={btnPrimary}
            disabled={busy || (!!f.end_date && f.end_date < f.start_date)}
          >
            Save contract
          </button>
        </div>
      </form>
    </Modal>
  );
}
