import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { toAppSetupLink } from "@/lib/invite-link";

/**
 * Super Admin Server Functions for EMIS
 * Handles:
 * 1. Live statistics from `emis_staff`, `emis_staff_auth_bindings`, `emis_invitations`, `emis_security_audit_logs`
 * 2. Roster retrieval with binding & 2FA status
 * 3. Account status updates (activate, suspend)
 * 4. Staff invitation creation & logging
 * 5. Security audit logging
 */

export interface SuperAdminStaffItem {
  staffId: string;
  fullName: string;
  position: string;
  departmentCode: string | null;
  departmentName: string | null;
  dashboardKey: string | null;
  dashboardName: string | null;
  region: string | null;
  email: string | null;
  phone: string | null;
  status?: string;
  // Binding / Auth state
  authUserId: string | null;
  isActive: boolean;
  boundAt: string | null;
  // 2FA status
  twoFactorEnrolled: boolean;
  // Invitation status
  invitationStatus: "none" | "pending" | "delivered" | "failed" | "accepted" | "active";
  invitationExpiresAt: string | null;
}

export interface SuperAdminInvitationItem {
  id: string;
  email: string;
  staffId: string | null;
  staffName?: string | null;
  role: string;
  departmentId: string | null;
  deliveryStatus: "pending" | "delivered" | "failed";
  activationStatus: "pending" | "active" | "accepted" | "expired" | "revoked";
  deliveryError: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface SuperAdminOverviewStats {
  totalRosterStaff: number;
  activeAccounts: number;
  suspendedAccounts: number;
  pendingInvitations: number;
  failedInvitations: number;
  accountsAwaitingConfig: number;
  missingDashboardAssignments: number;
  securityWarnings: number;
  departmentsCount: number;
  totalRolesCount: number;
  twoFactorEnrolledCount: number;
  totalAuditEvents: number;
  recentAuditEvents: {
    id: string;
    action: string;
    actor_id: string;
    outcome: string;
    details: string;
    created_at: string;
  }[];
  departments: {
    code: string;
    name: string;
    staffCount: number;
    activeCount: number;
  }[];
}

const requireSuperAdmin = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const { data, error } = await context.supabase.rpc("emis_has_permission", {
      p_permission: "system.super_admin.access",
    });
    if (error || !data) throw new Error("Super Admin permission required.");
    return next({ context: { adminUserId: context.userId } });
  });

