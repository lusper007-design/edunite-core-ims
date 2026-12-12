import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSuperAdminMiddleware } from "./server-guards";

/**
 * Super Admin Organization Management server functions.
 * Handles departments, positions, staff directory records, department enrollments,
 * staff roles, and dashboard assignments — everything the Super Admin needs to
 * build and manage an organization from scratch.
 */

export interface EmisDepartmentItem {
  code: string;
  name: string;
  description: string;
  status: "active" | "inactive" | "archived";
  leadStaffId: string | null;
  effectiveDate: string | null;
  staffCount?: number;
  activeStaffCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmisOrgRoleItem {
  roleId: string;
  roleName: string;
  description: string;
  departmentCode: string;
  departmentName?: string;
  permittedApps: string[];
  allowedActions: string[];
  dashboardKey: string | null;
  dashboardName: string | null;
  status: "active" | "inactive" | "archived";
  assignedStaffCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface OperationalDashboardOption {
  key: string;
  name: string;
  description: string;
  departmentCategory?: string;
}

export const OPERATIONAL_DASHBOARDS: OperationalDashboardOption[] = [
  {
    key: "executive-dashboard",
    name: "Executive Lead Dashboard",
    description:
      "Organizational oversight: receive departmental reports, assign executive tasks, monitor performance, and make executive decisions.",
    departmentCategory: "ADMIN",
  },
  {
    key: "emis-workflows",
    name: "EMIS Workflows & Task Dashboard",
    description:
      "General operational workflows, daily work items, task tracking, and evidence submission.",
  },
  {
    key: "executive_support",
    name: "Executive Support Dashboard",
    description:
      "Executive coordination, senior management reporting, and organizational oversight.",
    departmentCategory: "ADMIN",
  },
  {
    key: "operations_overview",
    name: "Operations Overview Dashboard",
    description:
      "Cross-departmental operations tracking, activity monitoring, and logistics coordination.",
    departmentCategory: "ADMIN",
  },
  {
    key: "finance_overview_review",
    name: "Finance Overview & Review",
    description: "Financial reconciliations, budget tracking, transaction auditing, and approvals.",
    departmentCategory: "FINANCE",
  },
  {
    key: "finance_processing",
    name: "Finance Processing Dashboard",
    description: "Payment vouchers, advance requests, receipts, and day-to-day transaction entry.",
    departmentCategory: "FINANCE",
  },
  {
    key: "hr-module",
    name: "Human Resources Management",
    description: "Employee records, leave administration, contract management, and HR reporting.",
    departmentCategory: "ADMIN",
  },
  {
    key: "procurement",
    name: "Procurement & Assets",
    description: "Purchase requisitions, vendor coordination, inventory tracking, and assets.",
    departmentCategory: "ENTERPRISE",
  },
  {
    key: "enterprise_overview",
    name: "Enterprise Operations",
    description:
      "Commercial operations, Afripads inventory, demand coordination, and product delivery.",
    departmentCategory: "ENTERPRISE",
  },
  {
    key: "farm_stew_national_overview",
    name: "FARM STEW Programmes",
    description: "Regional programme coordination, community training, and field activity logs.",
    departmentCategory: "FARM_STEW",
  },
  {
    key: "vlc_overview",
    name: "Virtual Learning Centre (VLC)",
    description: "Learner engagement, online course technical delivery, and translation.",
    departmentCategory: "VLC",
  },
  {
    key: "recruitment_ict_marketing_overview",
    name: "Edunite ICT & Marketing",
    description: "Candidate enrollment, ICT systems coordination, campaigns, and media design.",
    departmentCategory: "EDUNITE",
  },
  {
    key: "give_hope_operations",
    name: "Give-Hope Operations",
    description: "Community welfare operations, beneficiary support, and activity reporting.",
    departmentCategory: "GIVE_HOPE",
  },
];

export const PERMITTED_APPS_LIST = [
  {
    id: "workflows",
    label: "Workflows & Tasks",
    description: "View and execute assigned operational workflows",
  },
  {
    id: "hr",
    label: "Human Resources",
    description: "Access staff directory, contracts, and leave",
  },
  {
    id: "finance",
    label: "Finance & Accounts",
    description: "Review and process financial transactions",
  },
  {
    id: "procurement",
    label: "Procurement & Assets",
    description: "Manage procurement requests and organization assets",
  },
  {
    id: "governance",
    label: "Governance & Policies",
    description: "View corporate governance docs and policies",
  },
  {
    id: "audit",
    label: "Compliance & Auditing",
    description: "Review compliance reports and system audit events",
  },
];

export const ALLOWED_ACTIONS_LIST = [
  { id: "view", label: "View Records", description: "Read-only access to authorized records" },
  { id: "create", label: "Create Records", description: "Submit new requests and documents" },
  {
    id: "edit",
    label: "Edit Records",
    description: "Modify existing owned or departmental records",
  },
  {
    id: "approve",
    label: "Approve Transactions",
    description: "Sign off on authorized workflow requests",
  },
  { id: "export", label: "Export Data", description: "Generate reports and export data files" },
];

async function getAdmin() {
  const { getSafeAdmin } = await import("@/lib/safe-admin.server");
  return getSafeAdmin();
}

async function audit(
  supabaseAdmin: any,
  action: string,
  actorId: string,
  recordRef: string,
  recordType: string,
  details: string,
  metadata?: any,
) {
  try {
    await supabaseAdmin.from("emis_security_audit_logs").insert({
      action,
      actor_id: actorId,
      record_ref: recordRef,
      record_type: recordType,
      outcome: "SUCCESS",
      details,
      metadata,
    });
  } catch (err) {
    console.warn("[audit log failed]:", err);
  }
}

/* ------------------------------------------------------------------ */
/* 1. Departments                                                     */
/* ------------------------------------------------------------------ */

export const getEmisDepartmentsFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .handler(async () => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin)
      return { ok: false, error: "Cloud backend not configured.", departments: [] };

    const { data: deptRows, error } = await supabaseAdmin
      .from("emis_departments")
      .select("*")
      .order("name", { ascending: true });

    if (error) return { ok: false, error: error.message, departments: [] };

    // Fetch staff count per department
    const { data: staffRows } = await supabaseAdmin
      .from("emis_staff")
      .select("department_code, staff_id");

    // Fetch active bindings
    const { data: bindingRows } = await supabaseAdmin
      .from("emis_staff_auth_bindings")
      .select("staff_id, is_active")
      .eq("is_active", true);

    const activeStaffSet = new Set((bindingRows ?? []).map((b: any) => b.staff_id));

    const countMap = new Map<string, { total: number; active: number }>();
    for (const s of staffRows ?? []) {
      if (!s.department_code) continue;
      const current = countMap.get(s.department_code) ?? { total: 0, active: 0 };
      current.total += 1;
      if (activeStaffSet.has(s.staff_id)) current.active += 1;
      countMap.set(s.department_code, current);
    }

    const departments: EmisDepartmentItem[] = (deptRows ?? []).map((d: any) => ({
      code: d.code,
      name: d.name,
      description: d.description ?? "",
      status: d.status,
      leadStaffId: d.lead_staff_id ?? null,
      effectiveDate: d.effective_date ?? null,
      staffCount: countMap.get(d.code)?.total ?? 0,
      activeStaffCount: countMap.get(d.code)?.active ?? 0,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    }));

    return { ok: true, departments };
  });

