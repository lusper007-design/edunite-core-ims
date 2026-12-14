import type { SuperAdminOverviewStats, SuperAdminStaffItem } from "@/lib/superadmin.functions";

export type SuperAdminTab =
  | "overview"
  | "users"
  | "departments"
  | "rbac"
  | "invitations"
  | "audit"
  | "settings"
  | "workflows"
  | "maintenance"
  | "jira";

export interface SuperAdminState {
  stats: SuperAdminOverviewStats | null;
  staffList: SuperAdminStaffItem[];
  auditLogs: any[];
  accessGrants: any[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
}

export interface EmisOrgRoleItem {
  roleId: string;
  roleName: string;
  description: string;
  departmentCode: string;
  departmentName?: string | null;
  dashboardKey?: string | null;
  dashboardName?: string | null;
  status: string;
  permittedApps?: string[];
  allowedActions?: string[];
  staffCount?: number;
  createdAt?: string;
}

export type { SuperAdminStaffItem };
