import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface StaffAuthContext {
  userId: string;
  email: string;
  staffId: string;
  dashboardKey: string | null;
  departmentCode: string | null;
  roles: string[];
  permissions: string[];
}

export interface UntypedTableQuery {
  select: (cols: string) => UntypedTableQuery;
  insert: (vals: Record<string, unknown>) => UntypedTableQuery;
  update: (vals: Record<string, unknown>) => UntypedTableQuery;
  eq: (col: string, val: unknown) => UntypedTableQuery;
  order: (col: string, opts: { ascending: boolean }) => UntypedTableQuery;
  maybeSingle: () => Promise<{
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  }>;
  single: () => Promise<{
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  }>;
  then: PromiseLike<{
    data: Array<Record<string, unknown>> | null;
    error: { message: string } | null;
  }>["then"];
}

export async function getAdminDbClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as {
    from: (table: string) => UntypedTableQuery;
    auth: typeof supabaseAdmin.auth;
    rpc: (
      fn: string,
      params?: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
}

/**
 * Resolves the authenticated caller's active EMIS staff record, assigned roles,
 * and granted permissions using the server admin client.
 */
export async function resolveCallerStaffContext(userId: string): Promise<StaffAuthContext | null> {
  const admin = await getAdminDbClient();

  const [{ data: binding }, { data: authRes }] = await Promise.all([
    admin
      .from("emis_staff_auth_bindings")
      .select("staff_id, is_active")
      .eq("auth_user_id", userId)
      .eq("is_active", true)
      .maybeSingle(),
    admin.auth.admin.getUserById(userId),
  ]);

  if (!binding?.["staff_id"]) return null;
  const staffId = String(binding["staff_id"]);

  const [{ data: staff }, roleResult, grantResult] = await Promise.all([
    admin
      .from("emis_staff")
      .select("staff_id, dashboard_key, department_code, status")
      .eq("staff_id", staffId)
      .maybeSingle(),
    admin
      .from("emis_staff_role_assignments")
      .select("role_code, is_active")
      .eq("staff_id", staffId),
    admin
      .from("emis_access_grants")
      .select("permission, expires_at, scope_type")
      .eq("staff_id", staffId),
  ]);

  if (!staff || staff["status"] !== "active") {
    return null;
  }

  const roles = new Set<string>();
  const roleRows = (roleResult.data ?? []) as Array<{
    role_code?: string | null;
    is_active?: boolean | null;
  }>;
  for (const role of roleRows) {
    if (role.is_active !== true) continue;
    if (role.role_code) roles.add(role.role_code.toLowerCase());
  }

  const permissions = new Set<string>();
  const grantRows = (grantResult.data ?? []) as Array<{
    permission?: string | null;
    expires_at?: string | null;
    scope_type?: string | null;
  }>;
  for (const g of grantRows) {
    if (!g.permission || (g.expires_at && new Date(g.expires_at).getTime() <= Date.now())) continue;
    if (g.permission === "system.super_admin.access" && g.scope_type !== "organization") continue;
    permissions.add(g.permission);
  }

  return {
    userId,
    email: authRes?.user?.email ?? "",
    staffId,
    dashboardKey: typeof staff["dashboard_key"] === "string" ? staff["dashboard_key"] : null,
    departmentCode: typeof staff["department_code"] === "string" ? staff["department_code"] : null,
    roles: [...roles],
    permissions: [...permissions],
  };
}

export function isCallerSuperAdmin(ctx: StaffAuthContext | null): boolean {
  if (!ctx) return false;
  return (
    ctx.permissions.includes("system.super_admin.access") ||
    ctx.roles.includes("super_admin") ||
    ctx.roles.includes("system_admin") ||
    ctx.roles.includes("platform_admin")
  );
}

/**
 * Shared TanStack Start server middleware enforcing an active Super Admin session.
 */
export const requireSuperAdminMiddleware = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!isCallerSuperAdmin(staffCtx)) {
      throw new Error("Super Admin permission required.");
    }
    return next({ context: { adminUserId: context.userId } });
  });

/**
 * Shared TanStack Start server middleware enforcing an active, non-suspended staff binding.
 */
export const requireActiveStaffMiddleware = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) {
      throw new Error("Active staff account required.");
    }
    return next({ context: { staff: staffCtx } });
  });
