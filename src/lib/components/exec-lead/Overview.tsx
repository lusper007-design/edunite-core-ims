/**
 * Executive Overview — five clickable statistics.
 */
import {
  Building2,
  ClipboardCheck,
  CheckCircle2,
  ListTodo,
  AlertTriangle,
  Wallet,
} from "lucide-react";
import type { Section } from "./execShared";

export function Overview({
  deptCount,
  pendingCount,
  reviewedCount,
  openTaskCount,
  overdueCount,
  financePendingCount = 0,
  onNavigate,
}: {
  deptCount: number;
  pendingCount: number;
  reviewedCount: number;
  openTaskCount: number;
  overdueCount: number;
  financePendingCount?: number;
  onNavigate: (s: Section) => void;
}) {
  const cards = [
    {
      label: "Departments",
      value: deptCount,
      icon: Building2,
      tone: "text-[#2696C2]",
      ring: "hover:border-[#2696C2]",
      target: "leads" as Section,
      hint: "Configured departments & leads",
    },
    {
      label: "Awaiting Review",
      value: pendingCount,
      icon: ClipboardCheck,
      tone: "text-[#EA751B]",
      ring: "hover:border-[#EA751B]",
      target: "pending-reviews" as Section,
      hint: "Reports pending your review",
    },
    {
      label: "Reviewed",
      value: reviewedCount,
      icon: CheckCircle2,
      tone: "text-[#008A65]",
      ring: "hover:border-[#008A65]",
      target: "reviewed-reports" as Section,
      hint: "Reports you have reviewed",
    },
    {
      label: "Open Tasks",
      value: openTaskCount,
      icon: ListTodo,
      tone: "text-[#007F86]",
      ring: "hover:border-[#007F86]",
      target: "tasks" as Section,
      hint: "Tasks assigned to leads",
    },
    {
      label: "Overdue",
      value: overdueCount,
      icon: AlertTriangle,
      tone: "text-[#E11D48]",
      ring: "hover:border-[#E11D48]",
      target: "overdue-tasks" as Section,
      hint: "Overdue tasks with no report",
    },
    {
      label: "Finance Reviews",
      value: financePendingCount,
      icon: Wallet,
      tone: "text-[#7C3AED]",
      ring: "hover:border-[#7C3AED]",
      target: "finance-requisitions" as Section,
      hint: "Requisitions forwarded for your decision",
    },
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
      {cards.map((c) => (
        <button
          key={c.label}
          onClick={() => onNavigate(c.target)}
          className={`text-left p-4 rounded-xl border border-border bg-card shadow-sm transition-all hover:border-primary ${c.ring}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-muted-foreground">
              {c.label}
            </span>
            <c.icon className={`w-5 h-5 ${c.tone}`} />
          </div>
          <div className={`text-3xl font-black mt-2 ${c.tone}`}>{c.value}</div>
          <p className="text-[11px] text-muted-foreground mt-1">{c.hint}</p>
        </button>
      ))}
    </div>
  );
}
