import { HistoryView } from "../HistoryView";
import { RequestPreview, RequisitionReader } from "./RequisitionReader";
/**
 * FinanceExecutiveSubmissions — reviewed requisitions the CFO has forwarded
 * to the Executive Director, plus the ED's decision feedback.
 *
 * CFO review is NOT executive approval. The ED records the authorized
 * decision (approve / reject / return) and may request an invoice. The
 * decision and feedback return to the CFO here.
 */
import { useState, useMemo } from "react";
import { SectionCard, SecondaryButton, EmptyState } from "../ui-primitives";
import { Send, RefreshCw } from "lucide-react";
import type { FinanceWorkspaceData, FinanceRequisition } from "./FinanceShared";
import type { FinanceViewId } from "../finance-apps";

export function FinanceExecutiveSubmissions({
  data,
  onNavigate,
  onRefresh,
  refreshing,
}: {
  data: FinanceWorkspaceData;
  onNavigate: (v: FinanceViewId) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [openReq, setOpenReq] = useState<FinanceRequisition | null>(null);

  const forwarded = useMemo(
    () =>
      data.requisitions.filter(
        (r) =>
          r.status === "Forwarded to Executive Director" ||
          r.status === "Approved by Executive Director" ||
          r.status === "Rejected by Executive Director" ||
          r.status === "Returned by Executive Director" ||
          r.status === "Invoice Requested",
      ),
    [data.requisitions],
  );

  const awaitingDecision = forwarded.filter((r) => r.status === "Forwarded to Executive Director");
  const decided = forwarded.filter((r) => r.ed_decision);

  if (openReq)
    return (
      <RequisitionReader
        req={data.requisitions.find((r) => r.id === openReq.id) ?? openReq}
        onClose={() => setOpenReq(null)}
      >
        {openReq.status === "Invoice Requested" && (
          <SecondaryButton onClick={() => onNavigate("invoices")}>Go to invoices</SecondaryButton>
        )}
      </RequisitionReader>
    );
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Executive Submissions
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Reviewed requisitions forwarded to the Executive Director and their decisions
          </p>
        </div>
        <SecondaryButton onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </SecondaryButton>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            Awaiting ED Decision
          </p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{awaitingDecision.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            ED Decisions Received
          </p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{decided.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            Invoice Requests
          </p>
          <p className="text-2xl font-bold text-primary mt-1">
            {forwarded.filter((r) => r.status === "Invoice Requested").length}
          </p>
        </div>
      </div>

      {forwarded.length === 0 ? (
        <SectionCard title="Forwarded Requisitions" icon={Send}>
          <EmptyState
            message="No requisitions forwarded yet"
            hint="Reviewed requisitions you forward to the Executive Director appear here, along with the ED's decision."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="Forwarded Requisitions"
          icon={Send}
          description={`${forwarded.length} requisition(s)`}
        >
          <HistoryView
            section="forwarded"
            rows={forwarded}
            entry={(r) => [r.id, r.status, r.comments?.length].join("|")}
          >
            {(visible) => (
              <div className="grid gap-3 md:grid-cols-2">
                {visible.map((r) => (
                  <RequestPreview req={r} key={r.id} onOpen={() => setOpenReq(r)} />
                ))}
              </div>
            )}
          </HistoryView>
        </SectionCard>
      )}
    </div>
  );
}