export const saveDepartmentFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        code: z
          .string()
          .min(2, "Department code must be at least 2 characters")
          .max(40, "Department code must be at most 40 characters")
          .regex(
            /^[A-Z0-9_]+$/,
            "Code must contain only uppercase letters, numbers, and underscores (e.g. FINANCE, FARM_STEW)",
          ),
        name: z.string().min(2, "Department name must be at least 2 characters").max(120),
        description: z.string().max(2000).default(""),
        status: z.enum(["active", "inactive", "archived"]).default("active"),
        leadStaffId: z.string().nullable().optional(),
        effectiveDate: z.string().nullable().optional(),
        actorId: z.string().default("Super Admin"),
        isNew: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    let result: any;
    if (data.isNew) {
      // Check duplicate code
      const { data: existing } = await supabaseAdmin
        .from("emis_departments")
        .select("code")
        .eq("code", data.code)
        .maybeSingle();

      if (existing) {
        return { ok: false, error: `Department code ${data.code} already exists.` };
      }

      const { data: ins, error } = await supabaseAdmin
        .from("emis_departments")
        .insert({
          code: data.code,
          name: data.name,
          description: data.description,
          status: data.status,
          lead_staff_id: data.leadStaffId ?? null,
          effective_date: data.effectiveDate ?? null,
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      result = ins;
    } else {
      const { data: upd, error } = await supabaseAdmin
        .from("emis_departments")
        .update({
          name: data.name,
          description: data.description,
          status: data.status,
          lead_staff_id: data.leadStaffId ?? null,
          effective_date: data.effectiveDate ?? null,
        })
        .eq("code", data.code)
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      result = upd;
    }

    await audit(
      supabaseAdmin,
      data.isNew ? "DEPARTMENT_CREATED" : "DEPARTMENT_UPDATED",
      data.actorId,
      data.code,
      "DEPARTMENT",
      `${data.isNew ? "Created" : "Updated"} department ${data.name} (${data.code}). Status: ${data.status}.`,
    );

    return { ok: true, department: result };
  });

