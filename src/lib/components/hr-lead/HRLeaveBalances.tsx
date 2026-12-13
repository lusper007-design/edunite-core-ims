import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Leave Balances — expands existing leave functionality.
 * Shows annual leave entitlement, leave taken (from approved emis_leave_requests),
 * remaining balance, sick/compassionate/maternity-paternity/other categories,
 * leave history and leave reports. Balances are computed automatically from
 * approved leave records and configured entitlements (emis_leave_entitlements).
 */
import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SubTabs,
  StatusBadge,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  Field,
  StatCard,
} from "../ui-primitives";
import { HRHeader, fmtDate, inputCls, labelCls, type HRStaffRow } from "./hrShared";
import { LEAVE_CATEGORIES, approvedLeaveDays, prettyLabel } from "./hrPeopleShared";
import { CalendarClock, History, FileBarChart, Plus, RefreshCw } from "lucide-react";

const TABS = [
  { id: "balances", label: "Balances" },
  { id: "history", label: "Leave History" },
  { id: "report", label: "Leave Report" },
];

const YEAR = new Date().getFullYear();

export function HRLeaveBalances({
  data,
  onRefresh,
  refreshing,
}: {
  data: { staff: HRStaffRow[]; leaves: any[] };
  onNavigate: (v: any) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [tab, setTab] = useState<string>("balances");
  return (
    <div className="space-y-4">
      <HRHeader
        title="Leave Balances"
        description="Annual entitlements, leave taken and remaining balances — calculated from approved records."
        onRefresh={onRefresh}
        refreshing={refreshing}
      />
      <SubTabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === "balances" && <BalancesTab staff={data.staff} onRefresh={onRefresh} />}
      {tab === "history" && <HistoryTab staff={data.staff} leaves={data.leaves} />}
      {tab === "report" && <ReportTab staff={data.staff} />}
    </div>
  );
}

interface BalanceRow {
  staff_id: string;
  category: string;
  annual_entitlement_days: number;
  taken: number;
  remaining: number;
}

