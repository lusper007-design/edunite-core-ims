import { useRef, useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  LayoutDashboard,
  Users,
  Building2,
  ShieldCheck,
  Mail,
  ScrollText,
  Settings,
  RefreshCw,
  Loader2,
  Activity,
  GitFork,
  Plug,
  Wrench,
} from "lucide-react";
import {
  getSuperAdminOverviewFn,
  getSecurityAuditLogsFn,
  getEmisAccessGrantsFn,
  toggleStaffAccountStatusFn,
  sendStaffInvitationFn,
} from "@/lib/superadmin.functions";
import { requestPasswordResetFn } from "@/lib/password-reset.functions";
import { useIMS } from "@/lib/ims-context";
import { displayNameFromEmail } from "@/lib/display-name";
import { OrgSettingsPanel } from "../admin/OrgSettingsPanel";
import { OverviewTab } from "./OverviewTab";
import { UserManagementTab } from "./UserManagementTab";
import { DepartmentManagementTab } from "./DepartmentManagementTab";
import { InvitationsTab } from "./InvitationsTab";
import { OrgAndAccessTab } from "./OrgAndAccessTab";
import { DepartmentAccess } from "../hr/DepartmentAccess";
import { ReportingRelationshipsAdmin } from "../ReportingRelationshipsAdmin";
import { SuperAdminWorkflowTab } from "./SuperAdminWorkflowTab";
import { SystemMaintenanceTab } from "./SystemMaintenanceTab";
import { JiraIntegrationTab } from "./JiraIntegrationTab";
import type { SuperAdminTab, SuperAdminState } from "./types";

/** Tile colour classes for the nine Super Admin applications (coordinated palette). */
export const APP_TILE_COLORS: Record<SuperAdminTab, string> = {
  overview: "bg-brand text-white",
  users: "bg-brand-teal text-white",
  departments: "bg-brand-sky text-white",
  rbac: "bg-brand-deepgreen text-white",
  invitations: "bg-brand-gold text-white",
  audit: "bg-brand-magenta text-white",
  settings: "bg-brand text-white",
  workflows: "bg-brand-orange text-white",
  maintenance: "bg-brand-teal text-white",
  jira: "bg-brand-deepgreen text-white",
};

export const SUPERADMIN_TABS: {
  id: SuperAdminTab;
  label: string;
  sublabel?: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  {
    id: "users",
    label: "Manage staff",
    sublabel: "includes Staff Directory",
    icon: Users,
  },
  { id: "departments", label: "Departments & Roles", icon: Building2 },
  { id: "rbac", label: "Organisation & Access", icon: ShieldCheck },
  { id: "invitations", label: "Invitations & Notifications", icon: Mail },
  { id: "audit", label: "Security & Auditing", icon: ScrollText },
  { id: "settings", label: "System Settings", icon: Settings },
  { id: "workflows", label: "Workflow Management", icon: GitFork },
  { id: "maintenance", label: "System Maintenance", icon: Wrench },
  { id: "jira", label: "Jira Integration", icon: Plug },
];

interface SuperAdminDashboardProps {
  activeModuleTab?: SuperAdminTab | undefined;
  onNavigateModule?: ((tab: SuperAdminTab) => void) | undefined;
}