export const archiveDepartmentFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z.object({ code: z.string(), actorId: z.string().default("Super Admin") }).parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    const { count } = await supabaseAdmin
      .from("emis_staff")
      .select("*", { count: "exact", head: true })
      .eq("department_code", data.code);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot archive department ${data.code} because ${count} staff members are still enrolled. Please transfer them first.`,
      };
    }

    const { error } = await supabaseAdmin
      .from("emis_departments")
      .update({ status: "archived" })
      .eq("code", data.code);
    if (error) return { ok: false, error: error.message };

    await audit(
      supabaseAdmin,
      "DEPARTMENT_ARCHIVED",
      data.actorId,
      data.code,
      "DEPARTMENT",
      `Archived department ${data.code}.`,
    );
    return { ok: true };
  });

export const deleteDepartmentFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        code: z.string(),
        unenrollStaff: z.boolean().default(false),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // Check if staff are enrolled
    const { count } = await supabaseAdmin
      .from("emis_staff")
      .select("*", { count: "exact", head: true })
      .eq("department_code", data.code);

    if ((count ?? 0) > 0 && !data.unenrollStaff) {
      return {
        ok: false,
        error: `Cannot delete department ${data.code} because ${count} staff member(s) are still enrolled. Please transfer or un-enroll them first.`,
        hasStaff: true,
        staffCount: count,
      };
    }

    // 1. If unenrollStaff is true or staff exist, un-enroll them first
    if ((count ?? 0) > 0) {
      await supabaseAdmin
        .from("emis_staff")
        .update({
          department_code: null,
          department_name: null,
          dashboard_key: null,
          dashboard_name: null,
        })
        .eq("department_code", data.code);

      await supabaseAdmin
        .from("emis_staff_department_assignments")
        .delete()
        .eq("department_code", data.code);
    }

    // 2. Remove role assignments linked to this department
    await supabaseAdmin.from("emis_staff_role_assignments").delete().eq("scope_id", data.code);

    // 3. Delete organizational roles for this department
    await supabaseAdmin.from("emis_org_roles").delete().eq("department_code", data.code);

    // 4. Delete department record
    const { error } = await supabaseAdmin.from("emis_departments").delete().eq("code", data.code);

    if (error) return { ok: false, error: error.message };

    await audit(
      supabaseAdmin,
      "DEPARTMENT_DELETED",
      data.actorId,
      data.code,
      "DEPARTMENT",
      `Permanently deleted department ${data.code}.`,
    );

    return { ok: true, message: `Department ${data.code} deleted successfully.` };
  });

/* ------------------------------------------------------------------ */
/* 2. Staff Directory (Creation without automatic department)         */
/* ------------------------------------------------------------------ */

export const addStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        fullName: z.string().min(2, "Full name must be at least 2 characters").max(120),
        staffId: z.string().max(32).optional(),
        email: z.string().email("Valid email required").nullable().optional().or(z.literal("")),
        phone: z.string().max(30).nullable().optional(),
        position: z.string().max(120).default("Staff Member"),
        departmentCode: z.string().nullable().optional(),
        status: z.enum(["active", "inactive"]).default("active"),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // Auto-generate Staff ID if not provided
    let finalStaffId = data.staffId?.trim();
    if (!finalStaffId) {
      const { data: allStaff } = await supabaseAdmin.from("emis_staff").select("staff_id");

      let maxNumber = 0;
      for (const row of allStaff ?? []) {
        const match = (row.staff_id as string).match(/^(?:STF|D)-?(\d+)$/i);
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNumber) maxNumber = num;
        }
      }
      finalStaffId = `STF-${String(maxNumber + 1).padStart(3, "0")}`;
    }

    // Check duplicate staff_id
    const { data: idDup } = await supabaseAdmin
      .from("emis_staff")
      .select("staff_id")
      .eq("staff_id", finalStaffId)
      .maybeSingle();

    if (idDup) {
      return {
        ok: false,
        error: `Staff ID ${finalStaffId} is already in use. Please select a unique ID.`,
      };
    }

    // Check duplicate email if provided
    const cleanEmail =
      data.email && data.email.trim().length > 0 ? data.email.trim().toLowerCase() : null;
    if (cleanEmail) {
      const { data: emailDup } = await supabaseAdmin
        .from("emis_staff")
        .select("staff_id")
        .eq("email", cleanEmail)
        .maybeSingle();

      if (emailDup) {
        return {
          ok: false,
          error: `Email ${cleanEmail} is already assigned to staff record ${emailDup.staff_id}.`,
        };
      }
    }

    // Resolve optional department
    let targetDeptCode: string | null = null;
    let targetDeptName: string | null = null;
    if (data.departmentCode && data.departmentCode.trim()) {
      const { data: dept } = await supabaseAdmin
        .from("emis_departments")
        .select("code, name")
        .eq("code", data.departmentCode.trim())
        .maybeSingle();
      if (dept) {
        targetDeptCode = dept.code;
        targetDeptName = dept.name;
      }
    }

    // Insert staff record
    const { data: inserted, error } = await supabaseAdmin
      .from("emis_staff")
      .insert({
        staff_id: finalStaffId,
        full_name: data.fullName.trim(),
        position: data.position.trim(),
        email: cleanEmail,
        phone: data.phone?.trim() || null,
        department_code: targetDeptCode,
        department_name: targetDeptName,
        dashboard_key: null,
        dashboard_name: null,
        status: data.status,
      })
      .select()
      .single();

    if (error) return { ok: false, error: error.message };

    if (targetDeptCode) {
      await supabaseAdmin.from("emis_staff_department_assignments").insert({
        staff_id: finalStaffId,
        department_code: targetDeptCode,
        is_primary: true,
      });
    }

    await audit(
      supabaseAdmin,
      "STAFF_RECORD_CREATED",
      data.actorId,
      finalStaffId,
      "STAFF",
      `Registered staff record ${finalStaffId} (${data.fullName.trim()}) in central directory.${targetDeptCode ? ` Enrolled in ${targetDeptName} (${targetDeptCode}).` : ""}`,
    );

    return {
      ok: true,
      staffId: finalStaffId,
      departmentCode: targetDeptCode,
      message: targetDeptCode
        ? "Staff member registered and enrolled in department. Next: assign a role in that department."
        : "Staff member added successfully. You can now enroll them in a department.",
      staff: inserted,
    };
  });

export const deleteStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // 1. Fetch staff
    const { data: staff, error: fetchErr } = await supabaseAdmin
      .from("emis_staff")
      .select("*")
      .eq("staff_id", data.staffId)
      .maybeSingle();

    if (fetchErr || !staff) {
      return { ok: false, error: `Staff record ${data.staffId} not found.` };
    }

    // 2. Protect primary super admin
    const { data: adminGrants } = await supabaseAdmin
      .from("emis_access_grants")
      .select("staff_id")
      .eq("permission", "system.super_admin.access");

    const isSuperAdmin = (adminGrants ?? []).some((g: any) => g.staff_id === data.staffId);
    if (isSuperAdmin && (adminGrants ?? []).length <= 1) {
      return {
        ok: false,
        error: "Cannot delete the sole remaining Super Admin account in the system.",
      };
    }

    // 3. Clear department lead references
    await supabaseAdmin
      .from("emis_departments")
      .update({ lead_staff_id: null })
      .eq("lead_staff_id", data.staffId);

    // 4. Delete access grants
    await supabaseAdmin.from("emis_access_grants").delete().eq("staff_id", data.staffId);

    // 5. Delete role assignments
    await supabaseAdmin.from("emis_staff_role_assignments").delete().eq("staff_id", data.staffId);

    // 6. Delete department assignments
    await supabaseAdmin
      .from("emis_staff_department_assignments")
      .delete()
      .eq("staff_id", data.staffId);

    // 7. Delete invitations
    await supabaseAdmin.from("emis_invitations").delete().eq("staff_id", data.staffId);

    // 8. Delete auth account and binding
    const { data: binding } = await supabaseAdmin
      .from("emis_staff_auth_bindings")
      .select("auth_user_id")
      .eq("staff_id", data.staffId)
      .maybeSingle();

    if (binding?.auth_user_id) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(binding.auth_user_id);
      } catch (authErr) {
        console.warn("[deleteStaffFn] auth user deletion warning:", authErr);
      }
      await supabaseAdmin.from("emis_staff_auth_bindings").delete().eq("staff_id", data.staffId);
    }

    // 9. Delete staff directory entry
    const { error: delErr } = await supabaseAdmin
      .from("emis_staff")
      .delete()
      .eq("staff_id", data.staffId);

    if (delErr) {
      return { ok: false, error: delErr.message };
    }

    await audit(
      supabaseAdmin,
      "STAFF_RECORD_DELETED",
      data.actorId,
      data.staffId,
      "STAFF",
      `Deleted staff record ${staff.full_name} (${data.staffId}).`,
    );

    return {
      ok: true,
      message: `Staff member ${staff.full_name} (${data.staffId}) deleted successfully.`,
    };
  });

export const unenrollStaffFromDepartmentFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // Update staff row to clear dept & role/dashboard
    await supabaseAdmin
      .from("emis_staff")
      .update({
        department_code: null,
        department_name: null,
        dashboard_key: null,
        dashboard_name: null,
      })
      .eq("staff_id", data.staffId);

    // Delete department assignments
    await supabaseAdmin
      .from("emis_staff_department_assignments")
      .delete()
      .eq("staff_id", data.staffId);

    // Delete role assignments
    await supabaseAdmin.from("emis_staff_role_assignments").delete().eq("staff_id", data.staffId);

    await audit(
      supabaseAdmin,
      "STAFF_UNENROLLED",
      data.actorId,
      data.staffId,
      "STAFF",
      `Un-enrolled staff member ${data.staffId} from department.`,
    );

    return { ok: true, message: "Staff member un-enrolled from department." };
  });

export const updateStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        fullName: z.string().min(2).max(120).optional(),
        position: z.string().max(120).optional(),
        email: z.string().email().nullable().optional().or(z.literal("")),
        phone: z.string().max(30).nullable().optional(),
        status: z.enum(["active", "inactive"]).optional(),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    const payload: any = {};
    if (data.fullName !== undefined) payload.full_name = data.fullName.trim();
    if (data.position !== undefined) payload.position = data.position.trim();
    if (data.email !== undefined) {
      payload.email =
        data.email && data.email.trim().length > 0 ? data.email.trim().toLowerCase() : null;
    }
    if (data.phone !== undefined) payload.phone = data.phone?.trim() || null;
    if (data.status !== undefined) payload.status = data.status;

    if (Object.keys(payload).length === 0) return { ok: false, error: "No changes provided." };

    const { error } = await supabaseAdmin
      .from("emis_staff")
      .update(payload)
      .eq("staff_id", data.staffId);

    if (error) return { ok: false, error: error.message };

    await audit(
      supabaseAdmin,
      "STAFF_RECORD_UPDATED",
      data.actorId,
      data.staffId,
      "STAFF",
      `Updated staff record ${data.staffId}.`,
      payload,
    );

    return { ok: true, message: "Staff record updated successfully." };
  });

/* ------------------------------------------------------------------ */
/* 3. Department Enrollment & Transfers                               */
/* ------------------------------------------------------------------ */

export const enrollStaffInDepartmentFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        departmentCode: z.string(),
        effectiveDate: z.string().optional(),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // 1. Validate department exists and is active
    const { data: dept, error: deptErr } = await supabaseAdmin
      .from("emis_departments")
      .select("code, name, status")
      .eq("code", data.departmentCode)
      .single();

    if (deptErr || !dept) {
      return { ok: false, error: `Department ${data.departmentCode} not found.` };
    }

    // 2. Validate staff exists
    const { data: staff, error: staffErr } = await supabaseAdmin
      .from("emis_staff")
      .select("staff_id, full_name, department_code")
      .eq("staff_id", data.staffId)
      .single();

    if (staffErr || !staff) {
      return { ok: false, error: `Staff record ${data.staffId} not found.` };
    }

    const previousDept = staff.department_code;

    // 3. Mark previous department assignments as is_primary = false
    try {
      await supabaseAdmin
        .from("emis_staff_department_assignments")
        .update({ is_primary: false })
        .eq("staff_id", data.staffId);
    } catch {
      // Table might be initializing
    }

    // 4. Insert new primary assignment record to preserve history
    try {
      await supabaseAdmin.from("emis_staff_department_assignments").insert({
        staff_id: data.staffId,
        department_code: dept.code,
        effective_date: data.effectiveDate || new Date().toISOString().split("T")[0],
        is_primary: true,
        assigned_by: data.actorId,
      });
    } catch (err) {
      console.warn("[enrollStaffInDepartmentFn] history insert:", err);
    }

    // 5. Update staff record with new primary department
    const { error: updErr } = await supabaseAdmin
      .from("emis_staff")
      .update({
        department_code: dept.code,
        department_name: dept.name,
      })
      .eq("staff_id", data.staffId);

    if (updErr) return { ok: false, error: updErr.message };

    await audit(
      supabaseAdmin,
      previousDept ? "STAFF_DEPARTMENT_TRANSFERRED" : "STAFF_DEPARTMENT_ASSIGNED",
      data.actorId,
      data.staffId,
      "STAFF",
      previousDept
        ? `Transferred ${staff.full_name} (${data.staffId}) from ${previousDept} to ${dept.name} (${dept.code}).`
        : `Enrolled ${staff.full_name} (${data.staffId}) in department ${dept.name} (${dept.code}).`,
    );

    return {
      ok: true,
      message: "Staff member assigned to department successfully.",
      departmentCode: dept.code,
      departmentName: dept.name,
    };
  });

/* ------------------------------------------------------------------ */
/* 4. Staff Roles & Dashboard Configuration                           */
/* ------------------------------------------------------------------ */

export const getOrgRolesFn = createServerFn({ method: "GET" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d: { departmentCode?: string } | undefined) => d)
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured.", roles: [] };

    let query = supabaseAdmin
      .from("emis_org_roles")
      .select("*")
      .order("created_at", { ascending: false });

    if (data?.departmentCode) {
      query = query.eq("department_code", data.departmentCode);
    }

    const { data: roleRows, error } = await query;
    if (error) return { ok: false, error: error.message, roles: [] };

    // Fetch department names for display
    const { data: deptRows } = await supabaseAdmin.from("emis_departments").select("code, name");
    const deptNameMap = new Map((deptRows ?? []).map((d: any) => [d.code, d.name]));

    // Fetch role assignment counts
    const { data: assignRows } = await supabaseAdmin
      .from("emis_staff_role_assignments")
      .select("org_role_id, role_code");

    const assignCountMap = new Map<string, number>();
    for (const a of assignRows ?? []) {
      if (a.org_role_id) {
        assignCountMap.set(a.org_role_id, (assignCountMap.get(a.org_role_id) ?? 0) + 1);
      }
    }

    const roles: EmisOrgRoleItem[] = (roleRows ?? []).map((r: any) => ({
      roleId: r.role_id,
      roleName: r.role_name,
      description: r.description ?? "",
      departmentCode: r.department_code,
      departmentName: deptNameMap.get(r.department_code) ?? r.department_code,
      permittedApps: r.permitted_apps ?? [],
      allowedActions: r.allowed_actions ?? [],
      dashboardKey: r.dashboard_key ?? null,
      dashboardName: r.dashboard_name ?? null,
      status: r.status,
      assignedStaffCount: assignCountMap.get(r.role_id) ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return { ok: true, roles };
  });

export const saveOrgRoleFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        roleId: z.string().optional(),
        roleName: z.string().min(2, "Role name must be at least 2 characters").max(100),
        description: z.string().max(1000).default(""),
        departmentCode: z.string().min(1, "Associated department is required"),
        permittedApps: z.array(z.string()).default([]),
        allowedActions: z.array(z.string()).default([]),
        dashboardKey: z.string().nullable().optional(),
        dashboardName: z.string().nullable().optional(),
        status: z.enum(["active", "inactive", "archived"]).default("active"),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // Resolve dashboard display name if dashboardKey is selected
    let finalDashName = data.dashboardName ?? null;
    if (data.dashboardKey && !finalDashName) {
      const match = OPERATIONAL_DASHBOARDS.find((d) => d.key === data.dashboardKey);
      finalDashName = match?.name ?? data.dashboardKey;
    }

    const payload: any = {
      role_name: data.roleName.trim(),
      description: data.description.trim(),
      department_code: data.departmentCode,
      permitted_apps: data.permittedApps,
      allowed_actions: data.allowedActions,
      dashboard_key: data.dashboardKey || null,
      dashboard_name: finalDashName,
      status: data.status,
      updated_at: new Date().toISOString(),
    };

    let result: any;
    if (data.roleId) {
      const { data: upd, error } = await supabaseAdmin
        .from("emis_org_roles")
        .update(payload)
        .eq("role_id", data.roleId)
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      result = upd;
    } else {
      payload.created_by = data.actorId;
      const { data: ins, error } = await supabaseAdmin
        .from("emis_org_roles")
        .insert(payload)
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      result = ins;
    }

    await audit(
      supabaseAdmin,
      data.roleId ? "ORG_ROLE_UPDATED" : "ORG_ROLE_CREATED",
      data.actorId,
      result.role_id,
      "ROLE",
      `${data.roleId ? "Updated" : "Created"} organizational role ${data.roleName} in department ${data.departmentCode}. Dashboard: ${finalDashName || "None"}.`,
    );

    return { ok: true, role: result, message: "Staff role saved successfully." };
  });

export const assignRoleToStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) =>
    z
      .object({
        staffId: z.string(),
        roleId: z.string(),
        actorId: z.string().default("Super Admin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    // 1. Fetch staff
    const { data: staff, error: staffErr } = await supabaseAdmin
      .from("emis_staff")
      .select("staff_id, full_name, department_code")
      .eq("staff_id", data.staffId)
      .single();

    if (staffErr || !staff) {
      return { ok: false, error: `Staff record ${data.staffId} not found.` };
    }

    if (!staff.department_code) {
      return {
        ok: false,
        error: "Staff member must be enrolled in a department before assigning a role.",
      };
    }

    // 2. Fetch role
    const { data: role, error: roleErr } = await supabaseAdmin
      .from("emis_org_roles")
      .select("*")
      .eq("role_id", data.roleId)
      .single();

    if (roleErr || !role) {
      return { ok: false, error: "Staff role not found." };
    }

    // 3. Verify staff department matches role department
    if (staff.department_code !== role.department_code) {
      return {
        ok: false,
        error: `Role "${role.role_name}" belongs to department ${role.department_code}, but staff member is enrolled in ${staff.department_code}.`,
      };
    }

    // 4. Update staff dashboard configuration
    const { error: updErr } = await supabaseAdmin
      .from("emis_staff")
      .update({
        dashboard_key: role.dashboard_key,
        dashboard_name: role.dashboard_name,
      })
      .eq("staff_id", data.staffId);

    if (updErr) return { ok: false, error: updErr.message };

    // 5. Update or insert into emis_staff_role_assignments
    const roleCode =
      role.dashboard_key || `role_${role.role_name.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;

    // Remove existing role assignments for this staff
    const { error: removeError } = await supabaseAdmin
      .from("emis_staff_role_assignments")
      .delete()
      .eq("staff_id", data.staffId);
    if (removeError)
      return {
        ok: false,
        error: "The previous role could not be removed. Check the staff role before retrying.",
      };

    const { error: assignErr } = await supabaseAdmin.from("emis_staff_role_assignments").insert({
      staff_id: data.staffId,
      role_code: roleCode,
      role_label: role.role_name,
      scope_type: "department",
      scope_id: role.department_code,
      org_role_id: role.role_id,
    });

    if (assignErr) {
      console.warn("[assignRoleToStaffFn] assignment insert error:", assignErr);
      return {
        ok: false,
        error:
          "The dashboard was updated but the role was not saved. Reassign the role before this staff member uses team tasks.",
      };
    }

    await audit(
      supabaseAdmin,
      "STAFF_ROLE_ASSIGNED",
      data.actorId,
      data.staffId,
      "STAFF",
      `Assigned role "${role.role_name}" to ${staff.full_name} (${data.staffId}). Dashboard: ${role.dashboard_name || "None"}.`,
    );

    return {
      ok: true,
      message: `Assigned role "${role.role_name}" successfully.`,
      dashboardConfigured: Boolean(role.dashboard_key),
    };
  });

