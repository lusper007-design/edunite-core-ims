import {
  LayoutDashboard,
  ListTodo,
  UserRound,
  FileText,
  Users,
  ShoppingCart,
  Landmark,
  Building2,
  ShieldCheck,
  FolderKanban,
  Bell,
  Target,
  Network,
  Briefcase,
  TrendingUp,
  ArrowRight,
  Home,
} from "lucide-react";
import type { LauncherModule } from "./Navigation";
import { EA_APPS } from "./exec-assistant-apps";
import { EXEC_APPS } from "./exec-apps";
import { HR_APPS } from "./hr-apps";
import { VLC_APPS } from "./vlc-apps";
import { FINANCE_APPS, FINANCE_OVERVIEW_APP } from "./finance-apps";
import { MEAL_ALL_APPS } from "./meal-lead-apps";
import { RFT_APPS } from "./field-trainer-apps";
import { ICT_APPS } from "./ict-marketing-apps";
import { ENROLLMENT_APPS } from "./enrollment-apps";
import { isHRAdmin, isComplianceAdmin, isFinanceRole, isSupervisorRole } from "../data/roles";
import type { UserAccount, UserRole } from "../ims-types";

/* ------------------------------------------------------------------ */
/* Module catalogue for the cube launcher. Each entry carries the      */
/* distinct colour used for its tile icon.                             */
/* ------------------------------------------------------------------ */
export const ALL_MODULES: LauncherModule[] = [
  {
    id: "staff-dashboard",
    label: "Staff Workspace",
    icon: Home,
    tile: "bg-[#008A65] text-white",
  },
  { id: "dashboard", label: "Operations", icon: LayoutDashboard, tile: "bg-[#008A65] text-white" },
  {
    id: "emis-workflows",
    label: "EMIS Workflows",
    icon: Users,
    tile: "bg-[#059669] text-white",
  },
  { id: "my-tasks", label: "My Tasks", icon: ListTodo, tile: "bg-[#0284c7] text-white" },
  { id: "self-service", label: "My Profile", icon: UserRound, tile: "bg-[#10b981] text-white" },
  { id: "policies", label: "Policies", icon: FileText, tile: "bg-[#d97706] text-white" },
  ...EA_APPS,
  {
    id: "procurement",
    label: "Procurement",
    icon: ShoppingCart,
    tile: "bg-[#ea580c] text-white",
  },
  {
    id: "grants-assets",
    label: "Grants & Assets",
    icon: Landmark,
    tile: "bg-[#0284c7] text-white",
  },
  { id: "departments", label: "Departments", icon: Building2, tile: "bg-[#10b981] text-white" },
  { id: "forms", label: "Forms", icon: FolderKanban, tile: "bg-[#d97706] text-white" },
  {
    id: "meal-module",
    label: "MEAL",
    icon: Target,
    tile: "bg-[#7c3aed] text-white hover:bg-[#6d28d9]",
  },
  {
    id: "audit-logs",
    label: "Audit & Compliance",
    icon: ShieldCheck,
    tile: "bg-[#c026d3] text-white",
  },
  { id: "notifications", label: "Notifications", icon: Bell, tile: "bg-[#ea580c] text-white" },
  {
    id: "reporting",
    label: "Reporting",
    icon: Network,
    tile: "bg-[#7c3aed] text-white",
  },
  {
    id: "dept-performance",
    label: "Dept Performance",
    icon: TrendingUp,
    tile: "bg-[#0d9488] text-white",
  },
  {
    id: "cross-dept",
    label: "Cross-Dept",
    icon: ArrowRight,
    tile: "bg-[#0284c7] text-white",
  },
  {
    id: "vlc-lead",
    label: "VLC Lead",
    icon: Users,
    tile: "bg-[#0284c7] text-white",
  },
  {
    id: "finance-lead",
    label: "Finance Lead",
    icon: Landmark,
    tile: "bg-[#008A65] text-white",
  },
];

/**
 * The nine approved Super Admin applications.
 */