export function SuperAdminDashboard({
  activeModuleTab,
  onNavigateModule,
}: SuperAdminDashboardProps = {}) {
  const { currentUser } = useIMS();
  const adminEmail = currentUser?.email ?? "system administrator";
  // Derive display name dynamically from the authenticated email — never hard-coded.
  const [authEmail, setAuthEmail] = useState<string | null>(adminEmail);
  const [internalTab, setInternalTab] = useState<SuperAdminTab>("overview");

  // Resolve the authoritative authenticated email from the session so the
  // header always reflects the signed-in account (not a stale persona).
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const email = data.user?.email ?? null;
      if (email) setAuthEmail(email);
    });
    return () => {
      active = false;
    };
  }, []);

  const effectiveEmail = authEmail ?? adminEmail;
  const effectiveName = displayNameFromEmail(effectiveEmail);

  const tab = activeModuleTab ?? internalTab;
  const setTab = (newTab: SuperAdminTab) => {
    setInternalTab(newTab);
    onNavigateModule?.(newTab);
  };
  const [state, setState] = useState<SuperAdminState>({
    stats: null,
    staffList: [],
    auditLogs: [],
    accessGrants: [],
    loading: true,
    refreshing: false,
    error: null,
  });
  const invitations = state.staffList.flatMap((s) =>
    s.invitation
      ? [{ ...s.invitation, canManage: s.status !== "inactive" && (!s.authUserId || s.isActive) }]
      : [],
  );
  const version = useRef(0);
  const lastTab = useRef(tab);

  const getOverview = useServerFn(getSuperAdminOverviewFn);
  const getAuditLogs = useServerFn(getSecurityAuditLogsFn);
  const getAccessGrants = useServerFn(getEmisAccessGrantsFn);
  const toggleStatus = useServerFn(toggleStaffAccountStatusFn);
  const sendInvitation = useServerFn(sendStaffInvitationFn);
  const requestReset = useServerFn(requestPasswordResetFn);

  const loadAll = useCallback(async () => {
    const request = ++version.current;
    setState((s) => ({ ...s, refreshing: true, error: null }));
    try {
      const [overviewR, auditR, grantsR] = await Promise.allSettled([
        getOverview(),
        getAuditLogs({ data: { limit: 100 } }),
        getAccessGrants({ data: {} }),
      ]);

      const overviewRes = overviewR.status === "fulfilled" ? overviewR.value : null;
      if (request !== version.current) return;
      const auditRes = auditR.status === "fulfilled" ? auditR.value : null;
      const grantsRes = grantsR.status === "fulfilled" ? grantsR.value : null;

      if (!overviewRes?.stats || !overviewRes.staff) throw new Error("Staff data unavailable");
      const staffList = overviewRes.staff;
      const failed = [overviewR, auditR, grantsR].filter(
        (r) => r.status === "rejected",
      ) as PromiseRejectedResult[];

      setState({
        stats: (overviewRes as any)?.stats ?? null,
        staffList,
        auditLogs: (auditRes as any)?.logs ?? [],
        accessGrants: (grantsRes as any)?.grants ?? [],
        loading: false,
        refreshing: false,
        error:
          failed.length > 0
            ? "Some data could not be loaded. Click Refresh to retry, or check your connection."
            : null,
      });
    } catch (err: any) {
      if (request !== version.current) return;
      setState((s) => ({
        ...s,
        loading: false,
        refreshing: false,
        error: "Unable to load dashboard data. Please refresh or try again.",
      }));
    }
  }, [getOverview, getAuditLogs, getAccessGrants]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!["users", "invitations", "overview"].includes(tab) || state.refreshing || state.loading)
      return;
    let disposed = false;
    let busy = false;
    const refresh = async () => {
      if (document.hidden || busy) return;
      busy = true;
      const current = version.current;
      try {
        const result = await getOverview();
        if (!disposed && current === version.current && result.stats && result.staff) {
          const { stats, staff } = result;
          setState((previous) => ({ ...previous, stats, staffList: staff }));
        }
      } catch {
        // Preserve the directory during a temporary connection failure.
      } finally {
        busy = false;
      }
    };
    if (lastTab.current !== tab) void refresh();
    lastTab.current = tab;
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 45000);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [tab, getOverview, state.refreshing, state.loading]);

  const handleSendInvitation = useCallback(
    async (staffId: string, email: string) => {
      try {
        const res: any = await sendInvitation({ data: { staffId, email, actorId: adminEmail } });
        if (res?.ok) {
          if (res.deliveryStatus === "failed") {
            toast.warning(
              `Invitation created, but the email could not be sent: ${
                res.deliveryError || "the mail service rejected the message"
              }.`,
            );
          } else if (res.deliveryStatus === "delivered") {
            toast.success(`Invitation delivered to ${email}.`);
          } else {
            // Provider accepted the message; delivery confirmation is pending.
            toast.success(
              `Invitation created and the email was accepted by the mail service for ${email}.`,
            );
          }
          await loadAll();
          return {
            success: true,
            deliveryStatus: res.deliveryStatus,
            warning:
              res.deliveryStatus === "failed"
                ? res.deliveryError || "The mail service rejected the invitation email."
                : undefined,
          };
        }
        toast.error(res?.error ?? "Failed to send invitation.");
        return { success: false, error: res?.error };
      } catch (e: any) {
        toast.error(e?.message ?? "Invitation failed.");
        return { success: false, error: e?.message };
      }
    },
    [sendInvitation, loadAll],
  );

  const handleToggleStatus = useCallback(
    async (staffId: string, currentActive: boolean) => {
      try {
        const res: any = await toggleStatus({
          data: { staffId, setActive: !currentActive, actorId: adminEmail },
        });
        if (res?.ok) {
          toast.success(`Account ${!currentActive ? "reactivated" : "suspended"}.`);
          await loadAll();
          return { success: true };
        }
        toast.error(res?.error ?? "Failed to update account status.");
        return { success: false, error: res?.error };
      } catch (e: any) {
        toast.error(e?.message ?? "Status update failed.");
        return { success: false, error: e?.message };
      }
    },
    [toggleStatus, loadAll],
  );

  const handleResetPassword = useCallback(
    async (email: string) => {
      try {
        const redirectTo =
          typeof window !== "undefined" ? `${window.location.origin}/auth` : undefined;
        await requestReset({ data: { email, redirectTo } });
        toast.success(`Password reset email sent to ${email}.`);
        return { success: true };
      } catch (e: any) {
        toast.error(e?.message ?? "Password reset failed.");
        return { success: false, error: e?.message };
      }
    },
    [requestReset],
  );

  const handleRevoke = useCallback(
    async (invitationId: string) => {
      const staffId = invitations.find((inv) => inv.id === invitationId && inv.canManage)?.staffId;
      if (!staffId) return { success: false, error: "Invitation unavailable." };
      try {
        const res: any = await toggleStatus({
          data: { staffId, setActive: false, actorId: adminEmail },
        });
        if (res?.ok) {
          toast.success("Invitation access revoked.");
          await loadAll();
          return { success: true };
        }
        return { success: false, error: res?.error };
      } catch (e: any) {
        return { success: false, error: e?.message };
      }
    },
    [invitations, toggleStatus, loadAll, adminEmail],
  );

  const handleResend = useCallback(
    async (invitationId: string) => {
      const inv = invitations.find((i) => i.id === invitationId && i.canManage);
      const staffId = inv?.staffId;
      if (!staffId) return { success: false, error: "Invitation unavailable." };
      const invEmail = inv?.email && inv.email !== "—" ? inv.email : undefined;
      const staff = state.staffList.find((s) => s.staffId === staffId);
      const email = invEmail ?? staff?.email;
      if (!email) {
        toast.error("No email on file for this staff member.");
        return { success: false, error: "No email" };
      }
      return handleSendInvitation(staffId, email);
    },
    [invitations, state.staffList, handleSendInvitation],
  );

  if (state.loading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin mr-2" />
        Loading Super Admin dashboard…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${tab === "overview" ? "emis-welcome" : ""}`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <ShieldCheck className="size-4 text-primary" />
            Super Admin
            <span aria-hidden="true">/</span>
            {tab === "overview" ? (
              <span className="truncate">{effectiveName}</span>
            ) : (
              <button className="text-primary hover:underline" onClick={() => setTab("overview")}>
                Overview
              </button>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {tab === "overview"
              ? "Organisation overview"
              : SUPERADMIN_TABS.find((t) => t.id === tab)?.label}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="rounded-lg border bg-card text-foreground p-2.5 hover:bg-muted disabled:opacity-50"
            aria-label="Refresh data"
            title="Refresh data"
            onClick={loadAll}
            disabled={state.refreshing}
          >
            <RefreshCw className={`size-4 ${state.refreshing ? "animate-spin" : ""}`} />
          </button>
          {tab === "overview" && (
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
              onClick={() => setTab("users")}
            >
              <Users className="size-4" />
              Manage staff
            </button>
          )}
        </div>
      </div>

      {state.error && (
        <div className="rounded-lg border border-destructive/20 bg-destructive/10 text-destructive text-sm px-4 py-3">
          {state.error}
        </div>
      )}

      {/* Tab content */}
      <div className="min-h-[400px]">
        {tab === "overview" && <OverviewTab stats={state.stats} onSelectTab={setTab} />}

        {tab === "users" && (
          <UserManagementTab
            staffList={state.staffList}
            onRefresh={loadAll}
            onSendInvitation={handleSendInvitation}
            onToggleStatus={handleToggleStatus}
            onResetPassword={handleResetPassword}
          />
        )}

        {tab === "departments" && (
          <DepartmentManagementTab
            staffList={state.staffList}
            onRefresh={loadAll}
            onSendInvitation={handleSendInvitation}
          />
        )}

        {tab === "rbac" && (
          <div className="space-y-6">
            <ReportingRelationshipsAdmin />
            <DepartmentAccess staff={state.staffList} refresh={loadAll} />
            <OrgAndAccessTab
              staffList={state.staffList}
              accessGrants={state.accessGrants}
              onRefresh={loadAll}
              currentAuthEmail={effectiveEmail}
            />
          </div>
        )}

        {tab === "invitations" && (
          <InvitationsTab
            invitations={invitations}
            staffList={state.staffList}
            onRefresh={loadAll}
            onRevoke={handleRevoke}
            onResend={handleResend}
            onSendInvitation={handleSendInvitation}
          />
        )}

        {tab === "workflows" && <SuperAdminWorkflowTab />}

        {tab === "audit" && <AuditLogsTab logs={state.auditLogs} />}

        {tab === "settings" && <SystemSettingsTab />}

        {tab === "maintenance" && <SystemMaintenanceTab />}

        {tab === "jira" && <JiraIntegrationTab />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Audit logs tab                                                      */
/* ------------------------------------------------------------------ */
function AuditLogsTab({ logs }: { logs: any[] }) {
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
        <h3 className="font-semibold text-foreground text-base flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-primary" />
          Security Audit Trail
        </h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          Immutable record of privileged actions: account changes, invitations, permission
          modifications, and access events.
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground text-sm border border-border rounded-xl bg-card">
          No audit events recorded yet.
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Record</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {logs.map((l: any) => (
                  <tr key={l.id} className="hover:bg-muted/30">
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-foreground">
                      {l.action}
                    </td>
                    <td className="py-2.5 px-4 text-muted-foreground">{l.actor_id}</td>
                    <td className="py-2.5 px-4 text-muted-foreground">
                      <span className="font-mono text-xs">{l.record_ref}</span>
                      <span className="block text-[11px]">{l.record_type}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${
                          l.outcome === "SUCCESS"
                            ? "bg-primary/10 text-primary"
                            : "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {l.outcome}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-muted-foreground max-w-xs truncate">
                      {l.details}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* System settings tab — essential configuration status.              */
/* ------------------------------------------------------------------ */
function SystemSettingsTab() {
  const { state } = useIMS();
  const org = state.orgSettings;

  const integrationSettings = [
    { label: "Email Delivery", value: "Hostinger SMTP (emis@edunite2serve.org)" },
    { label: "Application Domain", value: "emis.edunite2serve.org" },
    { label: "Authentication Provider", value: "Supabase Auth (email + password)" },
    { label: "Database", value: "Postgres (RLS enforced)" },
    { label: "File Storage", value: "Private bucket: emis-evidence" },
    {
      label: "Staff Roster",
      value:
        state.users.length > 0
          ? `${state.users.length} staff across ${state.departments.length} departments`
          : "Connected to EMIS directory",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
        <h3 className="font-semibold text-foreground text-base flex items-center gap-2">
          <Settings className="w-4 h-4 text-primary" />
          Organisation Profile & Branding
        </h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          Editable organisation settings — saved to persistent storage and reflected across the
          application. Timezone: {org.timezone}. Unconfirmed fields are left blank for the
          administrator to verify.
        </p>
      </div>

      <OrgSettingsPanel />

      <div className="p-5 rounded-xl border border-border bg-card shadow-sm space-y-4">
        <h4 className="font-semibold text-foreground text-sm flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary" />
          Integration & Service Status
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {integrationSettings.map((s) => (
            <div
              key={s.label}
              className="p-3 rounded-lg border border-border/60 bg-muted/30 flex items-center justify-between"
            >
              <div>
                <div className="text-sm font-semibold text-foreground">{s.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.value}</div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary/10 text-primary">
                configured
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Integration status reflects configuration only — not independently verified delivery. Run
          diagnostics from System Maintenance to check live connectivity.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small stat card helper.                                             */
/* ------------------------------------------------------------------ */
function StatCard({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: number;
  tone: "brand" | "amber" | "muted";
  icon: typeof Users;
}) {
  const toneClass =
    tone === "brand"
      ? "text-primary"
      : tone === "amber"
        ? "text-brand-gold"
        : "text-muted-foreground";
  return (
    <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-sm font-medium">{label}</span>
        <Icon className={`w-4 h-4 ${toneClass}`} />
      </div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight">{value}</div>
    </div>
  );
}
