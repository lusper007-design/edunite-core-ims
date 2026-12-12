import { ConnectedInbox } from "./inbox/ConnectedInbox";
/**
 * ReportingHub — Role-aware wrapper for all EMIS reporting dashboards.
 *
 * Automatically selects the right view(s) for the authenticated user:
 *
 *  Staff / Team Lead  → OperationalReporting (submit SoW, operational reports, track actions)
 *  VLC Lead           → LeadInboxView(operational) + OperationalReporting (for own HR & exec routes)
 *  HR Lead            → LeadInboxView(hr) + OperationalReporting (for own HR obligations)
 *  Executive Lead     → LeadInboxView(executive) + summary across departments
 *  Super Admin        → ReportingRelationshipsAdmin (configure routes)
 *
 * Every user also has the OperationalReporting tab for their own submission obligations,
 * because all staff (including leads) must submit HR information and may have direct exec routes.
 */
import { useState, useCallback, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, SubTabs } from "./ui-primitives";
import { Network, Inbox, Send, Users, Settings, RefreshCw } from "lucide-react";
import { OperationalReporting } from "./OperationalReporting";
import { LeadInboxView } from "./LeadInboxView";
import { ReportingRelationshipsAdmin } from "./ReportingRelationshipsAdmin";
import type { ReportingWorkspace } from "../types/reporting-framework";

// ── Helpers ───────────────────────────────────────────────────────────────────

function errorMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: string }).message);
  return "An error occurred.";
}

async function loadWorkspace(): Promise<ReportingWorkspace | null> {
  const { data, error } = await (supabase.rpc as any)("emis_reporting_workspace");
  if (error) return null;
  return data as unknown as ReportingWorkspace;
}

async function getHubContext(): Promise<{
  isVlcLead: boolean;
  isHrLead: boolean;
  isExecLead: boolean;
  isSuperAdmin: boolean;
}> {
  // Read from emis_reporting_relationships — if someone is a recipient for a category,
  // they have a lead role in that channel.
  const me = (await (supabase.rpc as any)("emis_reporting_workspace"))
    .data as unknown as ReportingWorkspace | null;
  if (!me) return { isVlcLead: false, isHrLead: false, isExecLead: false, isSuperAdmin: false };

  const { data: inboxOpr } = await (supabase.rpc as any)("emis_lead_inbox", {
    p_category: "operational",
  });
  const { data: inboxHr } = await (supabase.rpc as any)("emis_lead_inbox", { p_category: "hr" });
  const { data: inboxExec } = await (supabase.rpc as any)("emis_lead_inbox", {
    p_category: "executive",
  });

  const hasReporters = (d: unknown): boolean =>
    Boolean(
      d &&
      typeof d === "object" &&
      "reporters" in d &&
      Array.isArray((d as { reporters: unknown[] }).reporters) &&
      (d as { reporters: unknown[] }).reporters.length > 0,
    );

  // Check super admin via has_permission
  const { data: saData } = await (supabase.rpc as any)("emis_has_permission", {
    p_permission: "system.super_admin.access",
  });

  return {
    isVlcLead: hasReporters(inboxOpr),
    isHrLead: hasReporters(inboxHr),
    isExecLead: hasReporters(inboxExec),
    isSuperAdmin: Boolean(saData),
  };
}

// ── Main component ────────────────────────────────────────────────────────────

export function ReportingHub() {
  const [workspace, setWorkspace] = useState<ReportingWorkspace | null>(null);
  const [ctx, setCtx] = useState<{
    isVlcLead: boolean;
    isHrLead: boolean;
    isExecLead: boolean;
    isSuperAdmin: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("my-reporting");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [ws, context] = await Promise.all([loadWorkspace(), getHubContext()]);
      setWorkspace(ws);
      setCtx(context);
    } catch (e) {
      setErr(errorMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (err) {
    return (
      <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
        {err}
      </div>
    );
  }

  // Build tab list based on context
  const tabs = [
    { id: "connected", label: "Report inbox", icon: Inbox },
    { id: "my-reporting", label: "My Reporting", icon: Send },
    ...(ctx?.isVlcLead || ctx?.isHrLead || ctx?.isExecLead
      ? [
          ...(ctx.isVlcLead ? [{ id: "dept-inbox", label: "Operational Inbox", icon: Inbox }] : []),
          ...(ctx.isHrLead ? [{ id: "hr-inbox", label: "HR Inbox", icon: Users }] : []),
          ...(ctx.isExecLead
            ? [{ id: "exec-inbox", label: "Executive Inbox", icon: Network }]
            : []),
        ]
      : []),
    ...(ctx?.isSuperAdmin ? [{ id: "admin", label: "Reporting Admin", icon: Settings }] : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Reporting" description="Submit and track your reports." icon={Network} />

      <div className="flex gap-1 flex-wrap border-b border-border pb-0">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === "connected" && <ConnectedInbox />}
      {tab === "my-reporting" && <OperationalReporting />}
      {tab === "dept-inbox" && (
        <LeadInboxView category="operational" reportingWorkspace={workspace} />
      )}
      {tab === "hr-inbox" && <LeadInboxView category="hr" reportingWorkspace={workspace} />}
      {tab === "exec-inbox" && (
        <LeadInboxView category="executive" reportingWorkspace={workspace} />
      )}
      {tab === "admin" && ctx?.isSuperAdmin && <ReportingRelationshipsAdmin />}
    </div>
  );
}
