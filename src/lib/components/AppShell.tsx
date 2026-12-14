import { NotificationCenter, useNotificationCenter } from "./NotificationCenter";
import { ConnectedInbox, TeamActions } from "./inbox/ConnectedInbox";
import type { Section } from "./exec-lead/execShared";
import { lazy, Suspense, useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { IMSProvider, useIMS, BRAND_LOGO_URL } from "../ims-context";
import { IMSNavbar } from "./Navigation";
import { DashboardWelcomeBanner } from "./DashboardWelcomeBanner";
import { hrViewFromTab, hrTabFromView } from "./hr-apps";
import { vlcViewFromTab, vlcTabFromView } from "./vlc-apps";
import { financeViewFromTab, financeTabFromView } from "./finance-apps";
import type { UserRole } from "../ims-types";
import { mealViewFromTab, mealTabFromView } from "./meal-lead-apps";
import { eaViewFromTab, eaTabFromView } from "./exec-assistant-apps";
import { rftViewFromTab, rftTabFromView } from "./field-trainer-apps";
import { ictViewFromTab } from "./ict-marketing-apps";
import { enrollmentViewFromTab } from "./enrollment-apps";
import { SuperAdminSetupPage } from "./SuperAdminSetupPage";
import { AuthSync, defaultTabForRole } from "./AuthSync";
import type { LegalEntityId } from "../types/master-workflow";
import type { StaffTab } from "./staff/StaffDashboard";
import { canAccessTab, isExecutiveRole, isSuperAdminRole } from "./launcher-modules";
import { BackButton } from "./BackButton";

// Load department code only when its workspace is opened.
const EmployeeSelfService = lazy(() =>
  import("./EmployeeSelfService").then((m) => ({ default: m.EmployeeSelfService })),
);
const HRLeadDashboard = lazy(() =>
  import("./hr-lead/HRLeadDashboard").then((m) => ({ default: m.HRLeadDashboard })),
);
const VlcLeadDashboard = lazy(() =>
  import("./VlcLeadDashboard").then((m) => ({ default: m.VlcLeadDashboard })),
);
const FinanceLeadDashboard = lazy(() =>
  import("./FinanceLeadDashboard").then((m) => ({ default: m.FinanceLeadDashboard })),
);
const MEALModule = lazy(() => import("./MEALModule").then((m) => ({ default: m.MEALModule })));
const MEALLeadDashboard = lazy(() =>
  import("./MEALLeadDashboard").then((m) => ({ default: m.MEALLeadDashboard })),
);
const EaWorkspace = lazy(() =>
  import("./exec-assistant/EaWorkspace").then((m) => ({ default: m.EaWorkspace })),
);
const RegionalFieldTrainerDashboard = lazy(() =>
  import("./field-trainer/RegionalFieldTrainerDashboard").then((m) => ({
    default: m.RegionalFieldTrainerDashboard,
  })),
);
const IctMarketingLeadDashboard = lazy(() =>
  import("./IctMarketingLeadDashboard").then((m) => ({ default: m.IctMarketingLeadDashboard })),
);
const EnrollmentRecruitmentDashboard = lazy(() =>
  import("./EnrollmentRecruitmentDashboard").then((m) => ({
    default: m.EnrollmentRecruitmentDashboard,
  })),
);
const OperationsModule = lazy(() =>
  import("./OperationsModule").then((m) => ({ default: m.OperationsModule })),
);
const GovernanceAndReports = lazy(() =>
  import("./GovernanceAndReports").then((m) => ({ default: m.GovernanceAndReports })),
);
const SuperAdminDashboard = lazy(() =>
  import("./superadmin/SuperAdminDashboard").then((m) => ({ default: m.SuperAdminDashboard })),
);
const MyTasksView = lazy(() =>
  import("./workflow/MyTasksView").then((m) => ({ default: m.MyTasksView })),
);
const EMISWorkflowsDashboard = lazy(() =>
  import("./EMISWorkflowsDashboard").then((m) => ({ default: m.EMISWorkflowsDashboard })),
);
const ComplianceAuditView = lazy(() =>
  import("./workflow/compliance/ComplianceAuditView").then((m) => ({
    default: m.ComplianceAuditView,
  })),
);
const ReportingHub = lazy(() =>
  import("./ReportingHub").then((m) => ({ default: m.ReportingHub })),
);
const ExecutiveDepartmentDashboard = lazy(() =>
  import("./ExecutiveDepartmentDashboard").then((m) => ({
    default: m.ExecutiveDepartmentDashboard,
  })),
);
const StaffDashboard = lazy(() =>
  import("./staff/StaffDashboard").then((m) => ({ default: m.StaffDashboard })),
);
const DepartmentalPerformance = lazy(() =>
  import("./DepartmentalPerformance").then((m) => ({ default: m.DepartmentalPerformance })),
);
const CrossDepartmentCoordination = lazy(() =>
  import("./CrossDepartmentCoordination").then((m) => ({ default: m.CrossDepartmentCoordination })),
);
const UnifiedWorkflowPanel = lazy(() =>
  import("./unified-workflow/UnifiedWorkflowPanel").then((m) => ({
    default: m.UnifiedWorkflowPanel,
  })),
);

const STAFF_TABS: readonly StaffTab[] = [
  "overview",
  "attendance",
  "scope-of-work",
  "my-tasks",
  "reports",
  "leave",
  "messages",
];

type NavEntry = { app: string; section: StaffTab | null };
const MAX_NAV_DEPTH = 30;

function readUrlRoute(): { app: string | null; section: StaffTab | null } {
  if (typeof window === "undefined") return { app: null, section: null };
  const params = new URLSearchParams(window.location.search);
  const app = params.get("app");
  const rawSection = params.get("section");
  const section =
    rawSection && (STAFF_TABS as readonly string[]).includes(rawSection)
      ? (rawSection as StaffTab)
      : null;
  return { app, section };
}

/** Map an exec-* tab id to the dashboard's internal section id. */
function execSectionFromTab(tab: string): Section {
  const map: Record<string, Section> = {
    "exec-overview": "overview",
    "exec-approvals": "approvals",
    "exec-leads": "leads",
    "exec-lead-reports": "lead-reports",
    "exec-pending-reviews": "pending-reviews",
    "exec-reviewed-reports": "reviewed-reports",
    "exec-tasks": "tasks",
    "exec-overdue-tasks": "overdue-tasks",
    "exec-decisions": "decisions",
    "exec-performance": "performance",
    "exec-finance-requisitions": "finance-requisitions",
    "exec-report-detail": "report-detail",
  };
  return map[tab] ?? "overview";
}

export function IMSAppShell() {
  return (
    <IMSProvider>
      <ShellWithAuth />
    </IMSProvider>
  );
}

function ShellWithAuth() {
  const { currentUser } = useIMS();
  const initialRoute = useRef(readUrlRoute());
  const [activeTab, setActiveTabState] = useState<string>(
    initialRoute.current.app && initialRoute.current.app !== "dashboard"
      ? initialRoute.current.app
      : "",
  );
  const [staffSection, setStaffSectionState] = useState<StaffTab>(
    initialRoute.current.section || "overview",
  );
  const [role, setRole] = useState<UserRole>("employee");
  const [roleResolved, setRoleResolved] = useState(false);
  const [selectedEntity] = useState<LegalEntityId | "ALL">("ALL");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [execReportId, setExecReportId] = useState<string | null>(null);
  const [lastExecTabBeforeDetail, setLastExecTabBeforeDetail] = useState<string | null>(null);
  const [navStack, setNavStack] = useState<NavEntry[]>([]);
  const homeTabRef = useRef<string>("");

  const pushUrl = useCallback((app: string, section?: StaffTab, replace = false) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("app", app);
    if (app === "staff-dashboard" && section && section !== "overview") {
      url.searchParams.set("section", section);
    } else {
      url.searchParams.delete("section");
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;
    if (replace) {
      window.history.replaceState({ app, section }, "", nextUrl);
    } else {
      window.history.pushState({ app, section }, "", nextUrl);
    }
  }, []);

  const setActiveTab = useCallback(
    (nextTab: string) => {
      if (nextTab === "exec-report-detail") {
        if (activeTab.startsWith("exec-") && activeTab !== "exec-report-detail") {
          setLastExecTabBeforeDetail(activeTab);
        }
      }
      if (activeTab && nextTab !== activeTab) {
        setNavStack((prev) =>
          [
            ...prev,
            { app: activeTab, section: activeTab === "staff-dashboard" ? staffSection : null },
          ].slice(-MAX_NAV_DEPTH),
        );
      }
      setActiveTabState(nextTab);
      pushUrl(nextTab, nextTab === "staff-dashboard" ? staffSection : undefined);
    },
    [pushUrl, staffSection, activeTab],
  );

  const setStaffSection = useCallback(
    (nextSection: StaffTab) => {
      if (activeTab !== "staff-dashboard" || nextSection !== staffSection) {
        setNavStack((prev) =>
          [
            ...prev,
            { app: activeTab, section: activeTab === "staff-dashboard" ? staffSection : null },
          ].slice(-MAX_NAV_DEPTH),
        );
      }
      setActiveTabState("staff-dashboard");
      setStaffSectionState(nextSection);
      pushUrl("staff-dashboard", nextSection);
    },
    [activeTab, pushUrl, staffSection],
  );

  const center = useNotificationCenter(role, setActiveTab, setStaffSection);

  // Return to the previous in-app view, or the role's home dashboard when none is stacked.
  const goBack = useCallback(() => {
    const prev = navStack[navStack.length - 1];
    const target: NavEntry = prev ?? {
      app: homeTabRef.current || defaultTabForRole(currentUser.role || role),
      section: null,
    };
    setNavStack(navStack.slice(0, -1));
    setActiveTabState(target.app);
    if (target.app === "staff-dashboard") setStaffSectionState(target.section ?? "overview");
    pushUrl(
      target.app,
      target.app === "staff-dashboard" ? (target.section ?? undefined) : undefined,
    );
  }, [navStack, pushUrl, currentUser.role, role]);

  // Sync Browser Back / Forward navigation with active view and staff section.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      const { app, section } = readUrlRoute();
      // Keep the in-app back stack aligned when the browser's own Back button is used.
      setNavStack((prev) => {
        const top = prev[prev.length - 1];
        if (!top || !app) return prev;
        const sameSection = (top.section ?? "overview") === (section ?? "overview");
        const matches = top.app === app && (app !== "staff-dashboard" || sameSection);
        return matches ? prev.slice(0, -1) : prev;
      });
      if (app) setActiveTabState(app);
      if (section) setStaffSectionState(section);
      else if (app === "staff-dashboard") setStaffSectionState("overview");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const resolveTab = useCallback(
    (defaultTab: string, resolvedRole: UserRole) => {
      homeTabRef.current = defaultTab;
      setRole(resolvedRole);
      setRoleResolved(true);
      const requestedApp = initialRoute.current.app;
      // If no valid app was requested, or if it was the generic dashboard/staff-dashboard fallback,
      // route directly to the user's authorized default dashboard
      if (
        !requestedApp ||
        requestedApp === "dashboard" ||
        (requestedApp === "staff-dashboard" && !initialRoute.current.section)
      ) {
        setActiveTabState(defaultTab);
        pushUrl(defaultTab, defaultTab === "staff-dashboard" ? staffSection : undefined, true);
      } else if (
        !canAccessTab(
          requestedApp,
          resolvedRole,
          currentUser.mealDesignation,
          currentUser.financeDesignation,
        )
      ) {
        setActiveTabState(defaultTab);
        pushUrl(defaultTab, defaultTab === "staff-dashboard" ? staffSection : undefined, true);
      } else {
        setActiveTabState(requestedApp);
      }
    },
    [pushUrl, staffSection, currentUser.mealDesignation, currentUser.financeDesignation],
  );

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active && data.user?.email) {
        setAuthEmail(data.user.email);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Enforce role-based tab access once authentication resolution completes.
  useEffect(() => {
    if (!roleResolved) return;
    if (activeTab === "superadmin-setup") return;
    if (
      !canAccessTab(activeTab, role, currentUser.mealDesignation, currentUser.financeDesignation)
    ) {
      const fallback = defaultTabForRole(currentUser.role || role);
      setActiveTabState(fallback);
      pushUrl(fallback, fallback === "staff-dashboard" ? staffSection : undefined, true);
    }
  }, [
    roleResolved,
    activeTab,
    role,
    currentUser.role,
    currentUser.mealDesignation,
    currentUser.financeDesignation,
    pushUrl,
    staffSection,
  ]);

  if (!roleResolved) {
    return (
      <>
        <AuthSync onResolved={resolveTab} />
        <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6">
          <div className="flex flex-col items-center max-w-sm text-center space-y-4">
            <div className="relative flex items-center justify-center w-20 h-20">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                <img
                  src={BRAND_LOGO_URL}
                  alt="Edunite2Serve"
                  className="w-10 h-10 object-contain"
                />
              </div>
              <div className="w-20 h-20 rounded-2xl border-2 border-primary border-t-transparent animate-spin absolute" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-foreground">Connecting to your workspace…</h3>
              <p className="text-xs text-muted-foreground">
                Loading authorized department dashboard and permissions.
              </p>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (activeTab === "superadmin-setup") {
    return (
      <>
        <AuthSync onResolved={resolveTab} />
        <SuperAdminSetupPage
          userEmail={authEmail || currentUser.email}
          onActivated={() => {
            setRole("system_admin");
            setRoleResolved(true);
            setActiveTab("super-admin");
          }}
          onAlreadyDone={() => setActiveTab(defaultTabForRole(currentUser.role))}
        />
      </>
    );
  }

  const isExecLead = isExecutiveRole(role);
  const isSuperAdmin = isSuperAdminRole(role);
  const allowed =
    !roleResolved ||
    canAccessTab(activeTab, role, currentUser.mealDesignation, currentUser.financeDesignation);
  const effectiveTab = allowed ? activeTab : defaultTabForRole(currentUser.role || role);
  const homeTab = homeTabRef.current || defaultTabForRole(currentUser.role || role);
  const showBack =
    effectiveTab !== "unassigned" &&
    effectiveTab !== "superadmin-setup" &&
    (navStack.length > 0 || effectiveTab !== homeTab);

  const inInbox = /^inbox-(reports|chat)(:.+)?$/.test(effectiveTab);
  const inboxId = effectiveTab.split(":").slice(1).join(":");
  const isHome =
    effectiveTab === homeTab ||
    effectiveTab.endsWith("-overview") ||
    effectiveTab === "super-admin";
  const showTeamActions =
    isHome &&
    !inInbox &&
    (effectiveTab !== "staff-dashboard" || staffSection === "overview") &&
    canAccessTab("inbox-reports", role);
  const isSuperAdminTab =
    isSuperAdmin && (effectiveTab === "super-admin" || effectiveTab.startsWith("admin-"));
  const isExecTab =
    (isExecLead || isSuperAdmin) &&
    (effectiveTab.startsWith("exec-") || effectiveTab === "executive-dashboard");
  const isHrTab =
    effectiveTab === "hr-module" ||
    effectiveTab === "hr-workspace" ||
    effectiveTab.startsWith("hr-");
  const isStaffTab =
    effectiveTab === "staff-dashboard" ||
    effectiveTab === "staff-attendance" ||
    effectiveTab === "staff-sow";
  const isVlcTab = effectiveTab === "vlc-lead" || effectiveTab.startsWith("vlc-");
  const isFinanceTab = effectiveTab === "finance-lead" || effectiveTab.startsWith("finance-");
  const isMealLeadTab =
    effectiveTab === "meal-lead" ||
    (effectiveTab.startsWith("meal-") && effectiveTab !== "meal-module");
  const isEaTab = effectiveTab === "pa-dashboard" || effectiveTab.startsWith("pa-");
  const isRftTab = effectiveTab === "rft-overview" || effectiveTab.startsWith("rft-");
  const isIctTab = effectiveTab.startsWith("ict-");
  const isEnrTab = effectiveTab.startsWith("enr-");
  const dashboardDepartment: string | null = isSuperAdminTab
    ? "Super Admin Department"
    : isExecTab
      ? "Executive Director's Office"
      : isVlcTab
        ? "VLC Department"
        : isFinanceTab
          ? "Finance Department"
          : isStaffTab
            ? "Staff Dashboard"
            : isEaTab
              ? "Personal Assistant Office"
              : isRftTab
                ? "Regional Field Trainer Department"
                : isHrTab
                  ? "Human Resources Department"
                  : isIctTab
                    ? "ICT & Marketing Department"
                    : isEnrTab
                      ? "Enrollment & Recruitment Department"
                      : isMealLeadTab
                        ? "MEAL Department"
                        : null;

  return (
    <>
      <AuthSync onResolved={resolveTab} />
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <a
          href="#workspace"
          className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3"
        >
          Skip to workspace
        </a>
        <IMSNavbar
          center={center}
          homeTab={homeTab}
          activeTab={effectiveTab}
          setActiveTab={setActiveTab}
          role={role}
          activeStaffSection={staffSection}
          onNavigateStaffSection={setStaffSection}
        />

        <main id="workspace" tabIndex={-1} className="emis-workspace flex-1 w-full min-w-0">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
            {showBack && (
              <BackButton
                label={navStack.length > 0 ? "Back" : "Back to dashboard"}
                onClick={goBack}
              />
            )}
            {isHome &&
              !isStaffTab &&
              !isSuperAdminTab &&
              (dashboardDepartment || showTeamActions) && (
                <DashboardWelcomeBanner
                  department={dashboardDepartment || currentUser.jobTitle || "My workspace"}
                />
              )}
            {showTeamActions && (
              <TeamActions
                canCreate={!isExecLead}
                open={({ mode, id }) => setActiveTab("inbox-" + mode + (id ? ":" + id : ""))}
              />
            )}
            {inInbox && (
              <ConnectedInbox
                canCreate={!isExecLead}
                key={effectiveTab}
                focus={{
                  mode: effectiveTab.startsWith("inbox-chat") ? "chat" : "reports",
                  ...(inboxId && !(isExecLead && inboxId === "new") ? { id: inboxId } : {}),
                }}
              />
            )}
            <Suspense
              fallback={
                <div
                  role="status"
                  className="rounded-xl border bg-card p-6 text-sm text-muted-foreground"
                >
                  Opening workspace…
                </div>
              }
            >
              {isSuperAdminTab && (
                <SuperAdminDashboard
                  activeModuleTab={
                    effectiveTab === "admin-users"
                      ? "users"
                      : effectiveTab === "admin-org"
                        ? "rbac"
                        : effectiveTab === "admin-invitations"
                          ? "invitations"
                          : effectiveTab === "admin-workflows"
                            ? "workflows"
                            : effectiveTab === "admin-security"
                              ? "audit"
                              : effectiveTab === "admin-maintenance"
                                ? "maintenance"
                                : effectiveTab === "admin-settings"
                                  ? "settings"
                                  : effectiveTab === "admin-departments"
                                    ? "departments"
                                    : undefined
                  }
                  onNavigateModule={(tabId) => {
                    const map: Record<string, string> = {
                      overview: "super-admin",
                      users: "admin-users",
                      departments: "admin-departments",
                      rbac: "admin-org",
                      invitations: "admin-invitations",
                      audit: "admin-security",
                      settings: "admin-settings",
                      workflows: "admin-workflows",
                      maintenance: "admin-maintenance",
                    };
                    setActiveTab(map[tabId] ?? "super-admin");
                  }}
                />
              )}

              {isExecTab && (
                <ExecutiveDepartmentDashboard
                  activeSection={execSectionFromTab(effectiveTab)}
                  onSectionChange={(sec) => {
                    const map: Record<string, string> = {
                      overview: "exec-overview",
                      approvals: "exec-approvals",
                      leads: "exec-leads",
                      "lead-reports": "exec-lead-reports",
                      "pending-reviews": "exec-pending-reviews",
                      "reviewed-reports": "exec-reviewed-reports",
                      tasks: "exec-tasks",
                      "overdue-tasks": "exec-overdue-tasks",
                      decisions: "exec-decisions",
                      performance: "exec-performance",
                      "finance-requisitions": "exec-finance-requisitions",
                      "report-detail": "exec-report-detail",
                    };
                    setActiveTab(map[sec] ?? "exec-overview");
                  }}
                  onOpenReport={(reportId: string) => {
                    setExecReportId(reportId);
                    setActiveTab("exec-report-detail");
                  }}
                  reportId={execReportId}
                  onBackFromReport={() => setActiveTab(lastExecTabBeforeDetail ?? "exec-overview")}
                />
              )}

              {(effectiveTab === "operations" || effectiveTab === "dashboard") && (
                <OperationsModule defaultSection="operations" selectedEntity={selectedEntity} />
              )}
              {effectiveTab === "emis-workflows" && (
                <EMISWorkflowsDashboard onNavigate={(t: string) => setActiveTab(t)} />
              )}
              {effectiveTab === "my-tasks" && (
                <MyTasksView
                  selectedEntity={selectedEntity}
                  onNavigate={(t: string) => setActiveTab(t)}
                />
              )}
              {effectiveTab === "self-service" && !isExecLead && <EmployeeSelfService />}
              {isVlcTab && (
                <VlcLeadDashboard
                  onNewReport={() => setActiveTab("inbox-reports:new")}
                  activeSection={vlcViewFromTab(effectiveTab)}
                  onSectionChange={(v) =>
                    setActiveTab(v === "reports" ? "inbox-reports" : vlcTabFromView(v))
                  }
                />
              )}
              {isFinanceTab && (
                <FinanceLeadDashboard
                  activeSection={financeViewFromTab(effectiveTab)}
                  onSectionChange={(v) => setActiveTab(financeTabFromView(v))}
                />
              )}
              {isStaffTab && (
                <StaffDashboard activeSection={staffSection} onSectionChange={setStaffSection} />
              )}
              {isEaTab && (
                <EaWorkspace
                  activeSection={eaViewFromTab(effectiveTab)}
                  onSectionChange={(v) => setActiveTab(eaTabFromView(v))}
                />
              )}
              {isRftTab && (
                <RegionalFieldTrainerDashboard
                  activeSection={rftViewFromTab(effectiveTab)}
                  onSectionChange={(v) => setActiveTab(rftTabFromView(v))}
                />
              )}
              {effectiveTab === "policies" && <GovernanceAndReports view="policies" />}
              {isHrTab && (
                <HRLeadDashboard
                  activeSection={hrViewFromTab(effectiveTab)}
                  onSectionChange={(v) => setActiveTab(hrTabFromView(v))}
                />
              )}
              {effectiveTab === "meal-module" && <MEALModule />}
              {isIctTab && (
                <IctMarketingLeadDashboard activeSection={ictViewFromTab(effectiveTab)} />
              )}
              {isEnrTab && (
                <EnrollmentRecruitmentDashboard
                  activeSection={enrollmentViewFromTab(effectiveTab)}
                />
              )}
              {isMealLeadTab && (
                <MEALLeadDashboard
                  activeSection={mealViewFromTab(effectiveTab)}
                  onSectionChange={(v) => setActiveTab(mealTabFromView(v))}
                />
              )}
              {effectiveTab === "procurement" && (
                <OperationsModule defaultSection="procurement" selectedEntity={selectedEntity} />
              )}
              {effectiveTab === "grants-assets" && (
                <OperationsModule defaultSection="grants-assets" />
              )}
              {effectiveTab === "departments" && <GovernanceAndReports view="departments" />}
              {effectiveTab === "forms" && <GovernanceAndReports view="forms" />}
              {effectiveTab === "audit-logs" && (
                <div className="space-y-6">
                  <ComplianceAuditView selectedEntity={selectedEntity} />
                  <GovernanceAndReports view="audit" />
                </div>
              )}
              {effectiveTab === "notifications" && <NotificationCenter center={center} />}
              {effectiveTab === "reporting" && <ReportingHub />}
              {effectiveTab === "dept-performance" && <DepartmentalPerformance scope="org" />}
              {effectiveTab === "cross-dept" && (
                <div className="space-y-6">
                  <CrossDepartmentCoordination />
                  <UnifiedWorkflowPanel />
                </div>
              )}

              {effectiveTab === "unassigned" && (
                <div className="bg-card border border-border rounded-xl p-8 text-center space-y-3 max-w-lg mx-auto mt-8">
                  <h3 className="text-lg font-bold text-foreground">
                    Account Pending Role Assignment
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Your account has not yet been assigned to an EMIS department or workspace role.
                    Contact your administrator to complete onboarding.
                  </p>
                </div>
              )}

              {!inInbox &&
                effectiveTab !== "unassigned" &&
                effectiveTab !== "superadmin-setup" &&
                !isSuperAdminTab &&
                !isExecTab &&
                !isEaTab &&
                !isRftTab &&
                !isIctTab &&
                !isEnrTab &&
                !isHrTab &&
                !isStaffTab &&
                effectiveTab !== "operations" &&
                effectiveTab !== "dashboard" &&
                effectiveTab !== "emis-workflows" &&
                effectiveTab !== "my-tasks" &&
                effectiveTab !== "self-service" &&
                !isVlcTab &&
                !isFinanceTab &&
                !isMealLeadTab &&
                effectiveTab !== "policies" &&
                effectiveTab !== "meal-module" &&
                effectiveTab !== "procurement" &&
                effectiveTab !== "grants-assets" &&
                effectiveTab !== "departments" &&
                effectiveTab !== "forms" &&
                effectiveTab !== "audit-logs" &&
                effectiveTab !== "notifications" &&
                effectiveTab !== "reporting" &&
                effectiveTab !== "dept-performance" &&
                effectiveTab !== "cross-dept" && (
                  <div className="bg-card border border-border rounded-xl p-8 text-center space-y-4">
                    <h3 className="text-lg font-bold text-foreground">Workspace Not Found</h3>
                    <p className="text-sm text-muted-foreground">
                      The requested view is not available for your role.
                    </p>
                    <button
                      onClick={() => setActiveTab(defaultTabForRole(role))}
                      className="px-4 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                      Go to Your Dashboard
                    </button>
                  </div>
                )}
            </Suspense>
          </div>
        </main>

        <footer className="border-t border-border bg-card py-3 sm:py-4">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1.5 text-[11px] text-muted-foreground text-center">
            <span>© {new Date().getFullYear()} Edunite2Serve — Enterprise for Wholeness</span>
            <span>Integrated Management System</span>
          </div>
        </footer>
      </div>
    </>
  );
}
