import { isExecutiveRole } from "./launcher-modules";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../ims-context";
import { resolveMyRole, type RoleResolution } from "../auth-provisioning.functions";
import { checkInitialSetupStatusFn } from "../superadmin-setup.functions";
import { acceptMyInvitationFn } from "../invitation-acceptance.functions";
import { createAuditLog } from "../actions/profile-actions";
import { getInitialState, saveState, type IMSState } from "../ims-store";
import type { UserAccount, UserRole } from "../ims-types";
import { toast } from "sonner";

/**
 * Maps an authenticated Cloud user's role or dashboard_key to the default landing
 * tab inside the IMS shell. The mapping is intentionally conservative — every
 * role lands on a view it is permitted to see; no role is granted higher privileges.
 */
export function defaultTabForRole(
  role: UserRole | string,
  mealDesignation?: "lead" | "monitor" | "collector" | "reviewer",
): string {
  if (mealDesignation && role !== "system_admin") {
    if (mealDesignation === "lead" || role === "meal_lead") return "meal-overview";
    return "meal-module";
  }
  switch (role) {
    case "system_admin":
    case "super_admin":
    case "superadmin":
    case "platform_admin":
      return "super-admin";
    case "executive_lead":
    case "executive_director":
    case "executive-dashboard":
    case "exec-overview":
    case "board":
      return "exec-overview";
    case "hr_admin":
    case "hr-module":
    case "hr-workspace":
      return "hr-workspace";
    case "admin_finance":
    case "management_finance":
    case "staff_finance":
    case "independent_reviewer":
    case "finance-lead":
    case "finance_lead":
    case "finance_overview_review":
    case "finance_processing":
    case "finance_support":
    case "finance-module":
      return "finance-lead";
    case "procurement_officer":
    case "procurement":
      return "procurement";
    case "grant_owner":
    case "partner":
    case "asset_custodian":
    case "grants-assets":
      return "grants-assets";
    case "compliance_officer":
    case "auditor":
    case "audit-logs":
      return "audit-logs";
    case "supervisor":
    case "line_manager":
    case "operations_overview":
    case "farm_stew_national_overview":
    case "coo":
      return "operations";
    case "personal_assistant":
      return "pa-overview";
    case "lead_admin":
      return "operations";
    case "my-tasks":
      return "my-tasks";
    case "unassigned":
    case "suspended":
      return "unassigned";
    case "staff-dashboard":
    case "employee":
    case "executive_support":
      return "staff-dashboard";
    case "ict_marketing_lead":
      return "ict-overview";
    case "enrollment_recruitment_lead":
      return "enr-overview";
    case "vlc_lead":
      return "vlc-lead";
    case "enterprise_lead":
      return "grants-assets";
    case "meal_lead":
      return "meal-overview";
    case "regional_field_trainer":
    case "national_coordinator":
      return "rft-overview";
    case "enterprise_overview":
    case "vlc_overview":
      return "vlc-lead";
    case "recruitment_ict_marketing_overview":
    case "give_hope_operations":
    case "emis-workflows":
    default:
      return "staff-dashboard";
  }
}

/**
 * Append a login audit entry to the persisted IMS store. We read the latest
 * state from storage (not the React closure, which may be stale), prepend the
 * audit log, and save it back. The provider's own save effect will reconcile
 * on its next tick; on a full reload the entry is already present.
 */
function recordLoginAudit(actor: UserAccount, ref: string, details: string) {
  try {
    const state: IMSState = getInitialState();
    const audit = createAuditLog(actor, "USER_LOGIN", "AUTHENTICATION", ref, details);
    const next: IMSState = { ...state, auditLogs: [audit, ...state.auditLogs] };
    saveState(next);
  } catch {
    /* non-browser / SSR — ignore */
  }
}

/**
 * AuthSync lives inside the IMSProvider tree and bridges the real Supabase
 * authentication session and `resolveMyRole` server payload to the IMS shell.
 */
