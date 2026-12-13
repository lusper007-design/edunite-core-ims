import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Asset register: records, allocation/transfer/maintenance/disposal history and warranty tracking.
 */
import { useMemo, useState } from "react";
import { Plus, Search, ArrowRightLeft } from "lucide-react";
import type { OpsAsset, OpsAssetEvent, OpsDoc } from "./opsTypes";
import { ASSET_CATEGORIES, ASSET_EVENT_TYPES, ASSET_STATUSES, CONDITIONS } from "./opsTypes";
import {
  dbWrite,
  daysFromToday,
  db,
  formatDate,
  labelOf,
  money,
  nullIfEmpty,
  numOrNull,
  todayIso,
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

export function OpsAssets({ ws, reload }: { ws: OpsWorkspace; reload: () => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [eventFor, setEventFor] = useState<OpsAsset | null>(null);
  const canManage = ws.me.isManager;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ws.assets.filter(
      (a) =>
        (!cat || a.category === cat) &&
        (!status || a.status === status) &&
        (!q ||
          a.name.toLowerCase().includes(q) ||
          a.asset_tag.toLowerCase().includes(q) ||
          (a.assigned_name ?? "").toLowerCase().includes(q)),
    );
  }, [ws.assets, query, cat, status]);

  const selected = ws.assets.find((a) => a.id === selectedId) ?? null;
  const totalCost = ws.assets.reduce((s, a) => s + Number(a.purchase_cost || 0), 0);
  const warrantyDue = ws.assets.filter((a) => {
    const d = daysFromToday(a.warranty_expiry);
    return d !== null && d >= 0 && d <= 60;
  }).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Assets registered" value={ws.assets.length} />
        <Stat label="Active" value={ws.assets.filter((a) => a.status === "active").length} />
        <Stat label="Cost base" value={money(totalCost)} />
        <Stat label="Warranties expiring (60 days)" value={warrantyDue} />
      </div>

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
          <div className="flex flex-1 flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                className={`${inputCls} pl-8`}
                placeholder="Search tag, name or holder"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className={`${inputCls} w-auto`}
              value={cat}
              onChange={(e) => setCat(e.target.value)}
            >
              <option value="">All categories</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              className={`${inputCls} w-auto`}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {ASSET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {canManage && (
            <button type="button" className={btnPrimary} onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Register asset
            </button>
          )}
        </div>

        <OpsTable
          empty="No assets match these filters."
          headers={["Tag", "Asset", "Category", "Holder", "Location", "Condition", "Status", ""]}
          rows={rows.map((a) => [
            <span key="t" className="font-mono text-xs font-semibold text-primary">
              {a.asset_tag}
            </span>,
            <button
              key="n"
              type="button"
              className="text-left font-medium hover:underline"
              onClick={() => setSelectedId(a.id)}
            >
              {a.name}
            </button>,
            a.category,
            a.assigned_name ?? "Unassigned",
            a.location ?? "—",
            labelOf(CONDITIONS, a.condition),
            <StatusBadge key="s" status={labelOf(ASSET_STATUSES, a.status)} />,
            canManage && a.status !== "disposed" ? (
              <button
                key="e"
                type="button"
                className="text-xs font-semibold text-primary hover:underline"
                onClick={() => setEventFor(a)}
              >
                <ArrowRightLeft className="inline h-3 w-3" /> Record event
              </button>
            ) : (
              ""
            ),
          ])}
        />
      </div>

      {selected && (
        <AssetDetail
          asset={selected}
          events={ws.assetEvents.filter((e) => e.asset_id === selected.id)}
          onClose={() => setSelectedId(null)}
        />
      )}

      {adding && <AssetForm ws={ws} onClose={() => setAdding(false)} onSaved={reload} />}
      {eventFor && (
        <AssetEventForm
          ws={ws}
          asset={eventFor}
          onClose={() => setEventFor(null)}
          onSaved={reload}
        />
      )}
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

function AssetDetail({
  asset,
  events,
  onClose,
}: {
  asset: OpsAsset;
  events: OpsAssetEvent[];
  onClose: () => void;
}) {
  const warranty = daysFromToday(asset.warranty_expiry);
  return (
    <div className={`${cardCls} p-4 space-y-3`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-mono text-xs font-semibold text-primary">{asset.asset_tag}</div>
          <h3 className="text-base font-bold text-foreground">{asset.name}</h3>
          <p className="text-xs text-muted-foreground">
            {asset.description || "No description recorded."}
          </p>
        </div>
        <button type="button" className={btnGhost} onClick={onClose}>
          Close
        </button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        <Info
          label="Purchased"
          value={`${formatDate(asset.purchase_date)} · ${money(asset.purchase_cost, asset.currency)}`}
        />
        <Info label="Department" value={asset.department_code ?? "—"} />
        <Info label="Location" value={asset.location ?? "—"} />
        <Info label="Holder" value={asset.assigned_name ?? "Unassigned"} />
        <Info label="Warranty" value={asset.warranty_provider ?? "—"} />
        <Info
          label="Warranty expiry"
          value={
            warranty === null
              ? "—"
              : warranty < 0
                ? `Expired ${formatDate(asset.warranty_expiry)}`
                : `${formatDate(asset.warranty_expiry)} (${warranty}d)`
          }
        />
        <Info label="Finance reference" value={asset.finance_reference ?? "—"} />
        <Info
          label="Disposal"
          value={
            asset.disposal_date
              ? `${formatDate(asset.disposal_date)} · ${asset.disposal_method ?? ""}`
              : "—"
          }
        />
      </div>
      <h4 className="pt-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
        History
      </h4>
      <HistoryView section="assets" rows={events} entry={(r) => String(r.id)}>
        {(visible) => (
          <OpsTable
            empty="No allocation, maintenance or disposal records yet."
            headers={[
              "Date",
              "Event",
              "Holder / location",
              "Condition",
              "Cost",
              "Details",
              "Recorded by",
            ]}
            rows={visible.map((e) => [
              formatDate(e.event_date),
              labelOf(ASSET_EVENT_TYPES, e.event_type),
              e.to_holder_name ?? e.to_location ?? "—",
              labelOf(CONDITIONS, e.condition),
              e.cost ? money(e.cost) : "—",
              <span key="d" className="text-xs">
                {e.details ?? "—"}
                {e.document.length > 0 ? ` · ${e.document.length} file(s)` : ""}
              </span>,
              e.recorded_by_name ?? "—",
            ])}
          />
        )}
      </HistoryView>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
      <div className="text-foreground">{value}</div>
    </div>
  );
}

function AssetForm({
  ws,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({
    name: "",
    category: ASSET_CATEGORIES[0],
    description: "",
    purchase_date: todayIso(),
    purchase_cost: "",
    currency: "USD",
    condition: "new",
    location: "",
    department_code: "",
    warranty_provider: "",
    warranty_expiry: "",
    finance_reference: "",
  });
  const [docs, setDocs] = useState<OpsDoc[]>([]);
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_assets").insert({
          name: f.name.trim(),
          category: f.category,
          description: nullIfEmpty(f.description),
          purchase_date: f.purchase_date || null,
          purchase_cost: numOrNull(f.purchase_cost) ?? 0,
          currency: f.currency,
          condition: f.condition,
          location: nullIfEmpty(f.location),
          department_code: nullIfEmpty(f.department_code),
          warranty_provider: nullIfEmpty(f.warranty_provider),
          warranty_expiry: f.warranty_expiry || null,
          finance_reference: nullIfEmpty(f.finance_reference),
          created_by_name: ws.me.name || null,
        }),
      );
      if (!ok) throw new Error("Asset could not be registered.");
      onClose();
    }, "Asset registered.");
  };

  return (
    <Modal
      title="Register asset"
      description="Assets are numbered automatically and the tag never changes."
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="Asset name" required span>
            <input className={inputCls} required value={f.name} onChange={set("name")} />
          </Labeled>
          <Labeled label="Category" required>
            <select className={inputCls} value={f.category} onChange={set("category")}>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Department">
            <select
              className={inputCls}
              value={f.department_code}
              onChange={set("department_code")}
            >
              <option value="">—</option>
              {ws.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Purchase date">
            <input
              type="date"
              className={inputCls}
              value={f.purchase_date}
              onChange={set("purchase_date")}
            />
          </Labeled>
          <Labeled label={`Purchase cost (${f.currency})`}>
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputCls}
              value={f.purchase_cost}
              onChange={set("purchase_cost")}
            />
          </Labeled>
          <Labeled label="Current condition" required>
            <select className={inputCls} value={f.condition} onChange={set("condition")}>
              {CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Location">
            <input className={inputCls} value={f.location} onChange={set("location")} />
          </Labeled>
          <Labeled label="Warranty provider">
            <input
              className={inputCls}
              value={f.warranty_provider}
              onChange={set("warranty_provider")}
            />
          </Labeled>
          <Labeled label="Warranty expiry">
            <input
              type="date"
              className={inputCls}
              value={f.warranty_expiry}
              onChange={set("warranty_expiry")}
            />
          </Labeled>
          <Labeled label="Finance reference">
            <input
              list="ops-finance-refs"
              className={inputCls}
              value={f.finance_reference}
              onChange={set("finance_reference")}
              placeholder="Purchase requisition"
            />
          </Labeled>
          <Labeled label="Description" span>
            <textarea
              rows={2}
              className={inputCls}
              value={f.description}
              onChange={set("description")}
            />
          </Labeled>
        </FormGrid>
        <datalist id="ops-finance-refs">
          {ws.finance.map((r) => (
            <option key={r.reference} value={r.reference}>
              {r.title ?? ""}
            </option>
          ))}
        </datalist>
        <DocUploader
          folder="assets"
          docs={docs}
          onChange={setDocs}
          label="Purchase / warranty documents"
        />
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Register asset
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AssetEventForm({
  ws,
  asset,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  asset: OpsAsset;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [eventType, setEventType] = useState("allocation");
  const [eventDate, setEventDate] = useState(todayIso());
  const [staffId, setStaffId] = useState("");
  const [location, setLocation] = useState(asset.location ?? "");
  const [condition, setCondition] = useState(asset.condition);
  const [cost, setCost] = useState("");
  const [details, setDetails] = useState("");
  const [docs, setDocs] = useState<OpsDoc[]>([]);
  const { busy, flash, run } = useOpsAction(onSaved);

  const needsHolder = eventType === "allocation" || eventType === "transfer";
  const holder = ws.staff.find((s) => s.staff_id === staffId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (needsHolder && !holder) return;
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_asset_events").insert({
          asset_id: asset.id,
          event_type: eventType,
          event_date: eventDate,
          to_staff_id: needsHolder ? (holder?.staff_id ?? null) : null,
          to_holder_name: needsHolder ? (holder?.full_name ?? null) : null,
          to_location: nullIfEmpty(location),
          condition: condition || null,
          cost: numOrNull(cost) ?? 0,
          details: nullIfEmpty(details),
          document: docs,
          recorded_by_name: ws.me.name || null,
        }),
      );
      if (!ok) throw new Error("The record could not be saved.");
      onClose();
    }, "Asset record saved.");
  };

  return (
    <Modal title={`Record event · ${asset.asset_tag}`} description={asset.name} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="Event type" required>
            <select
              className={inputCls}
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
            >
              {ASSET_EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Date" required>
            <input
              type="date"
              className={inputCls}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
          </Labeled>
          {needsHolder && (
            <Labeled label="Assign to employee" required span>
              <select
                className={inputCls}
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                required
              >
                <option value="">Select employee</option>
                {ws.staff.map((s) => (
                  <option key={s.staff_id} value={s.staff_id}>
                    {s.full_name} · {s.department_code ?? ""}
                  </option>
                ))}
              </select>
            </Labeled>
          )}
          <Labeled label="Location">
            <input
              className={inputCls}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </Labeled>
          <Labeled label="Condition at event">
            <select
              className={inputCls}
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
            >
              {CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label={eventType === "disposal" ? "Disposal value" : "Cost"}>
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputCls}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </Labeled>
          <Labeled label={eventType === "disposal" ? "Disposal method" : "Details"} span>
            <textarea
              rows={2}
              className={inputCls}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </Labeled>
        </FormGrid>
        <DocUploader
          folder="asset-events"
          docs={docs}
          onChange={setDocs}
          label="Evidence (service report, handover note)"
        />
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Save record
          </button>
        </div>
      </form>
    </Modal>
  );
}