/* ------------------------------------------------------------------ */
/* 5. Pre-flight Validation for Staff Invitations                      */
/* ------------------------------------------------------------------ */

export const validateStaffForInvitationFn = createServerFn({ method: "POST" })
  .middleware([requireSuperAdminMiddleware])
  .validator((d) => z.object({ staffId: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const supabaseAdmin = await getAdmin();
    if (!supabaseAdmin) return { ok: false, error: "Cloud backend not configured." };

    const { data: staff, error: staffErr } = await supabaseAdmin
      .from("emis_staff")
      .select("*")
      .eq("staff_id", data.staffId)
      .single();

    if (staffErr || !staff) {
      return { ok: false, canInvite: false, error: "Staff directory record does not exist." };
    }

    // 1. Department assignment check
    if (!staff.department_code) {
      return {
        ok: true,
        canInvite: false,
        error:
          "Staff member must be enrolled in an active department before an invitation can be sent.",
      };
    }

    // 2. Role / Dashboard check — auto-resolve a default dashboard based on
    //    position + department instead of blocking the invitation.
    let effectiveDashboardKey = staff.dashboard_key;
    let effectiveDashboardName = staff.dashboard_name;
    if (!effectiveDashboardKey) {
      const { resolveDashboardForStaff } = await import("@/lib/dashboard-resolver.server");
      const resolved = resolveDashboardForStaff({
        position: staff.position,
        departmentCode: staff.department_code,
        staffId: staff.staff_id,
      });
      effectiveDashboardKey = resolved.dashboardKey;
      effectiveDashboardName = resolved.dashboardName;
      await supabaseAdmin
        .from("emis_staff")
        .update({ dashboard_key: effectiveDashboardKey, dashboard_name: effectiveDashboardName })
        .eq("staff_id", data.staffId);
      await supabaseAdmin.from("emis_security_audit_logs").insert({
        action: "DASHBOARD_AUTO_RESOLVED",
        actor_id: "system",
        record_ref: data.staffId,
        record_type: "STAFF",
        outcome: "SUCCESS",
        details: `Auto-assigned dashboard "${effectiveDashboardName}" (${effectiveDashboardKey}) to ${staff.full_name} (${data.staffId}) during invitation validation.`,
      });
    }

    // 3. Email check
    if (!staff.email || !staff.email.includes("@")) {
      return {
        ok: true,
        canInvite: false,
        error: "Staff member does not have a valid email address on file.",
      };
    }

    // 4. Active account check
    const { data: binding } = await supabaseAdmin
      .from("emis_staff_auth_bindings")
      .select("auth_user_id, is_active")
      .eq("staff_id", data.staffId)
      .maybeSingle();

    if (binding && binding.auth_user_id) {
      // Check whether this staff member has actually accepted an invitation
      const { data: inv } = await (supabaseAdmin as any)
        .from("emis_invitations")
        .select("activation_status, delivery_status")
        .eq("staff_id", data.staffId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const [{ data: saGrant }, { data: saRole }] = await Promise.all([
        supabaseAdmin
          .from("emis_access_grants")
          .select("grant_id")
          .eq("staff_id", data.staffId)
          .eq("permission", "system.super_admin.access")
          .maybeSingle(),
        supabaseAdmin
          .from("emis_staff_role_assignments")
          .select("role_code")
          .eq("staff_id", data.staffId)
          .eq("role_code", "super_admin")
          .maybeSingle(),
      ]);
      const isSuperAdmin =
        staff.dashboard_key === "superadmin" || Boolean(saGrant) || Boolean(saRole);

      // Only block invitation if the account is an active Super Admin or if their invitation has already been accepted
      if (
        (isSuperAdmin ||
          inv?.activation_status === "active" ||
          inv?.activation_status === "accepted") &&
        binding.is_active
      ) {
        return {
          ok: true,
          canInvite: false,
          error: `This staff member already has an active account (${binding.is_active ? "Active" : "Suspended"}).`,
        };
      }
    }

    // 5. Look up assigned role name
    const { data: roleAssign } = await supabaseAdmin
      .from("emis_staff_role_assignments")
      .select("role_label")
      .eq("staff_id", data.staffId)
      .maybeSingle();

    return {
      ok: true,
      canInvite: true,
      summary: {
        staffId: staff.staff_id,
        fullName: staff.full_name,
        email: staff.email,
        departmentCode: staff.department_code,
        departmentName: staff.department_name,
        roleName: roleAssign?.role_label || staff.position || "Staff Member",
        dashboardKey: effectiveDashboardKey,
        dashboardName: effectiveDashboardName,
      },
    };
  });