export const getSuperAdminOverviewFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdmin])
  .handler(async () => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const supabaseAdmin = await getSafeAdmin();
    if (!supabaseAdmin) {
      return { ok: false, stats: null, error: "Cloud backend not configured in this environment." };
    }

    // Fetch real departments
    const { data: dbDepartments } = await (supabaseAdmin as any)
      .from("emis_departments")
      .select("code, name, status")
      .order("name", { ascending: true });

    // Fetch roles count
    let rolesCount = 0;
    try {
      const { count } = await (supabaseAdmin as any)
        .from("emis_org_roles")
        .select("*", { count: "exact", head: true });
      rolesCount = count ?? 0;
    } catch {
      rolesCount = 0;
    }

    // Fetch staff
    const { data: staffList, error: staffErr } = await (supabaseAdmin as any)
      .from("emis_staff")
      .select("*")
      .order("staff_id", { ascending: true });

    if (staffErr) {
      console.error("[getSuperAdminOverviewFn] staff error:", staffErr);
    }

    // Fetch bindings
    const { data: bindings } = await (supabaseAdmin as any)
      .from("emis_staff_auth_bindings")
      .select("*");

    // Fetch invitations
    const { data: invitations } = await (supabaseAdmin as any).from("emis_invitations").select("*");

    // Fetch audit count
    const { count: auditCount } = await (supabaseAdmin as any)
      .from("emis_security_audit_logs")
      .select("*", { count: "exact", head: true });

    // Fetch recent audit events (latest 8)
    const { data: recentAudit } = await (supabaseAdmin as any)
      .from("emis_security_audit_logs")
      .select("id, action, actor_id, outcome, details, created_at")
      .order("created_at", { ascending: false })
      .limit(8);

    // Fetch auth users to inspect 2FA / factors — degrade gracefully if unavailable
    let authUsers: any[] = [];
    try {
      const { data: authData } = await (supabaseAdmin as any).auth.admin.listUsers({
        page: 1,
        perPage: 100,
      });
      authUsers = authData?.users ?? [];
    } catch {
      authUsers = [];
    }

    const activeBindings = (bindings ?? []).filter((b: any) => b.is_active);
    const suspendedBindings = (bindings ?? []).filter((b: any) => !b.is_active);
    const activeStaffIds = new Set(activeBindings.map((b: any) => b.staff_id));

    // Calculate 2FA per auth user
    const usersWith2FA = new Set<string>();
    for (const u of authUsers) {
      const factors = (u as any).factors ?? [];
      const hasVerifiedMFA = factors.some((f: any) => f.status === "verified");
      if (hasVerifiedMFA) {
        usersWith2FA.add(u.id);
      }
    }

    const staff = staffList ?? [];

    // Group by department from real emis_departments table
    const deptMap = new Map<
      string,
      { code: string; name: string; staffCount: number; activeCount: number }
    >();
    for (const d of dbDepartments ?? []) {
      deptMap.set(d.code, {
        code: d.code,
        name: d.name,
        staffCount: 0,
        activeCount: 0,
      });
    }

    for (const s of staff) {
      const code = s.department_code;
      if (!code) continue;
      if (!deptMap.has(code)) {
        deptMap.set(code, {
          code,
          name: s.department_name || code,
          staffCount: 0,
          activeCount: 0,
        });
      }
      const item = deptMap.get(code)!;
      item.staffCount++;
      if (activeStaffIds.has(s.staff_id)) {
        item.activeCount++;
      }
    }

    let twoFactorCount = 0;
    for (const b of activeBindings) {
      if (usersWith2FA.has(b.auth_user_id)) {
        twoFactorCount++;
      }
    }

    const pendingInvs = (invitations ?? []).filter(
      (inv: any) => inv.activation_status === "pending",
    ).length;
    const failedInvs = (invitations ?? []).filter(
      (inv: any) => inv.delivery_status === "failed",
    ).length;

    // Accounts awaiting configuration: staff without department or without dashboard
    const accountsAwaitingConfig = (staff ?? []).filter(
      (s: any) => !s.department_code || !s.dashboard_key,
    ).length;

    // Missing dashboard assignments: all staff without a dashboard_key
    const missingDashboardAssignments = (staff ?? []).filter((s: any) => !s.dashboard_key).length;

    // Security warnings: failed audit events in the recent window
    const securityWarnings = (recentAudit ?? []).filter(
      (e: any) => e.outcome === "DENIED" || e.outcome === "FAILED",
    ).length;

    const stats: SuperAdminOverviewStats = {
      totalRosterStaff: staff.length,
      activeAccounts: activeBindings.length,
      suspendedAccounts: suspendedBindings.length,
      pendingInvitations: pendingInvs,
      failedInvitations: failedInvs,
      accountsAwaitingConfig,
      missingDashboardAssignments,
      securityWarnings,
      departmentsCount: dbDepartments?.length ?? deptMap.size,
      totalRolesCount: rolesCount,
      twoFactorEnrolledCount: twoFactorCount,
      totalAuditEvents: auditCount ?? 0,
      recentAuditEvents: (recentAudit ?? []).map((r: any) => ({
        id: r.id,
        action: r.action,
        actor_id: r.actor_id,
        outcome: r.outcome,
        details: r.details,
        created_at: r.created_at,
      })),
      departments: Array.from(deptMap.values()),
    };

    return { ok: true, stats };
  });

