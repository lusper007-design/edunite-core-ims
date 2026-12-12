import {
  LayoutGrid,
  ClipboardCheck,
  Briefcase,
  ListTodo,
  FileText,
  CalendarDays,
  MessagesSquare,
} from "lucide-react";
import type { StaffTab } from "./staff/StaffDashboard";

export interface StaffAppItem {
  id: StaffTab;
  label: string;
  icon: typeof LayoutGrid;
  // Specific vibrant rounded colors matching the visual reference (image.png):
  // Overview: Teal (#008A65 or #007F86)
  // Attendance: Bright Blue (#2696C2 or vibrant cyan/blue)
  // Scope of Work & Plans: Purple / Magenta (#9333ea / #BE3797)
  // My Tasks: Vibrant Orange (#ea580c / #EA751B)
  // Reports & Submissions: Red / Rose (#e11d48 / #f43f5e)
  // Leave & HR Requests: Vibrant Emerald / Green (#10b981 / #008A65)
  iconBg: string;
  tabKey: StaffTab;
}

export const STAFF_APPS: StaffAppItem[] = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutGrid,
    iconBg: "bg-[#008A65] text-white",
    tabKey: "overview",
  },
  {
    id: "attendance",
    label: "Attendance",
    icon: ClipboardCheck,
    iconBg: "bg-[#2563eb] text-white",
    tabKey: "attendance",
  },
  {
    id: "scope-of-work",
    label: "Work Plans",
    icon: Briefcase,
    iconBg: "bg-[#9333ea] text-white",
    tabKey: "scope-of-work",
  },
  {
    id: "my-tasks",
    label: "My Tasks",
    icon: ListTodo,
    iconBg: "bg-[#ea580c] text-white",
    tabKey: "my-tasks",
  },
  {
    id: "reports",
    label: "Reports & Submissions",
    icon: FileText,
    iconBg: "bg-[#e11d48] text-white",
    tabKey: "reports",
  },
  {
    id: "leave",
    label: "Leave & HR Requests",
    icon: CalendarDays,
    iconBg: "bg-[#10b981] text-white",
    tabKey: "leave",
  },
  {
    id: "messages",
    tabKey: "messages",
    label: "Messages",
    icon: MessagesSquare,
    iconBg: "bg-indigo-600 text-white",
  },
];