export const SUPER_ADMIN_APPS: LauncherModule[] = [
  { id: "super-admin", label: "Overview", icon: LayoutDashboard, tile: "bg-[#008A65] text-white" },
  { id: "admin-users", label: "User Management", icon: Users, tile: "bg-[#0d9488] text-white" },
  {
    id: "admin-departments",
    label: "Departments & Roles",
    icon: Building2,
    tile: "bg-[#0284c7] text-white",
  },
  {
    id: "admin-org",
    label: "Organisation & Access",
    icon: ShieldCheck,
    tile: "bg-[#065f46] text-white",
  },
  {
    id: "admin-invitations",
    label: "Invitations & Notifications",
    icon: FolderKanban,
    tile: "bg-[#d97706] text-white",
  },
  {
    id: "admin-security",
    label: "Security & Auditing",
    icon: ShieldCheck,
    tile: "bg-[#c026d3] text-white",
  },
  {
    id: "admin-settings",
    label: "System Settings",
    icon: LayoutDashboard,
    tile: "bg-[#008A65] text-white",
  },
  {
    id: "admin-workflows",
    label: "Workflow Management",
    icon: FolderKanban,
    tile: "bg-[#ea580c] text-white",
  },
  {
    id: "admin-maintenance",
    label: "System Maintenance",
    icon: Briefcase,
    tile: "bg-[#0d9488] text-white",
  },
];

export function isSuperAdminRole(role: UserRole): boolean {
  const r = role as string;
  return (
    r === "system_admin" || r === "platform_admin" || r === "super_admin" || r === "superadmin"
  );
}

export function isExecutiveRole(role: UserRole): boolean {
  const r = role as string;
  return (
    r === "executive_lead" ||
    r === "exec-overview" ||
    r === "executive_director" ||
    r === "board" ||
    r === "executive-dashboard"
  );
}

export function isHRRole(role: UserRole): boolean {
  const r = role as string;
  return isHRAdmin(role) || r === "hr_lead" || r === "hr-workspace" || r === "hr-module";
}

export function isFinanceUser(
  role: UserRole,
  financeDesignation?: UserAccount["financeDesignation"],
): boolean {
  const r = role as string;
  return (
    isFinanceRole(role) ||
    Boolean(financeDesignation) ||
    r === "finance_overview_review" ||
    r === "finance_processing" ||
    r === "finance_support" ||
    r === "finance-module"
  );
}

export function isRegularStaffRole(
  role: UserRole,
  mealDesignation?: UserAccount["mealDesignation"],
  financeDesignation?: UserAccount["financeDesignation"],
): boolean {
  const r = role as string;
  if (mealDesignation || financeDesignation) return false;
  return (
    r === "employee" ||
    r === "staff-dashboard" ||
    r === "executive_support" ||
    r === "emis-workflows" ||
    r === "recruitment_ict_marketing_overview" ||
    r === "give_hope_operations"
  );
}

/**
 * Authoritative client-side view guard paired with database RLS & RPC checks.
 */
