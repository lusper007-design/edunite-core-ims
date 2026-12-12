/**
 * FinanceOverview — the CFO landing view.
 *
 * Actionable counts only, each card navigating to its application:
 *  - Requisitions awaiting CFO review
 *  - Finance Manager tasks pending review
 *  - Requisitions forwarded to / decided by the ED
 *  - Invoices awaiting submission
 *  - Budget utilisation, expenditure, payments, income, reconciliation
 */
import {
  Inbox,
  ListTodo,
  Send,
  Receipt,
  Clock,
  AlertTriangle,
  PiggyBank,
  Wallet,
  CreditCard,
  TrendingUp,
  Scale,
} from "lucide-react";
import type { FinanceWorkspaceData, FinanceRequisition } from "./FinanceShared";
import type { FinanceExpansionData } from "./FinanceExpansionShared";
import { fmtMoney, calcBudgetUtilisation } from "./FinanceExpansionShared";
import type { FinanceViewId } from "../finance-apps";
import { StatCard, SectionCard, EmptyState, StatusBadge } from "../ui-primitives";
import { fmtDate } from "./FinanceShared";

export function FinanceOverview({
  data,
  expansion,
  onNavigate,
}: {
  data: FinanceWorkspaceData;
  expansion: FinanceExpansionData;
  onNavigate: (v: FinanceViewId) => void;
}) {
  const { requisitions, tasks } = data;
  const { budgets, expenditures, payments, income, reconciliations } = expansion;

  const awaitingReview = requisitions.filter(
    (r) =>
      r.status === "Submitted" || r.status === "Resubmitted" || r.status === "Under CFO Review",
  );
  const forwardedToEd = requisitions.filter(
    (r) =>
      r.status === "Forwarded to Executive Director" ||
      r.status === "Approved by Executive Director",
  );
  const edDecided = requisitions.filter(
    (r) => r.ed_decision && r.ed_decision !== "Invoice Requested",
  );
  const invoicesPending = requisitions.filter(
    (r) =>
      r.status === "Invoice Requested" ||
      (r.status === "Approved by Executive Director" && !r.invoice_submitted_at),
  );
  const tasksPendingReview = tasks.filter((t) => t.progression === "pending_review");

  // Expansion summary figures (computed from actual records).
  const approvedBudgets = budgets.filter((b) => b.status === "approved" || b.status === "revised");
  const totalBudget = approvedBudgets.reduce((s, b) => s + b.approved_limit, 0);
  const totalExpenditure = expenditures
    .filter((e) => e.status !== "reversed")
    .reduce((s, e) => s + e.amount, 0);
  const pendingPayments = payments.filter(
    (p) => p.status !== "confirmed" && p.status !== "reversed",
  );
  const totalIncome = income.reduce((s, i) => s + i.amount_received, 0);
  const pendingReconciliation = reconciliations.filter(
    (r) => r.status === "draft" || r.status === "variance" || r.status === "in_review",
  );

  // Overall budget utilisation across all approved budgets.
  const overallUtil = approvedBudgets.reduce(
    (acc, b) => {
      const u = calcBudgetUtilisation(b, expenditures, 0);
      acc.expenditure += u.expenditure;
      acc.pending += u.pending;
      return acc;
    },
    { expenditure: 0, pending: 0 },
  );
  const overallPct =
    totalBudget > 0
      ? Math.round(((overallUtil.expenditure + overallUtil.pending) / totalBudget) * 1000) / 10
      : 0;

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-extrabold">Finance activity</h2>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <button onClick={() => onNavigate("requisitions")} className="text-left">
          <StatCard
            label="Requisitions Awaiting Review"
            value={awaitingReview.length}
            hint="From Departmental Leads"
            icon={Inbox}
            tone="review"
          />
        </button>
        <button onClick={() => onNavigate("manager-tasks")} className="text-left">
          <StatCard
            label="Tasks Pending Review"
            value={tasksPendingReview.length}
            hint="Finance Manager submissions"
            icon={ListTodo}
            tone="pending"
          />
        </button>
        <button onClick={() => onNavigate("exec-submissions")} className="text-left">
          <StatCard
            label="Forwarded to Executive"
            value={forwardedToEd.length}
            hint={`${edDecided.length} decided`}
            icon={Send}
            tone="info"
          />
        </button>
        <button onClick={() => onNavigate("invoices")} className="text-left">
          <StatCard
            label="Invoices Awaiting Submission"
            value={invoicesPending.length}
            hint="ED invoice requests"
            icon={Receipt}
            tone="warning"
          />
        </button>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <button onClick={() => onNavigate("budgets")} className="text-left">
          <StatCard
            label="Approved Budget"
            value={fmtMoney(totalBudget)}
            hint={`${overallPct}% utilised`}
            icon={PiggyBank}
            tone="info"
          />
        </button>
        <button onClick={() => onNavigate("expenditure")} className="text-left">
          <StatCard
            label="Total Expenditure"
            value={fmtMoney(totalExpenditure)}
            hint={`${expenditures.length} transactions`}
            icon={Wallet}
            tone="warning"
          />
        </button>
        <button onClick={() => onNavigate("payments")} className="text-left">
          <StatCard
            label="Payments Pending"
            value={pendingPayments.length}
            hint="Awaiting processing"
            icon={CreditCard}
            tone="pending"
          />
        </button>
        <button onClick={() => onNavigate("income")} className="text-left">
          <StatCard
            label="Total Income"
            value={fmtMoney(totalIncome)}
            hint={`${income.length} records`}
            icon={TrendingUp}
            tone="review"
          />
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Recent Requisitions" icon={Inbox}>
          {requisitions.length === 0 ? (
            <EmptyState
              message="No requisitions yet"
              hint="Requisitions from Departmental Leads appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {requisitions.slice(0, 5).map((r) => (
                <RequisitionRow key={r.id} r={r} onClick={() => onNavigate("requisitions")} />
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Reconciliation & Payments" icon={Scale}>
          <div className="space-y-2.5">
            <button
              onClick={() => onNavigate("reconciliation")}
              className="w-full text-left rounded-lg border border-border/70 p-3 hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">Reconciliations Pending</p>
                <StatusBadge
                  status={pendingReconciliation.length > 0 ? "Pending" : "Reconciled"}
                  className="text-[11px] !px-2 !py-0.5"
                />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {pendingReconciliation.length} reconciliation(s) awaiting review
              </p>
            </button>
            <button
              onClick={() => onNavigate("payments")}
              className="w-full text-left rounded-lg border border-border/70 p-3 hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">Recent Payments</p>
                <CreditCard className="w-4 h-4 text-muted-foreground" />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {payments.length} payment record(s) · {pendingPayments.length} pending
              </p>
            </button>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

function RequisitionRow({ r, onClick }: { r: FinanceRequisition; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-lg border border-border/70 p-3 hover:border-primary/40 transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">{r.title}</p>
          <p className="text-xs text-muted-foreground font-mono">{r.reference}</p>
        </div>
        <StatusBadge status={r.status} className="text-[11px] !px-2 !py-0.5" />
      </div>
      <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
        <span>From: {r.originating_department_name}</span>
        <span>{fmtDate(r.created_at)}</span>
      </div>
    </button>
  );
}
