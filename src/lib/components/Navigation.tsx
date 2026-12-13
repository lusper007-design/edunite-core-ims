import { WorkspaceLauncher, type WorkspaceApp } from "./WorkspaceLauncher";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { useIMS, BRAND_LOGO_URL } from "../ims-context";
import { SystemNotification, UserRole } from "../ims-types";
import { displayNameFromEmail, initialsFromDisplayName } from "../display-name";
import {
  MessagesSquare,
  Inbox,
  Bell,
  Home,
  LogOut,
  CheckCheck,
  Sun,
  Moon,
  UserRound,
  FileText,
} from "lucide-react";
import {
  canAccessTab,
  resolveLauncherModules,
  isRegularStaffRole,
  isExecutiveRole,
  isHRRole,
} from "./launcher-modules";
import { STAFF_APPS } from "./staff-apps";
import type { StaffTab } from "./staff/StaffDashboard";
import { useRealtimeNotifications, type LiveNotification } from "../use-realtime-notifications";
import { notificationNavTarget } from "../notification-routing";
import { defaultTabForRole } from "./AuthSync";

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | undefined;
}

/* ------------------------------------------------------------------ */
/* LauncherModule is the shared shape for application tiles. The        */
/* catalogues and role-based resolution live in ./launcher-modules.      */
/* ------------------------------------------------------------------ */
export interface LauncherModule {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Tailwind classes for the icon tile background + foreground. */
  tile: string;
  /** Optional sub-items (e.g. Organisation & Access Management). */
  children?: { id: string; label: string }[];
}

