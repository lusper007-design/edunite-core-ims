import { HistoryView } from "@/lib/components/HistoryView";
/**
 * OperationalReporting — Staff & Team Lead workspace
 *
 * Covers Section 4-A (Staff Dashboard) and 4-B (Team Lead Dashboard)
 * from the EMIS Organizational Reporting Framework spec.
 *
 * Key features:
 *  - View assigned reporting routes (HR, Operational, Executive)
 *  - Submit Scope of Work (→ HR Lead)
 *  - Submit Operational Reports (→ assigned Department Lead)
 *  - Track status of own submissions
 *  - Receive feedback and assigned actions
 *
 * The SoW and Operational Report forms live in ./ReportingForms so they
 * stay focused and can include the document-upload area.
 */
import { useState, useCallback, useEffect } from "react";
import {
  FileText,
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Plus,
  Inbox,
  RefreshCw,
  ArrowUpRight,
  ListTodo,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, SubTabs, PrimaryButton, SecondaryButton } from "./ui-primitives";
import {
  type ReportingWorkspace,
  type ScopeOfWork,
  type OperationalReport,
  type ExecutiveReport,
  STATUS_COLORS,
  statusLabel,
  CATEGORY_LABELS,
} from "../types/reporting-framework";
import { SoWForm, OprForm } from "./ReportingForms";

// ── helpers ──────────────────────────────────────────────────────────────────

