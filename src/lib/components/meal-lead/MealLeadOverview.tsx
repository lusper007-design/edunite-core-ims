/**
 * MealLeadOverview — the MEAL Lead landing view.
 *
 * Four clickable statistics that reflect actual saved records, each navigating
 * to its application:
 *  - Messages sent       — messages the MEAL Lead sent to Departmental Leads
 *  - Responses Received       — operational reports received from Departmental Leads
 *  - Reports Awaiting Executive Review — the MEAL Lead's executive reports under review
 *  - Reports Submitted        — total executive reports the MEAL Lead has submitted
 */
import { Inbox, MessageSquare, Send, Clock, FileText } from "lucide-react";
import type { MealWorkspaceData } from "./MealLeadShared";
import { fmtDate } from "./MealLeadShared";
import type { MealViewId } from "../meal-lead-apps";
import { StatCard, SectionCard, EmptyState, StatusBadge } from "../ui-primitives";
import { STATUS_COLORS, statusLabel } from "../../types/reporting-framework";

export function MealLeadOverview({
  data,
  onNavigate,
}: {
  data: MealWorkspaceData;
  onNavigate: (v: MealViewId) => void;
}) {
  const oprs = data.inbox?.operationalReports ?? [];
  const execReports = data.workspace?.executiveReports ?? [];

  const responsesReceived = oprs.length;
  const awaitingExecReview = execReports.filter(
    (r) => r.status === "submitted" || r.status === "changes_requested",
  ).length;
  const reportsSubmitted = execReports.length;
  const pendingDataReview = oprs.filter((r) => r.status === "submitted").length;

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-extrabold">Monitoring & evaluation</h2>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <button onClick={() => onNavigate("messages")} className="text-left">
          <StatCard
            label="Messages sent"
            value={data.sentMessageCount}

            icon={MessageSquare}
            tone="info"
          />
        </button>
        <button onClick={() => onNavigate("data")} className="text-left">
          <StatCard
            label="Responses Received"
            value={responsesReceived}
            hint={`${pendingDataReview} awaiting review`}
            icon={Inbox}
            tone="review"
          />
        </button>
        <button onClick={() => onNavigate("exec")} className="text-left">
          <StatCard
            label="Reports Awaiting Executive Review"
            value={awaitingExecReview}
            hint="Submitted to the Executive Lead"
            icon={Clock}
            tone="pending"
          />
        </button>
        <button onClick={() => onNavigate("assistant")} className="text-left">
          <StatCard
            label="Reports Submitted"
            value={reportsSubmitted}
            hint="Executive reports on record"
            icon={Send}
            tone="positive"
          />
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Recent Data Submissions" icon={Inbox}>
          {oprs.length === 0 ? (
            <EmptyState
              message="No submissions yet"
              hint="Operational reports from Departmental Leads appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {oprs.slice(0, 5).map((r) => (
                <button
                  key={r.id}
                  onClick={() => onNavigate("data")}
                  className="w-full text-left rounded-lg border border-border/70 p-3 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{r.title}</p>
                      <p className="text-xs text-muted-foreground font-mono">{r.reference}</p>
                    </div>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        STATUS_COLORS[r.status] ?? "bg-muted text-muted-foreground"
                      }`}
                    >
                      {statusLabel(r.status)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                    <span>From: {r.author_name ?? "—"}</span>
                    <span>{fmtDate(r.created_at)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Recent Executive Reports" icon={FileText}>
          {execReports.length === 0 ? (
            <EmptyState
              message="No executive reports yet"
              hint="Create a report and submit it to the Executive Lead."
            />
          ) : (
            <div className="space-y-2.5">
              {execReports.slice(0, 5).map((r) => (
                <button
                  key={r.id}
                  onClick={() => onNavigate("exec")}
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
                    <span>To: {r.recipient_name ?? "Executive Lead"}</span>
                    <span>{fmtDate(r.created_at)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