export function AuthSync({ onResolved }: { onResolved?: (tab: string, role: UserRole) => void }) {
  const { setSessionUser, currentUser } = useIMS();
  const navigate = useNavigate();
  const resolveMyRoleFn = useServerFn(resolveMyRole);
  const checkInitialSetupStatus = useServerFn(checkInitialSetupStatusFn);
  const acceptMyInvitation = useServerFn(acceptMyInvitationFn);
  const loggedRef = useRef<string | null>(null);
  const lastAuthId = useRef<string | null>(null);
  const acceptedInvitationRef = useRef<string | null>(null);
  const [, setResolved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function resolve() {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      const authUser = data.user;
      if (!authUser) {
        setSessionUser(null);
        return;
      }

      const email = (authUser.email ?? "").toLowerCase();
      lastAuthId.current = authUser.id;

      // Retry a failed sync on the next session event without blocking access.
      if (acceptedInvitationRef.current !== authUser.id) {
        try {
          if ((await acceptMyInvitation()).ok) acceptedInvitationRef.current = authUser.id;
        } catch {
          // Non-fatal — invitation acceptance is best-effort on first sign-in.
        }
      }

      // Resolve the database-driven role, department, position, and dashboard_key.
      let roleRes: RoleResolution | null = null;
      let dbRole: UserRole | null = null;
      let isSuperAdmin = false;
      let landOnHR = false;
      try {
        const res = await resolveMyRoleFn();
        if (active) {
          roleRes = res;
          if (res.role) dbRole = res.role as UserRole;
          isSuperAdmin = Boolean(res.isSuperAdmin);
          landOnHR = "hrWorkspace" in res && res.hrWorkspace === true && !isSuperAdmin;
        }
      } catch {
        // Server call failed — handled below as unassigned unless setup is incomplete.
      }
      if (!active) return;

      // Check whether initial Super Admin setup is required.
      if (!isSuperAdmin) {
        try {
          const setupStatus = await checkInitialSetupStatus();
          if (
            active &&
            setupStatus.ok &&
            !setupStatus.setupCompleted &&
            !setupStatus.existingSuperAdmin
          ) {
            setResolved("superadmin-setup");
            onResolved?.("superadmin-setup", "employee");
            return;
          }
        } catch {
          // Ignore and continue standard resolution
        }
      }

      if (dbRole === ("suspended" as any) || roleRes?.accountStatus === "suspended") {
        toast.error("Your account has been suspended. Please contact the administrator.");
        setSessionUser(null);
        await supabase.auth.signOut();
        navigate({ to: "/auth" });
        return;
      }

      if (dbRole === ("unassigned" as any) && !isSuperAdmin) {
        toast.error("Your account setup is not complete. Please contact the Super Admin.");
        setSessionUser(null);
        await supabase.auth.signOut();
        navigate({ to: "/auth" });
        return;
      }

      const effectiveRole = (
        isSuperAdmin
          ? "system_admin"
          : dbRole && dbRole !== "board" && isExecutiveRole(dbRole)
            ? "executive_director"
            : (dbRole ?? "employee")
      ) as UserRole;
      const metaName =
        typeof authUser.user_metadata?.["full_name"] === "string"
          ? authUser.user_metadata["full_name"].trim()
          : typeof authUser.user_metadata?.["name"] === "string"
            ? authUser.user_metadata["name"].trim()
            : "";
      const resolvedName =
        roleRes?.name?.trim() || metaName || email.split("@")[0] || "Staff Member";

      const dk = (roleRes?.dashboardKey ?? "").toLowerCase();
      const pos = (roleRes?.position ?? "").toLowerCase();
      const roleStr = String(effectiveRole).toLowerCase();

      const financeDesignation: UserAccount["financeDesignation"] =
        roleStr === "management_finance" ||
        dk === "finance_overview_review" ||
        dk === "finance-lead" ||
        pos.includes("finance lead")
          ? "lead"
          : roleStr === "finance_admin"
            ? "approver"
            : roleStr === "staff_finance" || dk === "finance_processing"
              ? "assistant"
              : roleStr === "finance_support" || dk === "finance_support"
                ? "volunteer"
                : undefined;

      const mealDesignation: UserAccount["mealDesignation"] =
        roleStr === "meal_lead" || dk === "meal_lead" || pos.includes("meal lead")
          ? "lead"
          : roleStr === "independent_reviewer" || pos.includes("reviewer")
            ? "reviewer"
            : pos.includes("collector") || pos.includes("data")
              ? "collector"
              : dk.includes("meal") || roleRes?.departmentId === "MEAL"
                ? "monitor"
                : undefined;

      const resolvedUser: UserAccount = {
        id: authUser.id,
        employeeId: roleRes?.staffId || roleRes?.employeeId || "",
        name: resolvedName,
        email,
        role: effectiveRole,
        departmentId: roleRes?.departmentId ?? "",
        jobTitle: roleRes?.position || "Staff",
        ...(roleRes?.position ? { position: roleRes.position } : {}),
        ...(financeDesignation ? { financeDesignation } : {}),
        ...(mealDesignation ? { mealDesignation } : {}),
        employmentStatus: "Full-Time Active",
        contractStartDate: "",
        contractEndDate: "",
        leaveBalance: {
          annual: 0,
          sick: 0,
          compassionate: 0,
          maternityPaternity: 0,
        },
        acknowledgedPolicyIds: [],
      };

      if (
        currentUser.id !== resolvedUser.id ||
        currentUser.role !== resolvedUser.role ||
        currentUser.employeeId !== resolvedUser.employeeId ||
        currentUser.name !== resolvedUser.name
      ) {
        setSessionUser(resolvedUser);
      }

      if (loggedRef.current !== authUser.id) {
        loggedRef.current = authUser.id;
        recordLoginAudit(
          resolvedUser,
          resolvedUser.employeeId || email,
          `Authenticated user ${email} resolved to role ${effectiveRole}.`,
        );
      }

      let routeHint = isSuperAdmin
        ? "system_admin"
        : landOnHR
          ? "hr-workspace"
          : roleRes?.dashboardKey || effectiveRole;

      if (routeHint === "employee" || routeHint === "staff-dashboard") {
        const p = (roleRes?.position || "").toLowerCase();
        const d = (roleRes?.departmentId || "").toLowerCase();
        if (p.includes("super admin") || p.includes("system admin")) {
          routeHint = "system_admin";
        } else if (p.includes("vlc lead") || (p.includes("lead") && d.endsWith("vlc"))) {
          routeHint = "vlc_lead";
        } else if (p.includes("hr lead") || p.includes("human resources lead")) {
          routeHint = "hr-workspace";
        } else if (p.includes("meal lead")) {
          routeHint = "meal_lead";
        } else if (p.includes("finance lead")) {
          routeHint = "finance-lead";
        } else if (p.includes("operations lead")) {
          routeHint = "operations_overview";
        } else if (p.includes("personal assistant") || p.includes("executive assistant")) {
          routeHint = "personal_assistant";
        } else if (p.includes("national coordinator")) {
          routeHint = "national_coordinator";
        } else if (p.includes("regional field trainer") || p.includes("field trainer")) {
          routeHint = "regional_field_trainer";
        }
      }

      const tab = isExecutiveRole(effectiveRole) ? "exec-overview" : defaultTabForRole(routeHint);
      setResolved(tab);
      onResolved?.(tab, effectiveRole);
    }

    resolve();

    // Re-resolve when the Cloud session changes (sign in / sign out / refresh).
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user.id !== lastAuthId.current) void resolve();
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