export const getSuperAdminStaffListFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdmin])
  .handler(async () => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const supabaseAdmin = await getSafeAdmin();
    if (!supabaseAdmin) {
      return { ok: false, staff: [], error: "Cloud backend not configured in this environment." };
    }

    const { data: staffList } = await (supabaseAdmin as any)
      .from("emis_staff")
      .select("*")
      .order("staff_id", { ascending: true });

    const { data: bindings } = await (supabaseAdmin as any)
      .from("emis_staff_auth_bindings")
      .select("*");

    const { data: invitations } = await (supabaseAdmin as any)
      .from("emis_invitations")
      .select("*")
      .order("created_at", { ascending: false });

    let authUsers: any[] = [];
    try {
      const { data: authData } = await (supabaseAdmin as any).auth.admin.listUsers({
        page: 1,
        perPage: 100,
      });
      authUsers = authData?.users ?? [];
    } catch {
      authUsers = [];
    }

    const bindingByStaff = new Map<string, any>();
    for (const b of bindings ?? []) {
      bindingByStaff.set(b.staff_id, b);
    }

    const invByStaff = new Map<string, any>();
    for (const inv of invitations ?? []) {
      if (inv.staff_id && !invByStaff.has(inv.staff_id)) {
        invByStaff.set(inv.staff_id, inv);
      }
    }

    const authMap = new Map<string, any>();
    for (const u of authUsers) {
      authMap.set(u.id, u);
    }

    const result: SuperAdminStaffItem[] = (staffList ?? []).map((s: any) => {
      const binding = bindingByStaff.get(s.staff_id);
      const inv = invByStaff.get(s.staff_id);
      const authUser = binding ? authMap.get(binding.auth_user_id) : null;
      const userMeta = (authUser?.user_metadata as any) || {};

      const factors = authUser?.factors ?? [];
      const has2FA = factors.some((f: any) => f.status === "verified");

      // Dynamic resolution: Never display legacy seed name "Kumvana Kankuzi"
      let fullName = s.full_name;
      if (s.full_name === "Kumvana Kankuzi" || s.full_name?.toLowerCase().includes("kumvana")) {
        const metaName = ((userMeta.full_name || userMeta.name || "") as string).trim();
        const cleanMeta = metaName && !metaName.toLowerCase().includes("kumvana") ? metaName : null;
        fullName =
          cleanMeta ||
          (authUser?.email ? authUser.email.split("@")[0] : null) ||
          "System Administrator";
        // Auto-heal database row in background
        try {
          (supabaseAdmin as any)
            .from("emis_staff")
            .update({
              full_name: fullName,
              position: "Super Admin",
              email: authUser?.email || s.email,
            })
            .eq("staff_id", s.staff_id)
            .then();
        } catch {}
      }

      return {
        staffId: s.staff_id,
        fullName: fullName,
        position: s.position,
        departmentCode: s.department_code ?? null,
        departmentName: s.department_name ?? null,
        dashboardKey: s.dashboard_key ?? null,
        dashboardName: s.dashboard_name ?? null,
        region: s.region ?? null,
        email: s.email ?? authUser?.email ?? (inv ? inv.email : null),
        phone: s.phone ?? null,
        status: s.status ?? "active",
        authUserId: binding?.auth_user_id ?? null,
        isActive: binding?.is_active ?? false,
        boundAt: binding?.bound_at ?? null,
        twoFactorEnrolled: has2FA,
        invitationStatus: inv ? (inv.activation_status as any) : "none",
        invitationExpiresAt: inv ? inv.expires_at : null,
      };
    });

    return { ok: true, staff: result };
  });

export const toggleStaffAccountStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdmin])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        setActive: z.boolean(),
        actorId: z.string().default("D01"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const supabaseAdmin = await getSafeAdmin();
    if (!supabaseAdmin) {
      return { ok: false, error: "Cloud backend not configured in this environment." };
    }

    const { data: binding } = await (supabaseAdmin as any)
      .from("emis_staff_auth_bindings")
      .select("*")
      .eq("staff_id", data.staffId)
      .single();

    if (!binding) {
      return { ok: false, error: `No active account bound to staff ${data.staffId}` };
    }

    const { error: updErr } = await (supabaseAdmin as any)
      .from("emis_staff_auth_bindings")
      .update({ is_active: data.setActive })
      .eq("staff_id", data.staffId);

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    // Log in security audit
    await (supabaseAdmin as any).from("emis_security_audit_logs").insert({
      action: data.setActive ? "ACCOUNT_REACTIVATED" : "ACCOUNT_SUSPENDED",
      actor_id: context.adminUserId,
      record_ref: data.staffId,
      record_type: "STAFF_ACCOUNT",
      outcome: "SUCCESS",
      details: `Account status for ${data.staffId} changed to ${data.setActive ? "active" : "suspended"} by ${context.adminUserId}`,
    });

    return { ok: true, isActive: data.setActive };
  });

