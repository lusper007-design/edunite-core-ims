import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Organisational policy management: registration, categories, versioned history,
 * review dates, responsible departments, approval status and staff acknowledgement.
 * Version bumps on content change and acknowledgement of the approved version are enforced by the database.
 */
import { useMemo, useState, type FormEvent } from "react";
import { Plus, FilePlus2, CheckCircle2 } from "lucide-react";
import type { OpsPolicy } from "./opsTypes";
import { POLICY_CATEGORIES, POLICY_STATUSES } from "./opsTypes";
import {
  daysFromToday,
  db,
  dbWrite,
  formatDate,
  labelOf,
  nullIfEmpty,
  type OpsWorkspace,
} from "./opsData";
import {
  btnGhost,
  btnPrimary,
  cardCls,
  DocList,
  FormGrid,
  inputCls,
  Labeled,
  Modal,
  Notice,
  OpsTable,
  useOpsAction,
} from "./opsUi";
import { StatusBadge } from "../ui-primitives";

const linkBtn = "text-xs font-semibold text-primary hover:underline disabled:opacity-40";

export function OpsPolicies({ ws, reload }: { ws: OpsWorkspace; reload: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [creating, setCreating] = useState(false);
  const manager = ws.me.isManager;

  const staffCount = ws.staff.length;
  const approved = ws.policies.filter((p) => p.approval_status === "approved");
  const reviewDue = approved.filter((p) => {
    const d = daysFromToday(p.review_date);
    return d !== null && d <= 60;
  }).length;
  const pending = ws.policies.filter((p) => p.approval_status === "pending_approval").length;

  const rows = useMemo(
    () => ws.policies.filter((p) => category === "all" || p.category === category),
    [ws.policies, category],
  );
  const selected = ws.policies.find((p) => p.id === selectedId) ?? null;

  const ackCount = (p: OpsPolicy) =>
    ws.acknowledgements.filter((a) => a.policy_id === p.id && a.policy_version === p.version)
      .length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Policies registered" value={ws.policies.length} />
        <Stat label="Approved" value={approved.length} />
        <Stat label="Awaiting approval" value={pending} />
        <Stat
          label="Review due within 60 days"
          value={reviewDue}
          tone={reviewDue ? "danger" : undefined}
        />
      </div>

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {["all", ...POLICY_CATEGORIES].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${category === c ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}
              >
                {c === "all" ? "All categories" : c}
              </button>
            ))}
          </div>
          {manager && (
            <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Register policy
            </button>
          )}
        </div>
        <OpsTable
          empty="No policies in this category."
          headers={[
            "Reference",
            "Policy",
            "Category",
            "Responsible dept",
            "Version",
            "Status",
            "Review date",
            "Acknowledged",
          ]}
          rows={rows.map((p) => {
            const days = daysFromToday(p.review_date);
            const due = days !== null && days <= 60;
            return [
              <button
                key="r"
                type="button"
                className="font-mono text-xs font-semibold text-primary hover:underline"
                onClick={() => setSelectedId(p.id)}
              >
                {p.reference}
              </button>,
              <span key="t" className="font-semibold">
                {p.title}
              </span>,
              p.category,
              p.responsible_department,
              `v${p.version}`,
              <StatusBadge key="s" status={labelOf(POLICY_STATUSES, p.approval_status)} />,
              <span key="d" className={due ? "font-semibold text-destructive" : ""}>
                {formatDate(p.review_date)}
              </span>,
              p.approval_status === "approved" && p.requires_acknowledgement
                ? `${ackCount(p)} of ${staffCount} staff`
                : "—",
            ];
          })}
        />
      </div>

      {selected && (
        <PolicyDetail
          ws={ws}
          policy={selected}
          manager={manager}
          onClose={() => setSelectedId(null)}
          onSaved={reload}
        />
      )}
      {creating && <PolicyForm ws={ws} onClose={() => setCreating(false)} onSaved={reload} />}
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

