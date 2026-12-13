import { HistoryView } from "@/lib/components/HistoryView";
/**
 * MealExecutiveReports — Application 3.
 *
 * The MEAL Lead consolidates collected and reviewed data into reports submitted
 * to the configured Executive Lead. Reuses the existing EMIS reporting workflow
 * (emis_reporting_save exr.draft / exr.submit / exr.resubmit) and the shared
 * LeadExrForm, so the report routes to the real Executive Lead dashboard and
 * review feedback returns here — no second executive reporting database.
 *
 * Flow: MEAL creates report → submits to Executive Lead → report appears under
 * the Executive's Pending Review → Executive reviews / requests changes →
 * feedback and status return here → MEAL may revise & resubmit.
 */
import { useState } from "react";
import { Send, FileText, RotateCcw, Plus, CheckCircle2, Clock } from "lucide-react";
import type { MealWorkspaceData } from "./MealLeadShared";
import { STATUS_COLORS, statusLabel, type ExecutiveReport } from "../../types/reporting-framework";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
} from "../ui-primitives";
import { LeadExrForm } from "../lead-inbox/LeadExrForm";
import { fmtDate } from "./MealLeadShared";
import type { MealViewId } from "../meal-lead-apps";

export function MealExecutiveReports({
  data,
  onRefresh,
  onNavigate,
}: {
  data: MealWorkspaceData;
  onRefresh: () => void;
  onNavigate: (v: MealViewId) => void;
}) {
  const ws = data.workspace;
  const [showForm, setShowForm] = useState(false);
  const [revise, setRevise] = useState<ExecutiveReport | undefined>(undefined);

  const myReports = ws?.executiveReports ?? [];
  const pendingReview = myReports.filter(
    (r) => r.status === "submitted" || r.status === "changes_requested",
  );
  const changesRequested = myReports.filter((r) => r.status === "changes_requested");

  const done = async () => {
    setShowForm(false);
    setRevise(undefined);
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Executive Reports
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Submit consolidated MEAL reports to the Executive Lead for review
          </p>
        </div>
        {!showForm && !revise && (
          <PrimaryButton onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Create Report
          </PrimaryButton>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Send className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase">Submitted</span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-1">
            {myReports.filter((r) => r.status === "submitted").length}
          </p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase">Awaiting Exec Review</span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-1">{pendingReview.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <RotateCcw className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase">Changes Requested</span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-1">{changesRequested.length}</p>
        </div>
      </div>

      {(showForm || revise) && ws && (
        <LeadExrForm
          routes={ws.routes}
          onDone={done}
          editing={revise}
          sourceReports={ws.operationalReports}
        />
      )}

      {!ws?.routes?.length && !showForm && !revise && (
        <SectionCard title="No executive route configured" icon={FileText}>
          <EmptyState
            message="No reporting route to the Executive Lead is configured"
            hint="Contact the Super Admin to configure the MEAL → Executive Lead reporting relationship."
          />
        </SectionCard>
      )}

      <SectionCard
        title="My Executive Reports"
        icon={FileText}
        description={`${myReports.length} report(s) on record`}
      >
        {myReports.length === 0 ? (
          <EmptyState
            message="No executive reports yet"
            hint="Create a report and submit it to the Executive Lead for review."
          />
        ) : (
          <HistoryView
            section="executive-reports"
            rows={myReports}
            entry={(r) => String(r.id + "|" + r.status)}
          >
            {(visible) => (
              <div className="space-y-2.5">
                {visible.map((r) => (
                  <div
                    key={r.id}
                    className="border border-border rounded-xl bg-card overflow-hidden"
                  >
                    <div className="px-4 py-3 flex items-center gap-3 flex-wrap">
                      <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold truncate">{r.title}</span>
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              STATUS_COLORS[r.status] ?? "bg-muted text-muted-foreground"
                            }`}
                          >
                            {statusLabel(r.status)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {r.reference} · {r.period_label}
                          {r.recipient_name ? ` → ${r.recipient_name}` : ""}
                        </p>
                      </div>
                      {r.status === "changes_requested" && (
                        <SecondaryButton
                          onClick={() => {
                            setRevise(r);
                            setShowForm(false);
                          }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Revise & Resubmit
                        </SecondaryButton>
                      )}
                    </div>
                    {r.feedback && (
                      <div className="px-4 pb-3 -mt-1">
                        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 p-3">
                          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">
                            Executive Feedback
                          </p>
                          <p className="text-sm">{r.feedback}</p>
                        </div>
                      </div>
                    )}
                    {r.status === "reviewed" && (
                      <div className="px-4 pb-3 -mt-1">
                        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <p className="text-sm text-emerald-800 dark:text-emerald-200">
                            Reviewed by the Executive Lead · {fmtDate(r.reviewed_at)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </HistoryView>
        )}
      </SectionCard>
    </div>
  );
}