export const sendStaffInvitationFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdmin])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        email: z.string().email(),
        actorId: z.string().default("D01"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const supabaseAdmin = await getSafeAdmin();
    if (!supabaseAdmin) {
      return { ok: false, error: "Cloud backend not configured in this environment." };
    }

    // Check staff exists
    const { data: staff } = await (supabaseAdmin as any)
      .from("emis_staff")
      .select("*")
      .eq("staff_id", data.staffId)
      .single();

    if (!staff) {
      return { ok: false, error: `Staff member ${data.staffId} not found` };
    }

    // Also update staff email if not set or changed
    if (!staff.email || staff.email !== data.email) {
      const { error: staffEmailError } = await (supabaseAdmin as any)
        .from("emis_staff")
        .update({ email: data.email })
        .eq("staff_id", data.staffId);
      if (staffEmailError) {
        return { ok: false, error: "Staff email could not be saved: " + staffEmailError.message };
      }
    }

    // 1. Provision or link the Supabase Auth user account
    let authUserId: string;
    const { data: createdUser, error: createErr } = await (
      supabaseAdmin as any
    ).auth.admin.createUser({
      email: data.email,
      email_confirm: true,
      user_metadata: {
        full_name: staff.full_name,
        staff_id: data.staffId,
        position: staff.position,
      },
    });

    if (createErr) {
      // If user already exists in auth.users, find their id
      const { data: userList } = await (supabaseAdmin as any).auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const found = (userList?.users ?? []).find(
        (u: any) => u.email?.toLowerCase() === data.email.toLowerCase(),
      );
      if (found) {
        authUserId = found.id;
      } else {
        return { ok: false, error: `Could not provision auth account: ${createErr.message}` };
      }
    } else {
      authUserId = createdUser.user.id;
    }

    // 2. Bind auth_user_id to the staff directory record (staff_id is PK)
    const { error: bindingError } = await (supabaseAdmin as any)
      .from("emis_staff_auth_bindings")
      .upsert(
        {
          auth_user_id: authUserId,
          staff_id: data.staffId,
          is_active: true,
          bound_at: new Date().toISOString(),
        },
        { onConflict: "staff_id" },
      );
    if (bindingError) {
      return { ok: false, error: "Staff identity binding failed: " + bindingError.message };
    }

    // 3. Generate authentic invitation setup link
    const appBaseUrl =
      (typeof process !== "undefined" &&
        (process.env["APP_BASE_URL"] || process.env["PUBLIC_SITE_URL"])) ||
      "https://emis.edunite2serve.org";
    const redirectUrl = `${appBaseUrl.replace(/\/$/, "")}/auth`;

    const token = crypto.randomUUID();
    let setupUrl: string | null = null;

    try {
      const { data: linkData, error: linkErr } = await (
        supabaseAdmin as any
      ).auth.admin.generateLink({
        type: "invite",
        email: data.email,
        options: { redirectTo: redirectUrl },
      });
      if (!linkErr && linkData?.properties?.action_link) {
        const candidate = toAppSetupLink(linkData.properties.action_link, redirectUrl, data.email);
        if (new URL(candidate).searchParams.has("token")) setupUrl = candidate;
      }
      if (!setupUrl) {
        // Fallback to recovery link which allows setting password
        const { data: recData } = await (supabaseAdmin as any).auth.admin.generateLink({
          type: "recovery",
          email: data.email,
          options: { redirectTo: redirectUrl },
        });
        if (recData?.properties?.action_link) {
          const candidate = toAppSetupLink(recData.properties.action_link, redirectUrl, data.email);
          if (new URL(candidate).searchParams.has("token")) setupUrl = candidate;
        }
      }
    } catch (e) {
      console.warn("[sendStaffInvitationFn] secure link generation failed:", e);
    }
    if (!setupUrl) {
      return {
        ok: false,
        error:
          "Cannot issue a tokenless invitation. Please retry after checking Auth configuration.",
      };
    }

    // 4. Insert or update invitation record in database
    const { data: inv, error: invErr } = await (supabaseAdmin as any)
      .from("emis_invitations")
      .insert({
        email: data.email,
        staff_id: data.staffId,
        role: staff.dashboard_key,
        department_id: staff.department_code,
        token,
        delivery_status: "pending",
        activation_status: "pending",
        expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      })
      .select()
      .single();

    if (invErr) {
      return { ok: false, error: invErr.message };
    }

    // 5. Dispatch branded email via sendMail (Resend HTTP API with Hostinger SMTP fallback)
    let deliveryStatus = "pending";
    let deliveryError: string | null = null;
    try {
      const { sendMail } = await import("@/lib/mail.server");
      const { invitationEmail } = await import("@/lib/mail-templates.server");

      // Derive the recipient's display name from the invited email address
      // (e.g. moses.supuni@example.com -> Moses Supuni).
      const { displayNameFromEmail } = await import("@/lib/display-name");
      const template = invitationEmail({
        name: displayNameFromEmail(data.email),
        email: data.email,
        role: staff.position || staff.dashboard_name || "Staff Member",
        department: staff.department_name || staff.department_code,
        loginUrl: setupUrl,
      });

      const res = await sendMail({
        to: data.email,
        subject: template.subject,
        html: template.html,
      });

      if (res.success) {
        // SMTP/API accepted is not proof of delivery to the recipient mailbox.
        deliveryStatus = "pending";
      } else {
        deliveryStatus = "failed";
        deliveryError = res.error ?? "Mail delivery rejected";
      }
    } catch (err: any) {
      deliveryStatus = "failed";
      deliveryError = err?.message ?? "Email transport failure";
    }

    // Update invitation delivery status
    const { error: statusError } = await (supabaseAdmin as any)
      .from("emis_invitations")
      .update({
        delivery_status: deliveryStatus,
        delivery_error: deliveryError,
      })
      .eq("id", inv.id);
    if (statusError) return { ok: false, error: "Could not persist invitation delivery status." };

    // Update staff email if not set
    if (!staff.email) {
      await (supabaseAdmin as any)
        .from("emis_staff")
        .update({ email: data.email })
        .eq("staff_id", data.staffId);
    }

    // Security audit log
    await (supabaseAdmin as any).from("emis_security_audit_logs").insert({
      action: "STAFF_INVITATION_SENT",
      actor_id: context.adminUserId,
      record_ref: data.staffId,
      record_type: "STAFF_INVITATION",
      outcome: deliveryStatus === "pending" ? "SUCCESS" : "FAILED",
      details: `Invitation for ${staff.full_name} (${data.staffId}) to ${data.email}. Status: ${deliveryStatus}`,
      metadata: { email: data.email, deliveryStatus, deliveryError },
    });

    return {
      ok: true,
      deliveryStatus,
      deliveryError,
      invitationId: inv.id,
      // Do not return a reusable one-time authentication link to the browser.
    };
  });