function PolicyDetail({
  ws,
  policy,
  manager,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  policy: OpsPolicy;
  manager: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [newVersion, setNewVersion] = useState(false);
  const { busy, flash, run } = useOpsAction(onSaved);
  const versions = ws.policyVersions
    .filter((v) => v.policy_id === policy.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const acks = ws.acknowledgements.filter((a) => a.policy_id === policy.id);
  const myAck = acks.some((a) => a.user_id === ws.me.userId && a.policy_version === policy.version);
  const canAck = policy.approval_status === "approved" && policy.requires_acknowledgement && !myAck;

  const setStatus = (approval_status: string, msg: string) =>
    run(async () => {
      const ok = await dbWrite(
        db.from("ops_policies").update({ approval_status }).eq("id", policy.id),
      );
      if (!ok) throw new Error("The approval status could not be changed.");
    }, msg);

  const acknowledge = () =>
    run(async () => {
      const ok = await dbWrite(
        db.from("ops_policy_acknowledgements").insert({
          policy_id: policy.id,
          policy_version: policy.version,
          user_id: ws.me.userId,
        }),
      );
      if (!ok) throw new Error("Acknowledgement could not be recorded.");
    }, `Acknowledged policy v${policy.version}.`);

  const nextAction =
    policy.approval_status === "draft"
      ? { label: "Submit for approval", next: "pending_approval", msg: "Submitted for approval." }
      : policy.approval_status === "pending_approval"
        ? { label: "Approve", next: "approved", msg: "Policy approved and published." }
        : null;

  return (
    <div className={`${cardCls} p-4 space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-mono text-xs font-semibold text-primary">
            {policy.reference} · v{policy.version}
          </div>
          <h3 className="text-base font-bold text-foreground">{policy.title}</h3>
          <p className="text-xs text-muted-foreground">
            {policy.category} · {policy.responsible_department} · Owner {policy.owner_name ?? "—"} ·
            Effective {formatDate(policy.effective_date)} · Review {formatDate(policy.review_date)}
          </p>
          {policy.approved_by_name && (
            <p className="text-xs text-muted-foreground">Approved by {policy.approved_by_name}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge status={labelOf(POLICY_STATUSES, policy.approval_status)} />
          <button type="button" className={btnGhost} onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {policy.summary && <p className="text-sm text-foreground">{policy.summary}</p>}
      {policy.content && (
        <div className="whitespace-pre-line rounded-lg border border-border bg-muted/30 p-3 text-sm text-foreground">
          {policy.content}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        {manager && nextAction && (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy}
            onClick={() => void setStatus(nextAction.next, nextAction.msg)}
          >
            <CheckCircle2 className="h-4 w-4" /> {nextAction.label}
          </button>
        )}
        {manager && policy.approval_status === "pending_approval" && (
          <button
            type="button"
            className={btnGhost}
            disabled={busy}
            onClick={() => void setStatus("draft", "Returned to draft.")}
          >
            Return to draft
          </button>
        )}
        {manager && policy.approval_status === "approved" && (
          <>
            <button type="button" className={btnGhost} onClick={() => setNewVersion(true)}>
              <FilePlus2 className="h-4 w-4" /> Publish new version
            </button>
            <button
              type="button"
              className={btnGhost}
              disabled={busy}
              onClick={() => void setStatus("retired", "Policy retired.")}
            >
              Retire policy
            </button>
          </>
        )}
        {canAck && (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy}
            onClick={() => void acknowledge()}
          >
            <CheckCircle2 className="h-4 w-4" /> I acknowledge v{policy.version}
          </button>
        )}
        {policy.approval_status === "approved" && policy.requires_acknowledgement && myAck && (
          <span className="self-center text-xs font-semibold text-primary">
            You have acknowledged this version.
          </span>
        )}
      </div>
      {flash && <Notice tone={flash.tone} text={flash.text} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Version history
          </h4>
          <HistoryView section="policies" rows={versions} entry={(r) => String(r.id)}>
            {(visible) => (
              <OpsTable
                empty="No versions recorded."
                headers={["Version", "Status", "Change note", "Recorded", "By"]}
                rows={visible.map((v) => [
                  `v${v.version}`,
                  labelOf(POLICY_STATUSES, v.approval_status),
                  v.change_note ?? "—",
                  formatDate(v.created_at),
                  v.recorded_by_name ?? "—",
                ])}
              />
            )}
          </HistoryView>
        </div>
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Staff acknowledgement · v{policy.version} (
            {acks.filter((a) => a.policy_version === policy.version).length} of {ws.staff.length})
          </h4>
          {manager ? (
            <OpsTable
              empty="No acknowledgements yet."
              headers={["Staff", "Version", "Acknowledged"]}
              rows={acks.map((a) => [
                a.staff_name ?? "—",
                `v${a.policy_version}`,
                formatDate(a.acknowledged_at),
              ])}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              Acknowledgement records are visible to operations managers.
            </p>
          )}
        </div>
      </div>

      {newVersion && (
        <NewVersionForm
          ws={ws}
          policy={policy}
          onClose={() => setNewVersion(false)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}

function NewVersionForm({
  ws,
  policy,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  policy: OpsPolicy;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({
    version: "",
    summary: policy.summary ?? "",
    content: policy.content ?? "",
    change_note: "",
    review_date: policy.review_date ?? "",
  });
  const [localErr, setLocalErr] = useState<string | null>(null);
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (f.version.trim() === policy.version) {
      setLocalErr("Enter a new version number for this change.");
      return;
    }
    setLocalErr(null);
    void run(async () => {
      const ok = await dbWrite(
        db
          .from("ops_policies")
          .update({
            version: f.version.trim(),
            summary: nullIfEmpty(f.summary),
            content: nullIfEmpty(f.content),
            change_note: nullIfEmpty(f.change_note),
            review_date: f.review_date || null,
            approval_status: "draft",
            approved_by_name: null,
            approved_at: null,
          })
          .eq("id", policy.id),
      );
      if (!ok) throw new Error("The new version could not be saved.");
      onClose();
    }, "New version saved as draft for approval.");
  };

  return (
    <Modal
      title={`New version of ${policy.title}`}
      description={`Current version v${policy.version}. The new version returns to draft and needs approval again.`}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="New version" required>
            <input
              required
              className={inputCls}
              value={f.version}
              onChange={set("version")}
              placeholder="e.g. 2.0"
            />
          </Labeled>
          <Labeled label="Next review date">
            <input
              type="date"
              className={inputCls}
              value={f.review_date}
              onChange={set("review_date")}
            />
          </Labeled>
          <Labeled label="Change note" required span>
            <input
              required
              className={inputCls}
              value={f.change_note}
              onChange={set("change_note")}
            />
          </Labeled>
          <Labeled label="Summary" span>
            <textarea rows={2} className={inputCls} value={f.summary} onChange={set("summary")} />
          </Labeled>
          <Labeled label="Policy content" span>
            <textarea rows={8} className={inputCls} value={f.content} onChange={set("content")} />
          </Labeled>
        </FormGrid>
        {localErr && <Notice tone="error" text={localErr} />}
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Save new version
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PolicyForm({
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
    category: "Governance",
    responsible_department: ws.departments[0]?.code ?? "",
    owner_name: ws.me.name ?? "",
    version: "1.0",
    summary: "",
    content: "",
    effective_date: "",
    review_date: "",
    requires_acknowledgement: true,
  });
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_policies").insert({
          title: f.title.trim(),
          category: f.category,
          responsible_department: f.responsible_department,
          owner_name: nullIfEmpty(f.owner_name),
          version: f.version.trim() || "1.0",
          summary: nullIfEmpty(f.summary),
          content: nullIfEmpty(f.content),
          effective_date: f.effective_date || null,
          review_date: f.review_date || null,
          requires_acknowledgement: f.requires_acknowledgement,
          approval_status: "draft",
          created_by_name: ws.me.name || null,
        }),
      );
      if (!ok) throw new Error("The policy could not be registered.");
      onClose();
    }, "Policy registered as draft.");
  };

  return (
    <Modal
      title="Register policy"
      description="New policies start as drafts and need approval before they can be acknowledged."
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="Policy title" required span>
            <input required className={inputCls} value={f.title} onChange={set("title")} />
          </Labeled>
          <Labeled label="Category">
            <select className={inputCls} value={f.category} onChange={set("category")}>
              {POLICY_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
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
          <Labeled label="Policy owner">
            <input className={inputCls} value={f.owner_name} onChange={set("owner_name")} />
          </Labeled>
          <Labeled label="Version">
            <input className={inputCls} value={f.version} onChange={set("version")} />
          </Labeled>
          <Labeled label="Effective date">
            <input
              type="date"
              className={inputCls}
              value={f.effective_date}
              onChange={set("effective_date")}
            />
          </Labeled>
          <Labeled label="Review date">
            <input
              type="date"
              className={inputCls}
              value={f.review_date}
              onChange={set("review_date")}
            />
          </Labeled>
          <label className="flex items-center gap-2 text-sm text-foreground sm:col-span-2">
            <input
              type="checkbox"
              checked={f.requires_acknowledgement}
              onChange={(e) => setF((p) => ({ ...p, requires_acknowledgement: e.target.checked }))}
            />
            Staff must acknowledge this policy
          </label>
          <Labeled label="Summary" span>
            <textarea rows={2} className={inputCls} value={f.summary} onChange={set("summary")} />
          </Labeled>
          <Labeled label="Policy content" span>
            <textarea rows={6} className={inputCls} value={f.content} onChange={set("content")} />
          </Labeled>
        </FormGrid>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Register policy
          </button>
        </div>
      </form>
    </Modal>
  );
}
