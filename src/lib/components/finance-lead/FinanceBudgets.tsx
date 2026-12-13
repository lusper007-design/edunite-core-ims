import { HistoryView } from "@/lib/components/HistoryView";
/**
 * FinanceBudgets — organisational budget management & tracking.
 *
 * Finance creates annual organisational budgets, allocates them to departments,
 * projects and categories, sets approved limits and records revisions. For every
 * budget the view shows approved budget, total expenditure, pending commitments
 * (requisitions awaiting ED decision or payment), remaining available, utilisation
 * percentage and variance — all calculated from actual finance records.
 */
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
  Field,
} from "../ui-primitives";
import { PiggyBank, Plus, X, RefreshCw, History } from "lucide-react";
import type { FinanceExpansionData, BudgetRow, ExpenditureRow } from "./FinanceExpansionShared";
import { fmtMoney, fmtDate, inputCls, calcBudgetUtilisation } from "./FinanceExpansionShared";
import type { FinanceRequisition } from "./FinanceShared";
import { pendingRequisitionsFor } from "./FinanceCommitments";

export function FinanceBudgets({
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
  const { budgets, budgetRevisions, expenditures, departments } = expansion;
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openBudget, setOpenBudget] = useState<BudgetRow | null>(null);

  const rows = useMemo(
    () =>
      budgets.map((b) => ({
        budget: b,
        u: calcBudgetUtilisation(
          b,
          expenditures,
          pendingRequisitionsFor(b, requisitions, expenditures),
        ),
      })),
    [budgets, expenditures, requisitions],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Budget Management
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Annual organisational budgets, allocations, revisions and utilisation tracking
          </p>
        </div>
        <div className="flex gap-2">
          <SecondaryButton onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </SecondaryButton>
          <PrimaryButton onClick={() => setShowForm(true)} icon={<Plus className="w-4 h-4" />}>
            New Budget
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

      {rows.length === 0 ? (
        <SectionCard title="Organisational Budgets" icon={PiggyBank}>
          <EmptyState
            message="No budgets created yet"
            hint="Create an annual organisational budget and allocate it to departments, projects and categories."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="Organisational Budgets"
          icon={PiggyBank}
          description={`${rows.length} budget(s)`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                  <th className="py-2 pr-3 font-semibold">Fiscal Year</th>
                  <th className="py-2 pr-3 font-semibold">Title</th>
                  <th className="py-2 pr-3 font-semibold">Scope</th>
                  <th className="py-2 pr-3 font-semibold">Approved</th>
                  <th className="py-2 pr-3 font-semibold">Expenditure</th>
                  <th className="py-2 pr-3 font-semibold">Remaining</th>
                  <th className="py-2 pr-3 font-semibold">Utilisation</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ budget: b, u }) => {
                  const deptName = b.department_code
                    ? (departments.find((d) => d.code === b.department_code)?.name ??
                      b.department_code)
                    : "Organisation-wide";
                  const scope = [deptName, b.project_code, b.category].filter(Boolean).join(" · ");
                  return (
                    <tr key={b.id} className="border-b border-border/60 hover:bg-muted/20">
                      <td className="py-2.5 pr-3 font-mono text-xs font-bold text-primary">
                        {b.fiscal_year}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-foreground">{b.title || "—"}</td>
                      <td className="py-2.5 pr-3 text-muted-foreground">{scope}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {fmtMoney(u.approved, b.currency)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {fmtMoney(u.expenditure, b.currency)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-semibold">
                        {fmtMoney(u.remaining, b.currency)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full"
                              style={{ width: `${Math.min(u.utilisationPct, 100)}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">{u.utilisationPct}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge status={b.status} className="text-[11px] !px-2 !py-0.5" />
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => setOpenBudget(b)}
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
        <BudgetForm
          departments={departments}
          onClose={() => setShowForm(false)}
          onDone={(m) => {
            setMsg(m);
            setShowForm(false);
            onRefresh();
          }}
          onError={setErr}
        />
      )}

      {openBudget && (
        <BudgetDetail
          budget={openBudget}
          departments={departments}
          expenditures={expenditures}
          pendingAmount={pendingRequisitionsFor(openBudget, requisitions, expenditures)}
          revisions={budgetRevisions.filter((r) => r.budget_id === openBudget.id)}
          onClose={() => setOpenBudget(null)}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}

function BudgetForm({
  departments,
  onClose,
  onDone,
  onError,
}: {
  departments: { code: string; name: string }[];
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (e: string) => void;
}) {
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [title, setTitle] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [category, setCategory] = useState("");
  const [approvedLimit, setApprovedLimit] = useState("");
  const [currency, setCurrency] = useState("MWK");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    onError("");
    if (!fiscalYear.trim()) {
      onError("Fiscal year is required.");
      return;
    }
    const limit = Number(approvedLimit);
    if (!approvedLimit.trim() || Number.isNaN(limit)) {
      onError("Enter a valid approved limit.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await (supabase as any).from("emis_budgets").insert({
        fiscal_year: fiscalYear.trim(),
        title: title.trim(),
        department_code: departmentCode || null,
        project_code: projectCode.trim() || null,
        category: category.trim(),
        approved_limit: limit,
        currency,
        notes: notes.trim(),
        status: "approved",
        approved_at: new Date().toISOString(),
      });
      if (error) throw error;
      onDone("Budget created and approved.");
    } catch (e: any) {
      onError(e?.message ?? "Could not create the budget.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="font-bold text-foreground">Create Annual Budget</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fiscal Year" required>
              <input
                className={inputCls}
                value={fiscalYear}
                onChange={(e) => setFiscalYear(e.target.value)}
                placeholder="2026"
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
          <Field label="Budget Title">
            <input
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 2026 Operations Budget"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Department (optional)">
              <select
                className={inputCls}
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value)}
              >
                <option value="">Organisation-wide</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Project / Programme (optional)">
              <input
                className={inputCls}
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                placeholder="e.g. EDU-2026"
              />
            </Field>
          </div>
          <Field label="Budget Category (optional)">
            <input
              className={inputCls}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Personnel, Operations"
            />
          </Field>
          <Field label="Approved Financial Limit" required>
            <input
              className={inputCls}
              type="number"
              value={approvedLimit}
              onChange={(e) => setApprovedLimit(e.target.value)}
              placeholder="0.00"
            />
          </Field>
          <Field label="Notes">
            <textarea
              className={inputCls}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          <div className="flex gap-2 justify-end pt-2 border-t border-border">
            <SecondaryButton onClick={onClose} disabled={busy}>
              Cancel
            </SecondaryButton>
            <PrimaryButton onClick={submit} disabled={busy}>
              {busy ? "Saving…" : "Create & Approve Budget"}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function BudgetDetail({
  budget,
  departments,
  expenditures,
  pendingAmount,
  revisions,
  onClose,
  onRefresh,
}: {
  budget: BudgetRow;
  departments: { code: string; name: string }[];
  expenditures: ExpenditureRow[];
  pendingAmount: number;
  revisions: FinanceExpansionData["budgetRevisions"];
  onClose: () => void;
  onRefresh: () => void;
}) {
  const u = calcBudgetUtilisation(budget, expenditures, pendingAmount);
  const [newLimit, setNewLimit] = useState(String(budget.approved_limit));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const revise = async () => {
    setErr(null);
    const limit = Number(newLimit);
    if (Number.isNaN(limit)) {
      setErr("Enter a valid new limit.");
      return;
    }
    setBusy(true);
    try {
      const { error: revErr } = await (supabase as any).from("emis_budget_revisions").insert({
        budget_id: budget.id,
        previous_limit: budget.approved_limit,
        new_limit: limit,
        reason: reason.trim(),
      });
      if (revErr) throw revErr;
      const { error: updErr } = await (supabase as any)
        .from("emis_budgets")
        .update({ approved_limit: limit, status: "revised" })
        .eq("id", budget.id);
      if (updErr) throw updErr;
      setReason("");
      onRefresh();
      onClose();
    } catch (e: any) {
      setErr(e?.message ?? "Could not record the revision.");
    } finally {
      setBusy(false);
    }
  };

  const deptName = budget.department_code
    ? (departments.find((d) => d.code === budget.department_code)?.name ?? budget.department_code)
    : "Organisation-wide";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h3 className="font-bold text-foreground">{budget.title || "Budget"}</h3>
            <p className="text-xs text-muted-foreground font-mono">FY {budget.fiscal_year}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Detail
              label="Scope"
              value={
                [deptName, budget.project_code, budget.category].filter(Boolean).join(" · ") || "—"
              }
            />
            <Detail label="Status" value={budget.status} />
            <Detail label="Approved" value={fmtMoney(budget.approved_limit, budget.currency)} />
            <Detail label="Created" value={fmtDate(budget.created_at)} />
          </div>

          <div className="rounded-lg border border-border p-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">
              Budget Tracking
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Track label="Approved Budget" value={fmtMoney(u.approved, budget.currency)} />
              <Track label="Total Expenditure" value={fmtMoney(u.expenditure, budget.currency)} />
              <Track label="Pending Commitments" value={fmtMoney(u.pending, budget.currency)} />
              <Track label="Remaining Available" value={fmtMoney(u.remaining, budget.currency)} />
              <Track label="Utilisation" value={`${u.utilisationPct}%`} />
              <Track label="Budget Variance" value={fmtMoney(u.variance, budget.currency)} />
            </div>
          </div>

          <div className="rounded-lg border border-border p-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1">
              <History className="w-3.5 h-3.5" /> Record Budget Revision
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="New Approved Limit">
                <input
                  className={inputCls}
                  type="number"
                  value={newLimit}
                  onChange={(e) => setNewLimit(e.target.value)}
                />
              </Field>
              <Field label="Reason">
                <input
                  className={inputCls}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for revision"
                />
              </Field>
            </div>
            {err && <p className="text-xs text-destructive">{err}</p>}
            <PrimaryButton onClick={revise} disabled={busy}>
              {busy ? "Saving…" : "Record Revision"}
            </PrimaryButton>
          </div>

          {revisions.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Revision History
              </p>
              <HistoryView section="budget-revisions" rows={revisions} entry={(r) => String(r.id)}>
                {(visible) =>
                  visible.map((r) => (
                    <div
                      key={r.id}
                      className="text-xs text-muted-foreground border-l-2 border-primary/40 pl-2"
                    >
                      {fmtDate(r.revised_at)}: {fmtMoney(r.previous_limit, budget.currency)} →{" "}
                      {fmtMoney(r.new_limit, budget.currency)}
                      {r.reason ? ` — ${r.reason}` : ""}
                    </div>
                  ))
                }
              </HistoryView>
            </div>
          )}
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

function Track({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}