function BalancesTab({ staff, onRefresh }: { staff: HRStaffRow[]; onRefresh: () => void }) {
  const [entitlements, setEntitlements] = useState<any[]>([]);
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: ents } = await supabase
      .from("emis_leave_entitlements")
      .select("*")
      .order("staff_id,category");
    const entRows = (ents ?? []) as any[];
    setEntitlements(entRows);

    // Compute taken per staff+category from approved leave in the current year.
    const rows: BalanceRow[] = [];
    for (const e of entRows) {
      const taken = await approvedLeaveDays(e.staff_id, e.category, YEAR);
      rows.push({
        staff_id: e.staff_id,
        category: e.category,
        annual_entitlement_days: e.annual_entitlement_days,
        taken,
        remaining: Math.max(0, e.annual_entitlement_days - taken),
      });
    }
    setBalances(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const name = (id: string) => staff.find((s) => s.staff_id === id)?.full_name ?? id;

  // Ensure every active staff has at least an Annual Leave entitlement row shown.
  const staffWithEntitlements = new Set(entitlements.map((e) => e.staff_id));
  const missingStaff = staff.filter((s) => !staffWithEntitlements.has(s.staff_id));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          label="Entitlements Set"
          value={entitlements.length}
          icon={CalendarClock}
          tone="info"
        />
        <StatCard
          label="Staff Without Entitlements"
          value={missingStaff.length}
          icon={CalendarClock}
          tone={missingStaff.length ? "warning" : "positive"}
        />
        <StatCard
          label="Categories"
          value={LEAVE_CATEGORIES.length}
          icon={CalendarClock}
          tone="neutral"
        />
        <StatCard label="Year" value={YEAR} icon={CalendarClock} tone="neutral" />
      </div>

      {adding && (
        <EntitlementForm
          staff={staff}
          onSaved={() => {
            setAdding(false);
            void load();
            onRefresh();
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      {!adding && (
        <PrimaryButton onClick={() => setAdding(true)}>
          <Plus className="w-4 h-4" /> Set entitlement
        </PrimaryButton>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground text-center py-6">Calculating balances…</p>
      ) : balances.length === 0 ? (
        <EmptyState
          message="No leave entitlements configured"
          hint="Set annual entitlements for staff to track balances."
        />
      ) : (
        <div className="border border-border rounded-xl bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Employee</th>
                <th className="text-left font-semibold px-4 py-3">Category</th>
                <th className="text-right font-semibold px-4 py-3">Entitled</th>
                <th className="text-right font-semibold px-4 py-3">Taken</th>
                <th className="text-right font-semibold px-4 py-3">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {balances.map((b, i) => (
                <tr key={i} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium text-foreground">{name(b.staff_id)}</td>
                  <td className="px-4 py-3">{b.category}</td>
                  <td className="px-4 py-3 text-right">{b.annual_entitlement_days}</td>
                  <td className="px-4 py-3 text-right">{b.taken}</td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${b.remaining === 0 ? "text-destructive" : "text-foreground"}`}
                  >
                    {b.remaining}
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

function EntitlementForm({
  staff,
  onSaved,
  onCancel,
}: {
  staff: HRStaffRow[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [staffId, setStaffId] = useState(staff[0]?.staff_id ?? "");
  const [category, setCategory] = useState<string>(LEAVE_CATEGORIES[0] ?? "Annual Leave");
  const [days, setDays] = useState(20);
  const [accrual, setAccrual] = useState(new Date().toISOString().slice(0, 7) + "-01");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (!staffId) {
      setErr("Select a staff member.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from("emis_leave_entitlements").upsert(
        {
          staff_id: staffId,
          category,
          annual_entitlement_days: Number(days),
          accrual_start: accrual || null,
          notes,
        },
        { onConflict: "staff_id,category" },
      );
      if (error) throw error;
      onSaved();
    } catch (e: any) {
      setErr(e?.message ?? "Could not save the entitlement.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-3">
      <h3 className="text-sm font-bold text-foreground">Set Leave Entitlement</h3>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Employee">
          <select className={inputCls} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
            {staff.map((s) => (
              <option key={s.staff_id} value={s.staff_id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Leave Category">
          <select
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {LEAVE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Annual Entitlement (days)">
          <input
            type="number"
            min={0}
            className={inputCls}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </Field>
        <Field label="Accrual Start">
          <input
            type="date"
            className={inputCls}
            value={accrual}
            onChange={(e) => setAccrual(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Notes">
        <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton onClick={submit} disabled={busy}>
          {busy ? "Saving…" : "Save entitlement"}
        </PrimaryButton>
      </div>
    </div>
  );
}

function HistoryTab({ staff, leaves }: { staff: HRStaffRow[]; leaves: any[] }) {
  const name = (id: string) => staff.find((s) => s.staff_id === id)?.full_name ?? id;
  const sorted = useMemo(
    () => [...leaves].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")),
    [leaves],
  );
  if (sorted.length === 0)
    return (
      <EmptyState message="No leave history" hint="Submitted leave requests will appear here." />
    );
  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden">
      <HistoryView
        section="hr-leave"
        rows={sorted}
        entry={(r) => String(r.leave_id + "|" + r.status)}
      >
        {(visible) => (
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Employee</th>
                <th className="text-left font-semibold px-4 py-3">Category</th>
                <th className="text-left font-semibold px-4 py-3">Dates</th>
                <th className="text-left font-semibold px-4 py-3">Submitted</th>
                <th className="text-left font-semibold px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.slice(0, 200).map((l) => (
                <tr key={l.leave_id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium text-foreground">{name(l.staff_id)}</td>
                  <td className="px-4 py-3">{l.category}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {fmtDate(l.start_date)} – {fmtDate(l.end_date)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{fmtDate(l.created_at)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={l.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </HistoryView>
    </div>
  );
}

function ReportTab({ staff }: { staff: HRStaffRow[] }) {
  const [year, setYear] = useState(YEAR);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const run = useCallback(async () => {
    setLoading(true);
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const { data } = await supabase
      .from("emis_leave_requests")
      .select("staff_id,category,start_date,end_date,status")
      .gte("start_date", start)
      .lte("end_date", end)
      .order("start_date");
    const all = (data ?? []) as any[];
    const byStaff: Record<string, any> = {};
    for (const s of staff) {
      byStaff[s.staff_id] = {
        name: s.full_name,
        dept: s.department_name,
        approved: 0,
        pending: 0,
        declined: 0,
        total: 0,
      };
    }
    for (const l of all) {
      if (!byStaff[l.staff_id])
        byStaff[l.staff_id] = {
          name: l.staff_id,
          dept: "—",
          approved: 0,
          pending: 0,
          declined: 0,
          total: 0,
        };
      byStaff[l.staff_id].total += 1;
      if (l.status === "approved") byStaff[l.staff_id].approved += 1;
      else if (l.status === "submitted" || l.status === "pending") byStaff[l.staff_id].pending += 1;
      else if (l.status === "declined") byStaff[l.staff_id].declined += 1;
    }
    setRows(Object.values(byStaff).filter((r) => r.total > 0));
    setLoading(false);
  }, [staff, year]);

  useEffect(() => {
    void run();
  }, [run]);

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <Field label="Year">
          <input
            type="number"
            className={inputCls + " w-32"}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </Field>
        <SecondaryButton onClick={run}>
          <RefreshCw className="w-4 h-4" /> Run report
        </SecondaryButton>
      </div>
      {loading ? (
        <p className="text-sm text-muted-foreground text-center py-6">Generating…</p>
      ) : rows.length === 0 ? (
        <EmptyState message="No leave records for this year" />
      ) : (
        <div className="border border-border rounded-xl bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Employee</th>
                <th className="text-left font-semibold px-4 py-3">Department</th>
                <th className="text-right font-semibold px-4 py-3">Approved</th>
                <th className="text-right font-semibold px-4 py-3">Pending</th>
                <th className="text-right font-semibold px-4 py-3">Declined</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium text-foreground">{r.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.dept ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                    {r.approved}
                  </td>
                  <td className="px-4 py-3 text-right text-amber-600">{r.pending}</td>
                  <td className="px-4 py-3 text-right text-destructive">{r.declined}</td>
                  <td className="px-4 py-3 text-right font-bold">{r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