export const getSecurityAuditLogsFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdmin])
  .validator((d) =>
    z
      .object({
        limit: z.number().default(50),
      })
      .parse(d || {}),
  )
  .handler(async ({ data }) => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const supabaseAdmin = await getSafeAdmin();
    if (!supabaseAdmin) {
      return { ok: false, error: "Cloud backend not configured in this environment.", logs: [] };
    }

    const { data: logs, error } = await (supabaseAdmin as any)
      .from("emis_security_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit);

    if (error) {
      return { ok: false, error: error.message, logs: [] };
    }

    return { ok: true, logs: logs ?? [] };
  });

export const getEmisAccessGrantsFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdmin])
  .validator((d) =>
    z
      .object({
        staffId: z.string().optional(),
      })
      .parse(d || {}),
  )
  .handler(async ({ data }) => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const supabaseAdmin = await getSafeAdmin();
    if (!supabaseAdmin) {
      return { ok: false, error: "Cloud backend not configured in this environment.", grants: [] };
    }

    let query = (supabaseAdmin as any)
      .from("emis_access_grants")
      .select("*, emis_staff(full_name, position, department_code)");

    if (data.staffId) {
      query = query.eq("staff_id", data.staffId);
    }

    const { data: grants, error } = await query
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      return { ok: false, error: error.message, grants: [] };
    }

    const sanitizedGrants = (grants ?? []).map((g: any) => {
      if (g.emis_staff?.full_name?.toLowerCase().includes("kumvana")) {
        return {
          ...g,
          emis_staff: {
            ...g.emis_staff,
            full_name: "System Administrator",
          },
        };
      }
      return g;
    });

    return { ok: true, grants: sanitizedGrants };
  });

export { grantSuperAdminAccessFn, revokeSuperAdminAccessFn } from "./superadmin-grants.functions";
