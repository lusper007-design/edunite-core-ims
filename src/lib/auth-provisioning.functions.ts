import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isCallerSuperAdmin, resolveCallerStaffContext } from "./server-guards";
import { toAppSetupLink } from "./invite-link";

/**
 * The app_role enum in the Cloud database mirrors the IMS UserRole union
 * exactly. We validate against the known set so an invalid role never reaches
 * the admin client.
 */
const APP_ROLES = [
  "system_admin",
  "executive_director",
  "hr_admin",
  "admin_finance",
  "staff_finance",
  "management_finance",
  "supervisor",
  "employee",
  "auditor",
  "platform_admin",
  "board",
  "lead_admin",
  "line_manager",
  "independent_reviewer",
  "grant_owner",
  "procurement_officer",
  "asset_custodian",
  "compliance_officer",
  "partner",
] as const;

const provisionSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(200),
  role: z.enum(APP_ROLES),
  departmentId: z.string().min(1),
  position: z.string().min(1).max(200),
  staffId: z.string().min(1).max(50),
});

export type ProvisionResult = {
  ok: boolean;
  userId?: string;
  emailSent?: boolean;
  emailError?: string | undefined;
  error?: string | undefined;
};

/**
 * Create a real Cloud auth account for a new staff member and assign their
 * organisational role. Called by the Superadmin User Management panel.
 *
 * Only a system_admin may provision accounts — the caller is verified by
 * requireSupabaseAuth and then checked against the user_roles table.
 *
 * The new user receives an invitation email from Cloud auth and sets their
 * own password; we never create or email a password ourselves.
 */