export function canAccessTab(
  tab: string,
  role: UserRole,
  mealDesignation?: UserAccount["mealDesignation"],
  financeDesignation?: UserAccount["financeDesignation"],
): boolean {
  const r = role as string;
  if (!tab) return false;
  if (tab === "unassigned") return true;
  if (r === "unassigned" || r === "suspended") return tab === "unassigned" || tab === "policies";

  if (/^inbox-(chat|reports)(:.+)?$/.test(tab)) return r !== "partner" && r !== "auditor";
  const isSuperAdmin = isSuperAdminRole(role);
  const isExec = isExecutiveRole(role);
  if (isExec)
    return (
      tab.startsWith("exec-") || ["executive-dashboard", "notifications", "policies"].includes(tab)
    );
  const isHR = isHRRole(role);
  const isFinance = isFinanceUser(role, financeDesignation);
  const isVlcLead = r === "vlc_lead" || r === "vlc_overview";
  const isMealLead = mealDesignation === "lead" || r === "meal_lead";
  const isOpsLead =
    r === "coo" ||
    r === "lead_admin" ||
    r === "operations_overview" ||
    r === "farm_stew_national_overview";

  if (tab === "super-admin" || tab.startsWith("admin-")) {
    return isSuperAdmin;
  }
  if (tab.startsWith("exec-") || tab === "executive-dashboard") {
    return isExec || isSuperAdmin;
  }
  if (tab === "pa-dashboard" || tab.startsWith("pa-")) {
    return r === "personal_assistant" || isSuperAdmin;
  }
  if (tab === "vlc-lead" || tab.startsWith("vlc-")) {
    return isVlcLead || isOpsLead || isSuperAdmin;
  }
  if (tab === "finance-lead" || tab.startsWith("finance-")) {
    return isFinance || isSuperAdmin;
  }
  if (tab === "meal-module") {
    return Boolean(mealDesignation) || isMealLead || isOpsLead || isSuperAdmin;
  }
  if (tab === "meal-lead" || /^meal-(overview|data|messages|exec|assistant|programme)$/.test(tab)) {
    return isMealLead || isSuperAdmin;
  }
  if (tab === "ict-overview" || tab.startsWith("ict-")) {
    return r === "ict_marketing_lead" || isSuperAdmin;
  }
  if (tab === "enr-overview" || tab.startsWith("enr-")) {
    return r === "enrollment_recruitment_lead" || isSuperAdmin;
  }
  if (tab === "rft-overview" || tab.startsWith("rft-")) {
    return r === "regional_field_trainer" || r === "national_coordinator" || isSuperAdmin;
  }
  if (tab === "hr-module" || tab === "hr-workspace" || tab.startsWith("hr-")) {
    return isHR;
  }
  if (tab === "procurement") {
    return r === "procurement_officer" || isFinance || isOpsLead || isSuperAdmin;
  }
  if (tab === "grants-assets") {
    return (
      r === "grant_owner" ||
      r === "asset_custodian" ||
      r === "partner" ||
      r === "enterprise_lead" ||
      isFinance ||
      isOpsLead ||
      isSuperAdmin
    );
  }
  if (tab === "audit-logs") {
    return (
      isComplianceAdmin(role) || r === "auditor" || r === "independent_reviewer" || isSuperAdmin
    );
  }
  if (tab === "departments" || tab === "dept-performance") {
    return isSupervisorRole(role) || isOpsLead || isVlcLead || isMealLead || isSuperAdmin;
  }
  if (tab === "operations" || tab === "dashboard" || tab === "emis-workflows") {
    return (
      isOpsLead ||
      isSuperAdmin ||
      r === "supervisor" ||
      r === "line_manager" ||
      r === "procurement_officer"
    );
  }
  if (tab === "my-tasks") {
    return !isRegularStaffRole(role, mealDesignation, financeDesignation);
  }
  if (
    tab === "staff-dashboard" ||
    tab === "staff-attendance" ||
    tab === "staff-sow" ||
    tab === "policies" ||
    tab === "notifications" ||
    tab === "self-service"
  ) {
    if (tab === "self-service" && isExec) {
      return false;
    }
    return r !== "auditor" && r !== "partner"
      ? true
      : tab === "policies" || tab === "notifications" || tab === "self-service";
  }
  if (tab === "reporting" || tab === "cross-dept" || tab === "forms") {
    return r !== "auditor" && r !== "partner";
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Role-based module visibility. Hiding a tile is presentation only —  */
/* backend permission enforcement remains authoritative.               */
/* ------------------------------------------------------------------ */
export function visibleModules(
  role: UserRole,
  mealDesignation?: UserAccount["mealDesignation"],
  financeDesignation?: UserAccount["financeDesignation"],
): LauncherModule[] {
  const r = role as string;
  if (isSuperAdminRole(role)) {
    return SUPER_ADMIN_APPS;
  }
  if (isExecutiveRole(role)) {
    return EXEC_APPS;
  }

  const modules: LauncherModule[] = [];
  const addModuleById = (id: string) => {
    const found = ALL_MODULES.find((m) => m.id === id);
    if (found && !modules.some((m) => m.id === id)) {
      modules.push(found);
    }
  };

  if (r === "unassigned" || r === "suspended") {
    addModuleById("policies");
    return modules;
  }

  if (r === "auditor" || r === "partner") {
    if (r === "auditor") addModuleById("audit-logs");
    if (r === "partner") addModuleById("grants-assets");
    addModuleById("policies");
    addModuleById("notifications");
    addModuleById("self-service");
    return modules;
  }

  // National Coordinators use their existing coordination views without another account.
  if (r === "national_coordinator") return [...RFT_APPS];

  // Regular Staff receive a minimal focused launcher (the 6 Staff apps are
  // shown when on staff-dashboard; outside it, only essential personal items).
  if (isRegularStaffRole(role, mealDesignation, financeDesignation)) {
    addModuleById("staff-dashboard");
    addModuleById("self-service");
    addModuleById("policies");
    addModuleById("cross-dept");
    addModuleById("notifications");
    return modules;
  }

  // Operational & Lead Roles — show primary desk + Staff Workspace (personal HR/attendance)
  if (
    r === "coo" ||
    r === "lead_admin" ||
    r === "operations_overview" ||
    r === "farm_stew_national_overview"
  ) {
    addModuleById("dashboard");
    addModuleById("emis-workflows");
  }
  // Finance Lead (CFO) — the four Finance applications.
  if (
    isFinanceUser(role, financeDesignation) &&
    (r === "finance_admin" || r === "management_finance" || r === "finance_lead")
  ) {
    return [...FINANCE_APPS];
  }
  // VLC Lead — the seven VLC applications.
  if (r === "vlc_lead" || r === "vlc_overview") {
    return [...VLC_APPS];
  }
  // MEAL Lead — the four MEAL reporting applications + Overview + MEAL module.
  if (r === "meal_lead" || mealDesignation === "lead") {
    const mm = ALL_MODULES.find((m) => m.id === "meal-module");
    return [...MEAL_ALL_APPS, ...(mm ? [mm] : [])];
  }
  if (r === "regional_field_trainer") {
    return [...RFT_APPS];
  }
  // ICT & Marketing Lead — the three ICT applications only.
  if (r === "ict_marketing_lead") {
    return [...ICT_APPS];
  }
  // Enrollment & Recruitment Lead — the four enrollment applications only.
  if (r === "enrollment_recruitment_lead") {
    return [...ENROLLMENT_APPS];
  }
  if (r === "personal_assistant") {
    return [...EA_APPS];
  }
  // HR dashboard intentionally emptied — no launcher module for HR roles.
  if (
    r === "procurement_officer" ||
    isFinanceUser(role, financeDesignation) ||
    r === "coo" ||
    r === "lead_admin"
  ) {
    addModuleById("procurement");
  }
  if (
    r === "grant_owner" ||
    r === "asset_custodian" ||
    r === "enterprise_lead" ||
    isFinanceUser(role, financeDesignation) ||
    r === "coo" ||
    r === "lead_admin"
  ) {
    addModuleById("grants-assets");
  }
  if (r === "coo" || r === "lead_admin" || mealDesignation || r === "meal_lead") {
    addModuleById("meal-module");
  }
  if (isComplianceAdmin(role) || r === "independent_reviewer") {
    addModuleById("audit-logs");
  }
  if (
    isSupervisorRole(role) ||
    r === "coo" ||
    r === "lead_admin" ||
    r === "vlc_lead" ||
    r === "vlc_overview" ||
    r === "meal_lead"
  ) {
    addModuleById("departments");
    addModuleById("dept-performance");
  }

  addModuleById("staff-dashboard");
  addModuleById("reporting");
  addModuleById("cross-dept");
  addModuleById("policies");
  addModuleById("self-service");
  addModuleById("notifications");

  return modules;
}

/**
 * Resolve the launcher modules for the current context.
 */
export function resolveLauncherModules(
  activeTab: string,
  role: UserRole,
  mealDesignation?: UserAccount["mealDesignation"],
  financeDesignation?: UserAccount["financeDesignation"],
): LauncherModule[] {
  const isHRContext =
    activeTab === "hr-module" || activeTab === "hr-workspace" || activeTab.startsWith("hr-");
  const isVlcContext = activeTab === "vlc-lead" || activeTab.startsWith("vlc-");
  const isFinanceContext = activeTab === "finance-lead" || activeTab.startsWith("finance-");
  const isExecRole = isExecutiveRole(role);
  const isSuperAdmin = isSuperAdminRole(role);
  const isVlcLead = (role as string) === "vlc_lead" || (role as string) === "vlc_overview";

  if (isExecRole) return EXEC_APPS;
  if (isHRContext) {
    return HR_APPS;
  }

  if (isVlcContext && isVlcLead) {
    return VLC_APPS;
  }

  if (isFinanceContext && isFinanceUser(role, financeDesignation)) {
    return [FINANCE_OVERVIEW_APP, ...FINANCE_APPS];
  }

  const isMealLeadContext =
    activeTab === "meal-lead" ||
    /^meal-(overview|data|messages|exec|assistant|programme)$/.test(activeTab);
  if (isMealLeadContext && (mealDesignation === "lead" || (role as string) === "meal_lead")) {
    const mm = ALL_MODULES.find((m) => m.id === "meal-module");
    return [...MEAL_ALL_APPS, ...(mm ? [mm] : [])];
  }

  if (activeTab.startsWith("ict-") && ((role as string) === "ict_marketing_lead" || isSuperAdmin)) {
    return ICT_APPS;
  }
  if (
    activeTab.startsWith("enr-") &&
    ((role as string) === "enrollment_recruitment_lead" || isSuperAdmin)
  ) {
    return ENROLLMENT_APPS;
  }

  const isRftContext = activeTab === "rft-overview" || activeTab.startsWith("rft-");
  if (isRftContext && ((role as string) === "regional_field_trainer" || isSuperAdmin)) {
    return RFT_APPS;
  }

  return visibleModules(role, mealDesignation, financeDesignation);
}
