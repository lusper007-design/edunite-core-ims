import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Employee Records — HR manages the extended employee profile (personal,
 * employment, department/position, contract, supervisor, emergency contact,
 * qualifications, professional experience, supporting documents) plus the
 * employee's contract history (upload, commencement/expiry, status, renewals,
 * expiry notifications, previous contract records).
 *
 * All data is read from / written to the live Cloud database:
 *  - public.emis_staff (extended columns)
 *  - public.emis_contracts
 * No localStorage.
 */
import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  PageHeader,
  SectionCard,
  SubTabs,
  StatusBadge,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  Field,
} from "../ui-primitives";
import { HRHeader, fmtDate, inputCls, labelCls, errorMsg, type HRStaffRow } from "./hrShared";
import { type ContractRow, CONTRACT_TYPES, daysUntil, prettyLabel } from "./hrPeopleShared";
import { AlertCircle, CheckCircle2, FileText, Upload, RefreshCw, Search } from "lucide-react";

const TABS = [
  { id: "directory", label: "Staff Directory" },
  { id: "contracts", label: "Contracts" },
];

export function HREmployeeRecords({
  data,
  onRefresh,
  refreshing,
}: {
  data: { staff: HRStaffRow[] };
  onNavigate: (v: any) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [tab, setTab] = useState<string>("directory");
  const [selected, setSelected] = useState<HRStaffRow | null>(null);

  if (selected) {
    return (
      <EmployeeDetail staff={selected} onBack={() => setSelected(null)} onRefresh={onRefresh} />
    );
  }

  return (
    <div className="space-y-4">
      <HRHeader
        title="Employee Records"
        description="Manage employee profiles, employment information and contract records."
        onRefresh={onRefresh}
        refreshing={refreshing}
      />
      <SubTabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === "directory" && <StaffDirectory staff={data.staff} onSelect={setSelected} />}
      {tab === "contracts" && <ContractsTab staff={data.staff} onRefresh={onRefresh} />}
    </div>
  );
}