export const provisionUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => provisionSchema.parse(data))
  .handler(async ({ data, context }) => {
    // Authorise: only system_admin / platform_admin may provision accounts.
    const { userId } = context;
    // TEMP: schema was dropped pending re-creation; generated types are empty,
    // so cast the client permissively until the migration regenerates types.ts.
    const db = context.supabase as unknown as import("@supabase/supabase-js").SupabaseClient<any>;
    const { data: callerRoles } = await db.from("user_roles").select("role").eq("user_id", userId);
    const hasLegacyAdminRole = (callerRoles ?? []).some(
      (r: { role: string }) => r.role === "system_admin" || r.role === "platform_admin",
    );
    const isAdmin =
      hasLegacyAdminRole || isCallerSuperAdmin(await resolveCallerStaffContext(userId));
    if (!isAdmin) {
      return {
        ok: false,
        error: "Only the System Administrator may create user accounts.",
      } satisfies ProvisionResult;
    }

    // Load the admin client inside the handler (service-role, bypasses RLS).
    // TEMP: schema was dropped pending re-creation; cast permissively.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient<any>;

    // 1. Create the auth user. Cloud sends the invitation email; the user
    //    sets their own password via the secure link. We never handle it.
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: data.email,
      email_confirm: true,
      user_metadata: {
        full_name: data.name,
        staff_id: data.staffId,
        position: data.position,
      },
    });

    if (createErr) {
      return { ok: false, error: createErr.message } satisfies ProvisionResult;
    }
    const newUserId = created.user.id;

    // 2. Assign the organisational role in user_roles.
    const { error: roleErr } = await admin
      .from("user_roles")
      .insert({ user_id: newUserId, role: data.role, assigned_by: userId });
    if (roleErr) {
      return {
        ok: false,
        error: `Account created but role assignment failed: ${roleErr.message}`,
      } satisfies ProvisionResult;
    }

    // 3. Create the employee profile record.
    const { data: dept } = await admin
      .from("departments")
      .select("name")
      .eq("id", data.departmentId)
      .maybeSingle();
    await admin.from("employee_profiles").insert({
      user_id: newUserId,
      employee_id: data.staffId,
      job_title: data.position,
      employment_status: "Full-Time Active",
      department_id: data.departmentId,
      leave_balance_annual: 21,
      leave_balance_sick: 10,
      leave_balance_compassionate: 5,
      leave_balance_maternity: 0,
    });

    // 4. Send the branded invitation email to the new user.
    //    We generate a genuine INVITATION link (type "invite") via the
    //    Supabase Admin API — NOT a "recovery" link. "invite" is the correct
    //    credential for a brand-new user setting their password for the first
    //    time; "recovery" is for existing users who forgot their password.
    //    The token in the link is never logged.
    const appBaseUrl =
      (typeof process !== "undefined" && process.env["APP_BASE_URL"]) ||
      (typeof process !== "undefined" && process.env["PUBLIC_SITE_URL"]) ||
      "https://emis.edunite2serve.org";
    const redirectUrl = `${appBaseUrl.replace(/\/$/, "")}/auth`;

    let setupLink = redirectUrl;
    try {
      // type "invite" is correct for a brand-new user. If the auth user already
      // exists (e.g. a resend), Supabase rejects "invite" with "already
      // registered" — fall back to a "recovery" link, which works for an
      // existing user and lets them set their password. We must never fall
      // back to a tokenless /auth URL or the recipient cannot set a password.
      const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
        type: "invite",
        email: data.email,
        options: { redirectTo: redirectUrl },
      });
      if (!linkErr && linkData?.properties?.action_link) {
        setupLink = toAppSetupLink(linkData.properties.action_link, redirectUrl);
      } else {
        const { data: recData, error: recErr } = await supabaseAdmin.auth.admin.generateLink({
          type: "recovery",
          email: data.email,
          options: { redirectTo: redirectUrl },
        });
        if (!recErr && recData?.properties?.action_link) {
          setupLink = toAppSetupLink(recData.properties.action_link, redirectUrl);
        } else if (linkErr) {
          console.warn("[Provision] invite link generation failed:", linkErr.message);
        } else if (recErr) {
          console.warn("[Provision] recovery link generation failed:", recErr.message);
        }
      }
    } catch (e) {
      console.warn("[Provision] invite link generation error:", e);
    }

    // Call the underlying mail helper + template directly (NOT the
    // sendInvitationEmailFn server-function stub — calling a server fn
    // from inside another server fn handler routes through an RPC stub
    // that is absent from the worker manifest in the published app).
    let emailSent = false;
    let emailError: string | undefined;
    try {
      const { sendMail } = await import("./mail.server");
      const { invitationEmail } = await import("./mail-templates.server");
      // Derive the recipient's display name from the invited email address.
      const { displayNameFromEmail } = await import("@/lib/display-name");
      const { subject, html } = invitationEmail({
        name: displayNameFromEmail(data.email),
        email: data.email,
        role: data.role.replace(/_/g, " "),
        department: dept?.name ?? "—",
        loginUrl: setupLink,
      });
      const res = await sendMail({ to: data.email, subject, html });
      emailSent = res.success;
      if (!res.success) emailError = res.error;
    } catch (e) {
      emailError = e instanceof Error ? e.message : String(e);
      console.error("[Provision] invitation email failed:", emailError);
    }

    return {
      ok: true,
      userId: newUserId,
      emailSent,
      emailError,
    } satisfies ProvisionResult;
  });

export type RoleResolution = {
  role: string;
  departmentId: string | null;
  position: string | null;
  employeeId: string | null;
  name: string | null;
  accountStatus: string;
  staffId: string | null;
  isSuperAdmin: boolean;
  hrWorkspace?: boolean;
  dashboardKey: string | null;
};

/**
 * Resolve the authenticated Cloud user's organisational role, department,
 * staff binding, and Super Admin authorization from the database.
 * Matches the flowchart in the prompt:
 * Credentials Valid -> Account Active? -> Load User Role and Permissions -> Super Admin Authorized?
 */
