import { useCallback, useEffect, useState } from "react";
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
  Wrench,
  ChevronRight,
} from "lucide-react";
import {
  getSuperAdminOverviewFn,
  getSuperAdminStaffListFn,
  getSecurityAuditLogsFn,
  getEmisAccessGrantsFn,
  toggleStaffAccountStatusFn,
  sendStaffInvitationFn,
} from "@/lib/superadmin.functions";
import { requestPasswordResetFn } from "@/lib/password-reset.functions";
import { useIMS } from "@/lib/ims-context";
import { displayNameFromEmail, initialsFromDisplayName } from "@/lib/display-name";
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
    label: "User Management",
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
  const adminName = displayNameFromEmail(adminEmail);
  const adminInitials = initialsFromDisplayName(adminName);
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
  const effectiveInitials = initialsFromDisplayName(effectiveName);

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
  const [invitations, setInvitations] = useState<any[]>([]);

  const getOverview = useServerFn(getSuperAdminOverviewFn);
  const getStaffList = useServerFn(getSuperAdminStaffListFn);
  const getAuditLogs = useServerFn(getSecurityAuditLogsFn);
  const getAccessGrants = useServerFn(getEmisAccessGrantsFn);
  const toggleStatus = useServerFn(toggleStaffAccountStatusFn);
  const sendInvitation = useServerFn(sendStaffInvitationFn);
  const requestReset = useServerFn(requestPasswordResetFn);

  const loadAll = useCallback(async () => {
    setState((s) => ({ ...s, refreshing: true, error: null }));
    try {
      const [overviewR, staffR, auditR, grantsR] = await Promise.allSettled([
        getOverview(),
        getStaffList(),
        getAuditLogs({ data: { limit: 100 } }),
        getAccessGrants({ data: {} }),
      ]);

      const overviewRes = overviewR.status === "fulfilled" ? overviewR.value : null;
      const staffRes = staffR.status === "fulfilled" ? staffR.value : null;
      const auditRes = auditR.status === "fulfilled" ? auditR.value : null;
      const grantsRes = grantsR.status === "fulfilled" ? grantsR.value : null;

      const staffList = (staffRes as any)?.staff ?? [];
      // Derive invitations from staff list invitation status for the Invitations tab
      const invList = staffList
        .filter((s: any) => s.invitationStatus && s.invitationStatus !== "none")
        .map((s: any) => ({
          id: s.staffId,
          email: s.email ?? "—",
          staffId: s.staffId,
          staffName: s.fullName,
          role: s.dashboardKey,
          departmentId: s.departmentCode,
          deliveryStatus: s.invitationStatus === "pending" ? "pending" : "delivered",
          activationStatus: s.invitationStatus,
          deliveryError: null,
          expiresAt: s.invitationExpiresAt ?? new Date().toISOString(),
          createdAt: s.boundAt ?? new Date().toISOString(),
        }));

      const failed = [overviewR, staffR, auditR, grantsR].filter(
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
      setInvitations(invList);
    } catch (err: any) {
      setState((s) => ({
        ...s,
        loading: false,
        refreshing: false,
        error: "Unable to load dashboard data. Please refresh or try again.",
      }));
    }
  }, [getOverview, getStaffList, getAuditLogs, getAccessGrants]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSendInvitation = useCallback(
    async (staffId: string, email: string) => {
      try {
        const res: any = await sendInvitation({ data: { staffId, email, actorId: adminEmail } });
        if (res?.ok) {
          if (res.deliveryStatus === "delivered") {
            toast.success(`Invitation successfully delivered to ${email}.`);
          } else {
            toast.warning(
              `Invitation record created, but email delivery could not be completed: ${res.deliveryError || res.deliveryStatus}.`,
            );
          }
          await loadAll();
          return {
            success: true,
            deliveryStatus: res.deliveryStatus,
            warning:
              res.deliveryStatus !== "delivered"
                ? res.deliveryError || `Delivery status: ${res.deliveryStatus}`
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
      // Revoke is a status update on the invitation record (admin-only via RLS).
      // For roster-derived invitations, we mark the staff binding inactive.
      try {
        const res: any = await toggleStatus({
          data: { staffId: invitationId, setActive: false, actorId: adminEmail },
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
    [toggleStatus, loadAll],
  );

  const handleResend = useCallback(
    async (invitationId: string) => {
      // The Invitations tab passes the invitation record id. In the derived
      // invitations list that id equals the staffId, but resolve defensively
      // from both the invitation record and the staff roster so a resend never
      // silently fails when the staff email was only just attached.
      const inv = invitations.find((i) => i.id === invitationId);
      const staffId = inv?.staffId ?? invitationId;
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
      {/* Stitch Super Admin Identity Strip */}
      <div className="w-full emis-welcome">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-white font-bold text-lg tracking-tight shadow-xs">
                {effectiveInitials}
              </div>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-bold text-lg text-foreground truncate">{effectiveName}</h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold text-xs">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Super Admin
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">{effectiveEmail}</p>
            </div>
          </div>
          <button
            onClick={loadAll}
            disabled={state.refreshing}
            aria-label="Refresh Data"
            title="Refresh Data"
            className="w-9 h-9 rounded-lg flex items-center justify-center bg-muted text-primary hover:bg-muted/80 active:scale-95 transition-all disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${state.refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {state.error && (
        <div className="rounded-lg border border-destructive/20 bg-destructive/10 text-destructive text-sm px-4 py-3">
          {state.error}
        </div>
      )}

      {/* Active application breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
        <button
          onClick={() => setTab("overview")}
          className="font-medium text-primary hover:underline"
        >
          Overview
        </button>
        {tab !== "overview" && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-semibold text-foreground">
              {SUPERADMIN_TABS.find((t) => t.id === tab)?.label ?? tab}
            </span>
          </>
        )}
      </div>

      {/* Tab content */}
      <div className="min-h-[400px]">
        {tab === "overview" && (
          <OverviewTab stats={state.stats} onSelectTab={(t: any) => setTab(t)} />
        )}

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