function StaffDirectory({
  staff,
  onSelect,
}: {
  staff: HRStaffRow[];
  onSelect: (s: HRStaffRow) => void;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return staff;
    return staff.filter(
      (s) =>
        s.full_name.toLowerCase().includes(t) ||
        s.staff_id.toLowerCase().includes(t) ||
        (s.department_name ?? "").toLowerCase().includes(t) ||
        (s.position ?? "").toLowerCase().includes(t),
    );
  }, [staff, q]);

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          className={inputCls + " pl-9"}
          placeholder="Search by name, ID, department…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {filtered.length === 0 ? (
        <EmptyState message="No staff found" hint="Adjust your search." />
      ) : (
        <div className="border border-border rounded-xl bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Staff</th>
                <th className="text-left font-semibold px-4 py-3">Position</th>
                <th className="text-left font-semibold px-4 py-3">Department</th>
                <th className="text-left font-semibold px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((s) => (
                <tr
                  key={s.staff_id}
                  onClick={() => onSelect(s)}
                  className="cursor-pointer hover:bg-muted/30"
                >
                  <td className="px-4 py-3 font-medium text-foreground">
                    {s.full_name}
                    <div className="text-sm text-muted-foreground font-normal">{s.staff_id}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{s.position}</td>
                  <td className="px-4 py-3 text-muted-foreground">{s.department_name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function EmployeeDetail({
  staff,
  onBack,
  onRefresh,
}: {
  staff: HRStaffRow;
  onBack: () => void;
  onRefresh: () => void;
}) {
  const [profile, setProfile] = useState<any>(null);
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [pRes, cRes] = await Promise.all([
      supabase.from("emis_staff").select("*").eq("staff_id", staff.staff_id).maybeSingle(),
      supabase
        .from("emis_contracts")
        .select("*")
        .eq("staff_id", staff.staff_id)
        .order("created_at", { ascending: false }),
    ]);
    if (pRes.data) {
      setProfile(pRes.data);
      setForm(pRes.data);
    }
    setContracts((cRes.data as ContractRow[]) ?? []);
    setLoading(false);
  }, [staff.staff_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const patch: any = {
        employee_number: form.employee_number || null,
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        national_id: form.national_id || null,
        residential_address: form.residential_address || null,
        employment_start_date: form.employment_start_date || null,
        contract_type: form.contract_type || null,
        contract_duration_months: form.contract_duration_months || null,
        supervisor_staff_id: form.supervisor_staff_id || null,
        emergency_contact_name: form.emergency_contact_name || null,
        emergency_contact_phone: form.emergency_contact_phone || null,
        emergency_contact_relationship: form.emergency_contact_relationship || null,
        qualifications: form.qualifications ?? [],
        professional_experience: form.professional_experience ?? [],
        supporting_documents: form.supporting_documents ?? [],
      };
      const { error } = await supabase
        .from("emis_staff")
        .update(patch)
        .eq("staff_id", staff.staff_id);
      if (error) throw error;
      setMsg("Employee record updated.");
      setEditing(false);
      void load();
      onRefresh();
    } catch (e: any) {
      setErr(e?.message ?? "Could not save the record.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground py-10 text-center">Loading…</p>;
  }

  const expiringContracts = contracts.filter(
    (c) => c.status === "active" && c.end_date && (daysUntil(c.end_date) ?? 99) <= 30,
  );

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-muted-foreground hover:text-foreground">
        ← Back to directory
      </button>
      <HRHeader title={staff.full_name} description={`${staff.position} · ${staff.staff_id}`} />

      {expiringContracts.length > 0 && (
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-sm">
          ⚠ {expiringContracts.length} contract(s) expiring within 30 days. Review and renew below.
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard
            title="Employee Record"
            description="Personal, employment and contract information"
            icon={FileText}
            bodyClassName="space-y-4"
          >
            {err && (
              <p className="text-sm text-destructive flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 mt-0.5" /> {err}
              </p>
            )}
            {msg && (
              <p className="text-sm text-emerald-700 dark:text-emerald-400 flex items-start gap-1.5">
                <CheckCircle2 className="w-4 h-4 mt-0.5" /> {msg}
              </p>
            )}
            {editing ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Employee Number">
                  <input
                    className={inputCls}
                    value={form.employee_number ?? ""}
                    onChange={(e) => setForm({ ...form, employee_number: e.target.value })}
                  />
                </Field>
                <Field label="Gender">
                  <select
                    className={inputCls}
                    value={form.gender ?? ""}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  >
                    <option value="">—</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </Field>
                <Field label="Date of Birth">
                  <input
                    type="date"
                    className={inputCls}
                    value={form.date_of_birth ?? ""}
                    onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                  />
                </Field>
                <Field label="National ID">
                  <input
                    className={inputCls}
                    value={form.national_id ?? ""}
                    onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                  />
                </Field>
                <Field label="Residential Address">
                  <input
                    className={inputCls}
                    value={form.residential_address ?? ""}
                    onChange={(e) => setForm({ ...form, residential_address: e.target.value })}
                  />
                </Field>
                <Field label="Employment Start Date">
                  <input
                    type="date"
                    className={inputCls}
                    value={form.employment_start_date ?? ""}
                    onChange={(e) => setForm({ ...form, employment_start_date: e.target.value })}
                  />
                </Field>
                <Field label="Contract Type">
                  <select
                    className={inputCls}
                    value={form.contract_type ?? ""}
                    onChange={(e) => setForm({ ...form, contract_type: e.target.value })}
                  >
                    <option value="">—</option>
                    {CONTRACT_TYPES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Contract Duration (months)">
                  <input
                    type="number"
                    className={inputCls}
                    value={form.contract_duration_months ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        contract_duration_months: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </Field>
                <Field label="Supervisor Staff ID">
                  <input
                    className={inputCls}
                    value={form.supervisor_staff_id ?? ""}
                    onChange={(e) => setForm({ ...form, supervisor_staff_id: e.target.value })}
                  />
                </Field>
                <Field label="Emergency Contact Name">
                  <input
                    className={inputCls}
                    value={form.emergency_contact_name ?? ""}
                    onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                  />
                </Field>
                <Field label="Emergency Contact Phone">
                  <input
                    className={inputCls}
                    value={form.emergency_contact_phone ?? ""}
                    onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
                  />
                </Field>
                <Field label="Emergency Contact Relationship">
                  <input
                    className={inputCls}
                    value={form.emergency_contact_relationship ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, emergency_contact_relationship: e.target.value })
                    }
                  />
                </Field>
                <div className="sm:col-span-2 flex gap-2 pt-1">
                  <SecondaryButton
                    onClick={() => {
                      setEditing(false);
                      setForm(profile);
                    }}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton onClick={save} disabled={busy}>
                    {busy ? "Saving…" : "Save record"}
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <ReadField label="Employee Number" value={profile?.employee_number} />
                <ReadField label="Gender" value={profile?.gender} />
                <ReadField label="Date of Birth" value={fmtDate(profile?.date_of_birth)} />
                <ReadField label="National ID" value={profile?.national_id} />
                <ReadField label="Residential Address" value={profile?.residential_address} />
                <ReadField
                  label="Employment Start"
                  value={fmtDate(profile?.employment_start_date)}
                />
                <ReadField label="Contract Type" value={profile?.contract_type} />
                <ReadField
                  label="Contract Duration (months)"
                  value={profile?.contract_duration_months}
                />
                <ReadField label="Supervisor" value={profile?.supervisor_staff_id} />
                <ReadField
                  label="Emergency Contact"
                  value={
                    profile?.emergency_contact_name
                      ? `${profile.emergency_contact_name} (${profile.emergency_contact_relationship ?? ""}) · ${profile.emergency_contact_phone ?? ""}`
                      : null
                  }
                />
                <ReadField
                  label="Qualifications"
                  value={
                    (profile?.qualifications ?? []).length
                      ? `${profile.qualifications.length} record(s)`
                      : null
                  }
                />
                <ReadField
                  label="Professional Experience"
                  value={
                    (profile?.professional_experience ?? []).length
                      ? `${profile.professional_experience.length} record(s)`
                      : null
                  }
                />
                <ReadField
                  label="Supporting Documents"
                  value={
                    (profile?.supporting_documents ?? []).length
                      ? `${profile.supporting_documents.length} file(s)`
                      : null
                  }
                />
              </div>
            )}
            {!editing && (
              <SecondaryButton onClick={() => setEditing(true)}>Edit record</SecondaryButton>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard
            title="Contracts"
            description="Employment contract history"
            icon={FileText}
            bodyClassName="space-y-2"
          >
            {contracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No contracts recorded.</p>
            ) : (
              <HistoryView
                section="contracts"
                rows={contracts}
                entry={(r) => String(r.id + "|" + r.status)}
              >
                {(visible) =>
                  visible.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg border border-border bg-card space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-foreground">
                          {c.contract_number}
                        </span>
                        <StatusBadge status={c.status} />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {c.contract_type} · {fmtDate(c.start_date)} – {fmtDate(c.end_date)}
                      </p>
                      {c.end_date &&
                        c.status === "active" &&
                        (() => {
                          const d = daysUntil(c.end_date);
                          if (d === null) return null;
                          if (d < 0)
                            return (
                              <p className="text-sm text-destructive">
                                Expired {Math.abs(d)} day(s) ago
                              </p>
                            );
                          if (d <= 30)
                            return <p className="text-sm text-amber-600">Expires in {d} day(s)</p>;
                          return (
                            <p className="text-sm text-muted-foreground">Expires in {d} day(s)</p>
                          );
                        })()}
                      {c.document_name && (
                        <p className="text-sm text-primary flex items-center gap-1">
                          <FileText className="w-3 h-3" /> {c.document_name}
                        </p>
                      )}
                    </div>
                  ))
                }
              </HistoryView>
            )}
            <AddContractForm
              staffId={staff.staff_id}
              onSaved={() => {
                void load();
                onRefresh();
              }}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

function ReadField({ label, value }: { label: string; value: any }) {
  return (
    <div>
      <p className={labelCls}>{label}</p>
      <p className="text-foreground">{value ?? "—"}</p>
    </div>
  );
}

function AddContractForm({ staffId, onSaved }: { staffId: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [num, setNum] = useState("");
  const [type, setType] = useState<string>(CONTRACT_TYPES[1] ?? "Fixed-term");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docName, setDocName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (!num.trim() || !start) {
      setErr("Contract number and start date are required.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from("emis_contracts").insert({
        staff_id: staffId,
        contract_number: num.trim(),
        contract_type: type,
        start_date: start,
        end_date: end || null,
        status: "active",
        document_url: docUrl || null,
        document_name: docName || null,
        notes,
      });
      if (error) throw error;
      setNum("");
      setEnd("");
      setDocUrl("");
      setDocName("");
      setNotes("");
      setOpen(false);
      onSaved();
    } catch (e: any) {
      setErr(e?.message ?? "Could not save the contract.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <PrimaryButton onClick={() => setOpen(true)} className="w-full">
        <Upload className="w-4 h-4" /> Add contract
      </PrimaryButton>
    );
  }
  return (
    <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Field label="Contract Number">
        <input className={inputCls} value={num} onChange={(e) => setNum(e.target.value)} />
      </Field>
      <Field label="Type">
        <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
          {CONTRACT_TYPES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start">
          <input
            type="date"
            className={inputCls}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="End">
          <input
            type="date"
            className={inputCls}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Document URL">
        <input
          className={inputCls}
          value={docUrl}
          onChange={(e) => setDocUrl(e.target.value)}
          placeholder="Storage URL"
        />
      </Field>
      <Field label="Document Name">
        <input className={inputCls} value={docName} onChange={(e) => setDocName(e.target.value)} />
      </Field>
      <Field label="Notes">
        <textarea
          rows={2}
          className={inputCls}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <div className="flex gap-2">
        <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
        <PrimaryButton onClick={submit} disabled={busy}>
          {busy ? "Saving…" : "Save contract"}
        </PrimaryButton>
      </div>
    </div>
  );
}

function ContractsTab({ staff, onRefresh }: { staff: HRStaffRow[]; onRefresh: () => void }) {
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("emis_contracts")
      .select("*")
      .order("end_date", { ascending: true, nullsFirst: false })
      .limit(500);
    if (!error) setContracts((data as ContractRow[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const name = (id: string) => staff.find((s) => s.staff_id === id)?.full_name ?? id;

  const today = new Date().toISOString().slice(0, 10);
  const filtered = useMemo(() => {
    if (filter === "expiring")
      return contracts.filter(
        (c) =>
          c.status === "active" &&
          c.end_date &&
          c.end_date >= today &&
          (daysUntil(c.end_date) ?? 99) <= 30,
      );
    if (filter === "expired") return contracts.filter((c) => c.end_date && c.end_date < today);
    if (filter === "active") return contracts.filter((c) => c.status === "active");
    return contracts;
  }, [contracts, filter, today]);

  const renew = async (c: ContractRow) => {
    const newNum = window.prompt("New contract number:", c.contract_number + "-R");
    if (!newNum) return;
    const start = window.prompt(
      "New start date (YYYY-MM-DD):",
      new Date().toISOString().slice(0, 10),
    );
    if (!start) return;
    const end = window.prompt("New end date (YYYY-MM-DD-DD) — leave blank if permanent:", "");
    const { error } = await supabase.from("emis_contracts").insert({
      staff_id: c.staff_id,
      contract_number: newNum,
      contract_type: c.contract_type,
      start_date: start,
      end_date: end || null,
      status: "active",
      renewed_from_id: c.id,
      notes: `Renewed from ${c.contract_number}`,
    });
    if (error) {
      window.alert(error.message);
      return;
    }
    // mark old as renewed
    await supabase.from("emis_contracts").update({ status: "renewed" }).eq("id", c.id);
    void load();
    onRefresh();
  };

  return (
    <div className="space-y-3">
      <SubTabs
        tabs={[
          { id: "all", label: "All" },
          { id: "active", label: "Active" },
          { id: "expiring", label: "Expiring ≤30d" },
          { id: "expired", label: "Expired" },
        ]}
        active={filter}
        onChange={setFilter}
      />
      {loading ? (
        <p className="text-sm text-muted-foreground text-center py-6">Loading…</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          message="No contracts"
          hint="Contracts added from a staff record appear here."
        />
      ) : (
        <div className="border border-border rounded-xl bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Employee</th>
                <th className="text-left font-semibold px-4 py-3">Contract #</th>
                <th className="text-left font-semibold px-4 py-3">Type</th>
                <th className="text-left font-semibold px-4 py-3">Period</th>
                <th className="text-left font-semibold px-4 py-3">Status</th>
                <th className="text-left font-semibold px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium text-foreground">{name(c.staff_id)}</td>
                  <td className="px-4 py-3">{c.contract_number}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.contract_type}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {fmtDate(c.start_date)} – {fmtDate(c.end_date)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-4 py-3">
                    {c.status === "active" && (
                      <button
                        onClick={() => renew(c)}
                        className="text-sm font-semibold text-primary hover:underline"
                      >
                        Renew
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