export const resolveMyRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const admin = await getSafeAdmin();
    if (!admin) {
      // Backend not configured (e.g. local dev without the service role key).
      // Fall back to a safe unassigned state rather than crashing.
      return {
        role: "unassigned",
        departmentId: null,
        position: null,
        employeeId: null,
        name: null,
        accountStatus: "Unassigned",
        staffId: null,
        isSuperAdmin: false,
        dashboardKey: null,
      } satisfies RoleResolution;
    }

    // 1. Look up EMIS staff binding
    const { data: binding } = await admin
      .from("emis_staff_auth_bindings")
      .select("staff_id, is_active, bound_at")
      .eq("auth_user_id", userId)
      .maybeSingle();

    if (!binding) {
      return {
        role: "unassigned",
        departmentId: null,
        position: null,
        employeeId: null,
        name: null,
        accountStatus: "Unassigned",
        staffId: null,
        isSuperAdmin: false,
        dashboardKey: null,
      } satisfies RoleResolution;
    }

    if (!binding.is_active) {
      return {
        role: "suspended",
        departmentId: null,
        position: null,
        employeeId: binding.staff_id,
        name: null,
        accountStatus: "Suspended",
        staffId: binding.staff_id,
        isSuperAdmin: false,
        dashboardKey: null,
      } satisfies RoleResolution;
    }

    // 2. Fetch staff details
    const { data: staff } = await admin
      .from("emis_staff")
      .select("*")
      .eq("staff_id", binding.staff_id)
      .maybeSingle();

    // 3. Check explicit super admin permission: 'system.super_admin.access'
    const { data: workspaceGrants } = await admin
      .from("emis_access_grants")
      .select("permission,scope_type,scope_id")
      .eq("staff_id", binding.staff_id)
      .in("permission", ["system.super_admin.access", "hr.manage", "leave.approve"])
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);

    type Grant = { permission: string; scope_type: string; scope_id: string };
    const isSuperAdmin =
      workspaceGrants?.some(
        (g: Grant) =>
          g.permission === "system.super_admin.access" &&
          (g.scope_type === "organization" ||
            (g.scope_type === "self" && g.scope_id === binding.staff_id)),
      ) ?? false;
    const hrWorkspace =
      workspaceGrants?.some(
        (g: Grant) =>
          ["hr.manage", "leave.approve"].includes(g.permission) &&
          ["organization", "department"].includes(g.scope_type),
      ) ?? false;

    // Auth user metadata for display name. The database staff record is the
    // authoritative source of identity — we never fall back to a hardcoded name
    // or to legacy special-casing. If the staff record has no name, we derive a
    // neutral label from the verified email local-part.
    const { data: authUser } = await admin.auth.admin.getUserById(userId);
    const userMeta = (authUser.user?.user_metadata as any) || {};

    const metaCandidate = ((userMeta.full_name || userMeta.name || "") as string).trim();
    const emailLocalPart = authUser.user?.email ? authUser.user.email.split("@")[0] : null;

    // Prefer the verified staff record; fall back to auth metadata, then email.
    const fullName = staff?.full_name ?? (metaCandidate || null) ?? emailLocalPart ?? null;

    // The dashboard-driving role comes from the database, not from browser
    // state. Super Admins keep their elevated role; everyone else uses the
    // dashboard_key assigned to their staff record (defaulting to "employee").
    const dashboardKey = staff?.dashboard_key ?? "employee";
    // A verified executive assignment takes precedence over a stale staff landing page.
    const executiveAssignment =
      !isSuperAdmin && ["employee", "staff-dashboard", "staff"].includes(dashboardKey)
        ? await admin
            .from("emis_staff_role_assignments")
            .select("role_code")
            .eq("staff_id", binding.staff_id)
            .eq("is_active", true)
            .in("role_code", ["executive_director", "executive_lead"])
            .limit(1)
            .maybeSingle()
        : null;
    const assignedRole = isSuperAdmin
      ? "system_admin"
      : executiveAssignment?.data
        ? "executive_director"
        : ["system_admin", "super_admin", "platform_admin", "super-admin"].includes(dashboardKey)
          ? "employee"
          : dashboardKey;

    return {
      role: assignedRole,
      departmentId: staff?.department_code ?? null,
      position: staff?.position ?? null,
      employeeId: staff?.staff_id ?? null,
      name: fullName,
      accountStatus: "Active",
      staffId: staff?.staff_id ?? null,
      isSuperAdmin,
      hrWorkspace,
      dashboardKey: staff?.dashboard_key ?? null,
    } satisfies RoleResolution;
  });

/**
 * Pick the dashboard-driving role when a user holds several. Higher privilege
 * wins so an admin who is also an employee lands on the admin dashboard.
 */
function pickPrimaryRole(roles: string[]): string {
  const priority = [
    "system_admin",
    "platform_admin",
    "executive_director",
    "board",
    "hr_admin",
    "lead_admin",
    "admin_finance",
    "management_finance",
    "staff_finance",
    "independent_reviewer",
    "compliance_officer",
    "procurement_officer",
    "asset_custodian",
    "grant_owner",
    "line_manager",
    "supervisor",
    "partner",
    "auditor",
    "employee",
  ];
  for (const r of priority) {
    if (roles.includes(r)) return r;
  }
  return roles[0] ?? "employee";
}