function Badge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_COLORS[status] ?? "bg-muted text-muted-foreground"}`}
    >
      {statusLabel(status)}
    </span>
  );
}

function FieldRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-sm whitespace-pre-wrap">{value}</p>
    </div>
  );
}

async function loadWorkspace(): Promise<ReportingWorkspace> {
  const { data, error } = await (supabase.rpc as any)("emis_reporting_workspace");
  if (error) throw error;
  return data as unknown as ReportingWorkspace;
}

function errorMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: string }).message);
  return "An error occurred.";
}

// ── Report card ───────────────────────────────────────────────────────────────

function ReportCard({
  report,
  onRevise,
}: {
  report: OperationalReport | ExecutiveReport;
  onRevise?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden">
      <button
        className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-muted/40 transition-colors"
        onClick={() => setExpanded((x) => !x)}
      >
        <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground truncate">{report.title}</span>
            <Badge status={report.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {report.reference} · {report.period_label}
            {report.recipient_name ? ` → ${report.recipient_name}` : ""}
          </p>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border bg-muted/20">
          {"summary" in report && (
            <div className="pt-3 space-y-2">
              <FieldRow label="Summary" value={report.summary} />
              <FieldRow label="Achievements" value={report.achievements} />
              <FieldRow label="Challenges" value={report.challenges} />
              <FieldRow label="Next Steps" value={report.next_steps} />
            </div>
          )}
          {"executive_summary" in report && (
            <div className="pt-3 space-y-2">
              <FieldRow label="Executive Summary" value={report.executive_summary} />
              <FieldRow label="Key Achievements" value={report.key_achievements} />
              <FieldRow label="Challenges" value={report.challenges} />
              <FieldRow label="Resource Needs" value={report.resource_needs} />
            </div>
          )}
          {report.feedback && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">
                Feedback
              </p>
              <p className="text-sm text-amber-800 dark:text-amber-200 whitespace-pre-wrap">
                {report.feedback}
              </p>
            </div>
          )}
          {(report.status === "changes_requested" || report.status === "draft") && onRevise && (
            <div className="pt-1">
              <SecondaryButton onClick={onRevise}>
                <RotateCcw className="w-3.5 h-3.5" />
                Revise & Resubmit
              </SecondaryButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── SoW Card ─────────────────────────────────────────────────────────────────

function SoWCard({ sow, onRevise }: { sow: ScopeOfWork; onRevise?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden">
      <button
        className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-muted/40 transition-colors"
        onClick={() => setExpanded((x) => !x)}
      >
        <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold truncate">{sow.title}</span>
            <Badge status={sow.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {sow.reference} · {sow.period_label}
          </p>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border bg-muted/20">
          <div className="pt-3 space-y-2">
            <FieldRow label="Responsibilities" value={sow.responsibilities} />
            <FieldRow label="Key Activities" value={sow.key_activities} />
            <FieldRow label="Deliverables" value={sow.deliverables} />
            <FieldRow label="Reporting Cycle" value={sow.reporting_period} />
          </div>
          {sow.hr_feedback && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">
                HR Feedback
              </p>
              <p className="text-sm text-amber-800 dark:text-amber-200">{sow.hr_feedback}</p>
            </div>
          )}
          {sow.status === "returned" && onRevise && (
            <SecondaryButton onClick={onRevise}>
              <RotateCcw className="w-3.5 h-3.5" />
              Revise & Resubmit
            </SecondaryButton>
          )}
        </div>
      )}
    </div>
  );
}

// ── Assigned Actions panel ────────────────────────────────────────────────────

function AssignedActionsPanel({ actions }: { actions: ReportingWorkspace["assignedActions"] }) {
  const [busy, setBusy] = useState(false);

  const updateStatus = async (id: string, status: string) => {
    setBusy(true);
    try {
      const { error } = await (supabase.rpc as any)("emis_reporting_save", {
        p_action: "action.update",
        p_data: { id, status },
      });
      if (error) throw error;
    } finally {
      setBusy(false);
    }
  };

  if (actions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4 text-center">
        No pending actions assigned to you.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {actions.map((a) => (
        <div key={a.id} className="p-4 border border-border rounded-xl bg-card space-y-2">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <p className="text-sm font-semibold">{a.description}</p>
              {a.report_title && (
                <p className="text-xs text-muted-foreground">From: {a.report_title}</p>
              )}
            </div>
            <Badge status={a.status} />
          </div>
          {a.due_at && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Due {new Date(a.due_at).toLocaleDateString()}
            </p>
          )}
          {a.status === "pending" && (
            <div className="flex gap-2 flex-wrap">
              <SecondaryButton disabled={busy} onClick={() => updateStatus(a.id, "in_progress")}>
                Mark In Progress
              </SecondaryButton>
              <PrimaryButton disabled={busy} onClick={() => updateStatus(a.id, "completed")}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Completed
              </PrimaryButton>
            </div>
          )}
          {a.status === "in_progress" && (
            <PrimaryButton disabled={busy} onClick={() => updateStatus(a.id, "completed")}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Mark Completed
            </PrimaryButton>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Routing info panel ────────────────────────────────────────────────────────

function RoutesPanel({ routes }: { routes: ReportingWorkspace["routes"] }) {
  if (routes.length === 0) {
    return (
      <div className="p-4 border border-border rounded-xl bg-muted/40 text-sm text-muted-foreground">
        No reporting routes assigned yet.
      </div>
    );
  }

  const grouped: Record<string, typeof routes> = {};
  for (const r of routes) {
    if (!grouped[r.category]) grouped[r.category] = [];
    grouped[r.category]!.push(r);
  }

  return (
    <div className="space-y-3">
      {Object.entries(grouped).map(([cat, items]) => (
        <div key={cat} className="border border-border rounded-xl bg-card overflow-hidden">
          <div className="px-4 py-2 bg-muted/40 border-b border-border">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {CATEGORY_LABELS[cat as keyof typeof CATEGORY_LABELS] ?? cat} Reporting
            </p>
          </div>
          <div className="divide-y divide-border">
            {items.map((r) => (
              <div key={r.id} className="px-4 py-3 flex items-center gap-3">
                <ArrowUpRight className="w-4 h-4 text-primary shrink-0" />
                <div>
                  <p className="text-sm font-medium">{r.recipient_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.recipient_position}
                    {r.recipient_dept_name ? ` · ${r.recipient_dept_name}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function OperationalReporting() {
  const [data, setData] = useState<ReportingWorkspace | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("routes");
  const [showSoW, setShowSoW] = useState(false);
  const [showOpr, setShowOpr] = useState(false);
  const [reviseSoW, setReviseSoW] = useState<ScopeOfWork | undefined>();
  const [reviseOpr, setReviseOpr] = useState<OperationalReport | undefined>();

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setData(await loadWorkspace());
    } catch (e) {
      setErr(errorMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const done = async () => {
    setShowSoW(false);
    setShowOpr(false);
    setReviseSoW(undefined);
    setReviseOpr(undefined);
    await load();
  };

  const tabs = [
    { id: "routes", label: "My Reporting Routes" },
    { id: "sow", label: "Scope of Work" },
    { id: "reports", label: "Operational Reports" },
    { id: "actions", label: "Assigned Actions" },
  ];

  const pendingActions = data?.assignedActions.filter((a) =>
    ["pending", "in_progress"].includes(a.status),
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Reporting"
        description="Submit and track your reports."
        icon={Inbox}
        actions={
          <SecondaryButton onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </SecondaryButton>
        }
      />

      {err && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
          {err}
        </div>
      )}

      {/* Summary chips */}
      {data && (
        <div className="flex flex-wrap gap-2">
          {[
            {
              icon: ListTodo,
              label: "Pending actions",
              count: pendingActions?.length ?? 0,
              color: "text-blue-600",
            },
            {
              icon: Clock,
              label: "Drafts",
              count:
                (data.operationalReports.filter((r) => r.status === "draft").length ?? 0) +
                (data.scopeOfWork.filter((s) => s.status === "draft").length ?? 0),
              color: "text-muted-foreground",
            },
            {
              icon: AlertTriangle,
              label: "Needs revision",
              count:
                data.operationalReports.filter((r) => r.status === "changes_requested").length +
                data.scopeOfWork.filter((s) => s.status === "returned").length,
              color: "text-amber-600",
            },
            {
              icon: CheckCircle2,
              label: "Reviewed",
              count: data.operationalReports.filter((r) => r.status === "reviewed").length,
              color: "text-green-600",
            },
          ].map(({ icon: Icon, label, count, color }) => (
            <div
              key={label}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-card border border-border text-sm"
            >
              <Icon className={`w-4 h-4 ${color}`} />
              <span className="font-semibold">{count}</span>
              <span className="text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>
      )}

      <SubTabs
        tabs={tabs.map((t) => ({
          ...t,
          badge: t.id === "actions" && pendingActions?.length ? pendingActions.length : undefined,
        }))}
        active={tab}
        onChange={setTab}
      />

      {tab === "routes" && <RoutesPanel routes={data?.routes ?? []} />}

      {tab === "sow" && (
        <div className="space-y-3">
          {!showSoW && !reviseSoW && (
            <div className="flex justify-end">
              <PrimaryButton onClick={() => setShowSoW(true)}>
                <Plus className="w-4 h-4" />
                New Scope of Work
              </PrimaryButton>
            </div>
          )}
          {(showSoW || reviseSoW) && <SoWForm onDone={done} editing={reviseSoW} />}
          {(data?.scopeOfWork ?? []).length === 0 && !showSoW && !reviseSoW ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No Scope of Work submissions yet.
            </p>
          ) : (
            <HistoryView
              section="work-plans"
              rows={data?.scopeOfWork ?? []}
              entry={(r) => String(r.id + "|" + r.status)}
            >
              {(visible) =>
                visible.map((s) => (
                  <SoWCard
                    key={s.id}
                    sow={s}
                    onRevise={() => {
                      setReviseSoW(s);
                      setShowSoW(false);
                    }}
                  />
                ))
              }
            </HistoryView>
          )}
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-3">
          {!showOpr && !reviseOpr && (
            <div className="flex justify-end">
              <PrimaryButton onClick={() => setShowOpr(true)}>
                <Plus className="w-4 h-4" />
                New Report
              </PrimaryButton>
            </div>
          )}
          {(showOpr || reviseOpr) && (
            <OprForm routes={data?.routes ?? []} onDone={done} editing={reviseOpr} />
          )}
          {(data?.operationalReports ?? []).length === 0 && !showOpr && !reviseOpr ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No operational reports submitted yet.
            </p>
          ) : (
            <HistoryView
              section="operational-reports"
              rows={data?.operationalReports ?? []}
              entry={(r) => String(r.id + "|" + r.status)}
            >
              {(visible) =>
                visible.map((r) => (
                  <ReportCard
                    key={r.id}
                    report={r}
                    onRevise={() => {
                      setReviseOpr(r);
                      setShowOpr(false);
                    }}
                  />
                ))
              }
            </HistoryView>
          )}
        </div>
      )}

      {tab === "actions" && <AssignedActionsPanel actions={data?.assignedActions ?? []} />}
    </div>
  );
}
