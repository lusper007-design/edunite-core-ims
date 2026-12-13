import { useTaskSync } from "@/lib/use-task-sync";
/**
 * FinanceLeadDashboard — the Finance Lead / CFO Dashboard shell.
 *
 * Original four applications per the spec:
 *   1. Requisitions           2. Finance Manager Tasks
 *   3. Executive Submissions  4. Invoices
 *
 * Expanded financial-management applications:
 *   5. Budgets   6. Expenditure   7. Payments   8. Income
 *   9. Reconciliation   10. Financial Reporting   11. Financial Periods
 *
 * Driven entirely by live EMIS records (cross-dept requisitions routed to
 * FINANCE + staff_tasks, plus the finance-expansion tables). A failed query
 * shows an error, never a misleading zero. Reuses the existing EMIS
 * architecture — no duplicate finance system.
 */
import { useState, useCallback, useEffect } from "react";
import {
  loadFinanceWorkspace,
  type FinanceWorkspaceData,
  FinanceHeader,
  FinanceErrorBanner,
} from "./finance-lead/FinanceShared";
import {
  loadFinanceExpansion,
  type FinanceExpansionData,
} from "./finance-lead/FinanceExpansionShared";
import { FinanceOverview } from "./finance-lead/FinanceOverview";
import { FinanceRequisitions } from "./finance-lead/FinanceRequisitions";
import { FinanceManagerTasks } from "./finance-lead/FinanceManagerTasks";
import { FinanceExecutiveSubmissions } from "./finance-lead/FinanceExecutiveSubmissions";
import { FinanceInvoices } from "./finance-lead/FinanceInvoices";
import { FinanceBudgets } from "./finance-lead/FinanceBudgets";
import { FinanceExpenditure } from "./finance-lead/FinanceExpenditure";
import { FinancePayments } from "./finance-lead/FinancePayments";
import { FinanceIncome } from "./finance-lead/FinanceIncome";
import { FinanceReconciliation } from "./finance-lead/FinanceReconciliation";
import { FinanceReporting } from "./finance-lead/FinanceReporting";
import { FinancePeriods } from "./finance-lead/FinancePeriods";
import { financeViewFromTab, financeTabFromView, type FinanceViewId } from "./finance-apps";

export interface FinanceLeadDashboardProps {
  activeSection?: FinanceViewId;
  onSectionChange?: (view: FinanceViewId) => void;
}

const emptyExpansion: FinanceExpansionData = {
  budgets: [],
  budgetRevisions: [],
  expenditures: [],
  payments: [],
  income: [],
  reconciliations: [],
  periods: [],
  departments: [],
  staff: [],
};

export function FinanceLeadDashboard({
  activeSection,
  onSectionChange,
}: FinanceLeadDashboardProps = {}) {
  const [recentId, setRecentId] = useState<string | null>(null);
  const [internalView, setInternalView] = useState<FinanceViewId>("overview");
  const view = activeSection ?? internalView;
  const setView = useCallback(
    (v: FinanceViewId) => {
      setInternalView(v);
      onSectionChange?.(v);
    },
    [onSectionChange],
  );

  const [data, setData] = useState<FinanceWorkspaceData | null>(null);
  const [expansion, setExpansion] = useState<FinanceExpansionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [ws, exp] = await Promise.all([loadFinanceWorkspace(), loadFinanceExpansion()]);
      setData(ws);
      setExpansion(exp);
    } catch (err) {
      setData(null);
      setExpansion(null);
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not load Finance dashboard data.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useTaskSync(load);

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted-foreground">
        Loading Finance Dashboard…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <FinanceHeader
          title="Finance Lead"
          description="Edunite2Serve Finance & Accounts"
          onRefresh={refresh}
          refreshing={refreshing}
        />
        <FinanceErrorBanner error={error ?? "Unknown error"} />
      </div>
    );
  }

  const nav = (v: FinanceViewId) => setView(v);
  const exp = expansion ?? emptyExpansion;
  const recent = view === "overview" ? data.requisitions.find((r) => r.id === recentId) : undefined;

  return (
    <div className="space-y-5">
      {view === "overview" && !recent && (
        <FinanceOverview onOpen={setRecentId} data={data} expansion={exp} onNavigate={nav} />
      )}
      {(view === "requisitions" || recent) && (
        <FinanceRequisitions
          {...(recent ? { initialRequest: recent, onBack: () => setRecentId(null) } : {})}
          data={data}
          onNavigate={nav}
          onRefresh={refresh}
          refreshing={refreshing}
        />
      )}
      {view === "manager-tasks" && (
        <FinanceManagerTasks
          data={data}
          onNavigate={nav}
          onRefresh={refresh}
          refreshing={refreshing}
        />
      )}
      {view === "exec-submissions" && (
        <FinanceExecutiveSubmissions
          data={data}
          onNavigate={nav}
          onRefresh={refresh}
          refreshing={refreshing}
        />
      )}
      {view === "invoices" && (
        <FinanceInvoices data={data} onNavigate={nav} onRefresh={refresh} refreshing={refreshing} />
      )}
      {view === "budgets" && (
        <FinanceBudgets
          expansion={exp}
          requisitions={data.requisitions}
          onRefresh={refresh}
          refreshing={refreshing}
        />
      )}
      {view === "expenditure" && (
        <FinanceExpenditure expansion={exp} onRefresh={refresh} refreshing={refreshing} />
      )}
      {view === "payments" && (
        <FinancePayments
          expansion={exp}
          requisitions={data.requisitions}
          onRefresh={refresh}
          refreshing={refreshing}
        />
      )}
      {view === "income" && (
        <FinanceIncome expansion={exp} onRefresh={refresh} refreshing={refreshing} />
      )}
      {view === "reconciliation" && (
        <FinanceReconciliation expansion={exp} onRefresh={refresh} refreshing={refreshing} />
      )}
      {view === "reporting" && (
        <FinanceReporting expansion={exp} requisitions={data.requisitions} />
      )}
      {view === "periods" && (
        <FinancePeriods expansion={exp} onRefresh={refresh} refreshing={refreshing} />
      )}
    </div>
  );
}

export { financeViewFromTab, financeTabFromView };