/* ------------------------------------------------------------------ */
/* Main navigation component — compact single-line top bar.            */
/* ------------------------------------------------------------------ */
export function IMSNavbar({
  activeTab,
  homeTab,
  setActiveTab,
  role,
  activeStaffSection,
  onNavigateStaffSection,
}: {
  activeTab: string;
  homeTab?: string;
  setActiveTab: (t: string) => void;
  role: UserRole;
  activeStaffSection?: StaffTab;
  onNavigateStaffSection?: (section: StaffTab) => void;
}) {
  const { currentUser, state, markNotificationRead } = useIMS();
  const liveNotifs = useRealtimeNotifications();
  const navigate = useNavigate();
  const [logoFailed, setLogoFailed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(false);

  const notifRef = useRef<HTMLDivElement>(null);

  // Synchronize initial theme preference
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = localStorage.getItem("emis-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const activeDark = stored === "dark" || (!stored && prefersDark);
    setIsDark(activeDark);
    if (activeDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("emis-theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("emis-theme", "light");
    }
  };

  // Resolve the authoritative authenticated email from the session so the
  // header identity always reflects the signed-in account (not a stale persona).
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const email = data.user?.email ?? null;
      if (email) setAuthEmail(email);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email ?? null;
      if (email) setAuthEmail(email);
      else setAuthEmail(null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const effectiveEmail = authEmail ?? currentUser.email;
  const displayName = displayNameFromEmail(effectiveEmail);
  const initials = initialsFromDisplayName(displayName);

  const isRegularStaff = isRegularStaffRole(
    role,
    currentUser.mealDesignation,
    currentUser.financeDesignation,
  );
  const isStaffDashboard =
    isRegularStaff ||
    activeTab === "staff-dashboard" ||
    activeTab === "staff-attendance" ||
    activeTab === "staff-sow";
  const isExec = isExecutiveRole(role);
  const showUtilityButtons =
    !isExec && (role as string) !== "unassigned" && (role as string) !== "suspended";

  const modules: LauncherModule[] = resolveLauncherModules(
    activeTab,
    role,
    currentUser.mealDesignation,
    currentUser.financeDesignation,
  );

  const myNotifications = state.notifications.filter((n: SystemNotification) =>
    n.recipientEmployeeId
      ? n.recipientEmployeeId === currentUser.employeeId
      : n.recipientRole === currentUser.role,
  );
  const unreadNotifs = myNotifications.filter((n) => !n.read).length + liveNotifs.unreadCount;

  // Close popovers on outside click.
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Close on Escape.
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setNotifOpen(false);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  const allowed = (id: string) =>
    canAccessTab(id, role, currentUser.mealDesignation, currentUser.financeDesignation);
  const overviewAliases: Record<string, string> = {
    "hr-workspace": "hr-overview",
    "hr-module": "hr-overview",
    "vlc-lead": "vlc-overview",
    "finance-lead": "finance-overview",
    "finance-module": "finance-overview",
    "meal-lead": "meal-overview",
    "executive-dashboard": "exec-overview",
    "pa-dashboard": "pa-overview",
  };
  const selectedApp = overviewAliases[activeTab] ?? activeTab;
  const apps: WorkspaceApp[] = [];
  const add = (item: LauncherModule, group?: string) => {
    if (!allowed(item.id) || apps.some((app) => app.id === item.id)) return;
    apps.push({
      ...item,
      group,
      active: selectedApp === item.id,
      open: () => setActiveTab(item.id),
    });
  };
  if (isStaffDashboard && allowed("staff-dashboard") && onNavigateStaffSection) {
    for (const app of STAFF_APPS)
      apps.push({
        ...app,
        id: "staff:" + app.id,
        tile: app.iconBg,
        active: activeTab === "staff-dashboard" && activeStaffSection === app.tabKey,
        open: () => onNavigateStaffSection(app.tabKey),
      });
  } else {
    for (const item of modules) {
      if (item.children?.length) {
        for (const child of item.children)
          add({ ...child, icon: item.icon, tile: item.tile }, item.label);
      } else add(item);
    }
  }
  if (
    !isStaffDashboard &&
    allowed("staff-dashboard") &&
    onNavigateStaffSection &&
    !apps.some((app) => app.label === "My Tasks")
  ) {
    const personal = STAFF_APPS.find((app) => app.tabKey === "my-tasks");
    if (personal)
      apps.push({
        ...personal,
        id: "staff:" + personal.id,
        tile: personal.iconBg,
        active: false,
        open: () => onNavigateStaffSection("my-tasks"),
      });
  }
  const home = homeTab ?? defaultTabForRole(role);
  if (
    !isRegularStaff &&
    home !== activeTab &&
    home !== "unassigned" &&
    !apps.some((app) => app.id === (overviewAliases[home] ?? home))
  )
    add({
      id: home,
      label: "Role workspace",
      icon: Home,
      tile: "bg-primary text-primary-foreground",
    });
  if (showUtilityButtons && role !== "system_admin" && !home.startsWith("super-admin")) {
    add({
      id: "self-service",
      label: "My Profile",
      icon: UserRound,
      tile: "bg-teal-700 text-white",
    });
    if (!apps.some((app) => app.id === "vlc-policies"))
      add({ id: "policies", label: "Policies", icon: FileText, tile: "bg-amber-600 text-white" });
  }

  add({ id: "inbox-reports", label: "Report inbox", icon: Inbox, tile: "bg-blue-700 text-white" });
  if (!apps.some((a) => a.label === "Messages"))
    add({
      id: "inbox-chat",
      label: "Messages",
      icon: MessagesSquare,
      tile: "bg-teal-700 text-white",
    });
  // Deep-link a live (server-persisted) notification to the dashboard
  // application that holds its associated record, and mark it read. Reading
  // never deletes it — the row stays in history for auditing.
  const handleLiveNotifClick = (n: LiveNotification) => {
    liveNotifs.markRead(n.notification_id);
    const target = notificationNavTarget(n, { role, hr: isHRRole(role), executive: isExec });
    if (target.staffSection && onNavigateStaffSection) {
      onNavigateStaffSection(target.staffSection as StaffTab);
    } else {
      setActiveTab(target.tab);
    }
    setNotifOpen(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.info("Signed out.");
    navigate({ to: "/auth" });
  };

  return (
    <header className="sticky top-0 z-40 border-b bg-card shadow-xs">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <WorkspaceLauncher apps={apps} />
          {!logoFailed && (
            <img
              onError={() => setLogoFailed(true)}
              src={BRAND_LOGO_URL}
              alt="Edunite2Serve"
              className="h-9 min-w-0 max-w-24 object-contain dark:rounded dark:bg-white"
            />
          )}
          <span
            className={`${logoFailed ? "block" : "hidden sm:block"} text-lg font-extrabold tracking-tight`}
          >
            EMIS
          </span>
          <span className="hidden md:block truncate border-l pl-4 text-sm font-semibold text-muted-foreground">
            {apps.find((app) => app.active)?.label ?? "Workspace"}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Theme Toggle (Light / Dark) */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={toggleTheme}
                className="p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-all duration-150 flex items-center justify-center"
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              >
                {isDark ? (
                  <Sun className="w-5 h-5 text-amber-500 transition-transform hover:rotate-45" />
                ) : (
                  <Moon className="w-5 h-5 text-slate-700 dark:text-slate-300 transition-transform hover:-rotate-12" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>Toggle light or dark appearance</TooltipContent>
          </Tooltip>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => {
                    if (!notifOpen) void liveNotifs.refresh();
                    setNotifOpen((o) => !o);
                  }}
                  className="relative p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Notifications"
                  aria-expanded={notifOpen}
                >
                  <Bell className="w-5 h-5" />
                  {unreadNotifs > 0 && (
                    <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifs > 9 ? "9+" : unreadNotifs}
                    </span>
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent>View your latest notifications</TooltipContent>
            </Tooltip>

            {notifOpen && (
              <div
                role="dialog"
                aria-label="Notifications"
                className="fixed right-2 top-16 sm:absolute sm:top-full sm:right-0 mt-2 w-[22rem] max-h-[calc(100dvh-5rem)] overflow-y-auto max-w-[calc(100vw-1rem)] bg-popover border border-border rounded-xl shadow-lg animate-in fade-in-0 zoom-in-95 origin-top-right"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/40">
                  <span className="text-sm font-bold text-foreground">Notifications</span>
                  {unreadNotifs > 0 && (
                    <button
                      onClick={() => {
                        myNotifications
                          .filter((n) => !n.read)
                          .forEach((n) => markNotificationRead(n.id));
                        liveNotifs.markAllRead();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {myNotifications.length === 0 && liveNotifs.notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                      You're all caught up.
                    </div>
                  ) : (
                    myNotifications.slice(0, 12).map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          markNotificationRead(n.id);
                          setActiveTab("notifications");
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-muted/60 transition-colors flex gap-3 ${
                          !n.read ? "bg-primary/5" : ""
                        }`}
                      >
                        {!n.read && (
                          <span className="mt-1.5 w-2 h-2 rounded-full bg-primary shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground truncate">
                              {n.title}
                            </span>
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {new Date(n.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                            {n.description}
                          </p>
                          <span className="text-[10px] font-medium text-primary mt-1 inline-block">
                            {n.relatedRecordRef}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
                {liveNotifs.notifications.length > 0 && (
                  <div className="border-t border-border">
                    <div className="px-4 py-2 bg-muted/30 text-[10px] font-bold uppercase tracking-wide text-muted-foreground flex items-center justify-between">
                      <span>Inbox updates</span>
                    </div>
                    <div className="divide-y divide-border">
                      {liveNotifs.notifications.map((n) => (
                        <button
                          key={n.notification_id}
                          onClick={() => handleLiveNotifClick(n)}
                          className={`w-full text-left px-4 py-2.5 flex gap-3 hover:bg-muted/60 transition-colors ${
                            !n.read_at ? "bg-primary/5" : ""
                          }`}
                        >
                          {!n.read_at && (
                            <span className="mt-1.5 w-2 h-2 rounded-full bg-primary shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold capitalize text-foreground truncate">
                                {n.notification_type.replace(/_/g, " ")}
                              </span>
                              <span className="text-[10px] text-muted-foreground shrink-0">
                                {new Date(n.created_at).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-2 mt-0.5">
                              {n.message}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  onClick={() => {
                    setActiveTab("notifications");
                    setNotifOpen(false);
                  }}
                  className="w-full text-center text-xs font-semibold text-primary py-2.5 border-t border-border hover:bg-muted/60 transition-colors"
                >
                  View all notifications
                </button>
              </div>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label="Account menu"
                className="grid size-10 place-items-center rounded-full bg-primary/10 text-sm font-extrabold text-primary ring-1 ring-primary/20"
              >
                {initials}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 p-2">
              <DropdownMenuLabel className="break-words">{displayName}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {showUtilityButtons && allowed("self-service") && (
                <DropdownMenuItem onSelect={() => setActiveTab("self-service")}>
                  <UserRound />
                  My Profile
                </DropdownMenuItem>
              )}
              {allowed("policies") && (
                <DropdownMenuItem onSelect={() => setActiveTab("policies")}>
                  <FileText />
                  Policies
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={handleSignOut}>
                <LogOut />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
