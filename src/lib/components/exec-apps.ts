import {
  LayoutDashboard,
  Users,
  FileText,
  ClipboardCheck,
  CheckCircle2,
  ListTodo,
  AlertTriangle,
  Gavel,
  BarChart3,
} from "lucide-react";
import type { LauncherModule } from "./Navigation";

export type ExecutiveViewId =
  | "overview"
  | "leads"
  | "lead-reports"
  | "pending-reviews"
  | "reviewed-reports"
  | "tasks"
  | "overdue-tasks"
  | "decisions"
  | "performance";

/**
 * Executive Director Applications catalogue for the Application Launcher.
 * 1. Department Leads
 * 2. Department Lead Reports
 * 3. Pending Review Reports
 * 4. Reviewed Reports
 * 5. Task Assignment
 * 6. Overdue Tasks Assigned to Leads (No Report)
 * 7. Executive Decisions (lifecycle, verification, follow-up)
 * 8. Organisational Performance (consolidated management overview)
 *
 * The Overview is the landing page (shown above the launcher), not a tile.
 */
export const EXEC_APPS: LauncherModule[] = [
  {
    id: "exec-overview",
    label: "Overview",
    icon: LayoutDashboard,
    tile: "bg-[#008A65] text-white hover:bg-[#007555]",
  },
  {
    id: "exec-approvals",
    label: "Leave approvals",
    icon: ClipboardCheck,
    tile: "bg-teal-700 text-white",
  },
  {
    id: "exec-finance-requisitions",
    label: "Finance reviews",
    icon: ClipboardCheck,
    tile: "bg-indigo-700 text-white",
  },
  {
    id: "exec-leads",
    label: "Department Leads",
    icon: Users,
    tile: "bg-[#2696C2] text-white hover:bg-[#1f7ca1]",
  },
  {
    id: "exec-lead-reports",
    label: "Department Lead Reports",
    icon: FileText,
    tile: "bg-[#BE3797] text-white hover:bg-[#a22f81]",
  },
  {
    id: "exec-pending-reviews",
    label: "Pending Review Reports",
    icon: ClipboardCheck,
    tile: "bg-[#EA751B] text-white hover:bg-[#c96213]",
  },
  {
    id: "exec-reviewed-reports",
    label: "Reviewed Reports",
    icon: CheckCircle2,
    tile: "bg-[#008A65] text-white hover:bg-[#007555]",
  },
  {
    id: "exec-tasks",
    label: "Task Assignment",
    icon: ListTodo,
    tile: "bg-[#007F86] text-white hover:bg-[#00696f]",
  },
  {
    id: "exec-overdue-tasks",
    label: "Overdue Tasks",
    icon: AlertTriangle,
    tile: "bg-[#E11D48] text-white hover:bg-[#be123c]",
  },
  {
    id: "exec-decisions",
    label: "Executive Decisions",
    icon: Gavel,
    tile: "bg-[#5B4BC4] text-white hover:bg-[#4a3ca8]",
  },
  {
    id: "exec-performance",
    label: "Organisational Performance",
    icon: BarChart3,
    tile: "bg-[#0E7490] text-white hover:bg-[#0b5d75]",
  },
];

/** Overview tile shown as the first launcher entry (landing view). */
export const EXEC_OVERVIEW_APP: LauncherModule = {
  id: "exec-overview",
  label: "Overview",
  icon: LayoutDashboard,
  tile: "bg-[#008A65] text-white hover:bg-[#007555]",
};
