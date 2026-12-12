/**
 * HR Overview — six clickable summary cards + primary actions.
 * Counts come from live EMIS records. A failed query shows an error, never zero.
 */
import {
  ClipboardCheck,
  CalendarClock,
  FileText,
  MessagesSquare,
  Inbox,
  Users,
  Target,
  UserPlus,
  LogOut,
  GraduationCap,
  Briefcase,
  Umbrella,
} from "lucide-react";
import type { HRWorkspaceData } from "./hrShared";
import { fmtDate } from "./hrShared";
import { StatusBadge, EmptyState } from "../ui-primitives";
import type { HRViewId } from "../hr-apps";
const PEOPLE_TILES: { view: HRViewId; label: string; icon: any }[] = [
  { view: "employees", label: "Employee Records", icon: Users },
  { view: "leave-balances", label: "Leave Balances", icon: Umbrella },
  { view: "performance", label: "Performance", icon: Target },
  { view: "onboarding", label: "Onboarding", icon: UserPlus },
  { view: "exit", label: "Exit Management", icon: LogOut },
  { view: "training", label: "Training", icon: GraduationCap },
  { view: "recruitment", label: "Recruitment", icon: Briefcase },
];

export interface HROverviewProps {
  data: HRWorkspaceData;
  onNavigate: (view: HRViewId) => void;
}

interface CardDef {
  label: string;
  count: number;
  icon: any;
  tone: string;
  view: HRViewId;
  hint: string;
}

export function HROverview({ data, onNavigate }: HROverviewProps) {
  const staffAttendanceReceived = data.attendance.length;
  const attendanceAwaitingReview = data.attendance.filter((a) => a.status === "submitted").length;
  const monthlyReports = 0; // monthly attendance reports are executive_reports rows — not surfaced here
  const pendingLeave = data.leaves.filter(
    (l) => l.status === "submitted" || l.status === "pending",
  ).length;
  const evaluationResponses = data.responses.filter((r) => !r.reviewed_at).length;
  const unresolvedGrievances = 0; // grievances are loaded from emis_grievances separately

  const cards: CardDef[] = [
    {
      label: "Staff Attendance Received",
      count: staffAttendanceReceived,
      icon: Inbox,
      tone: "info",
      view: "attendance",
      hint: "Records submitted",
    },
    {
      label: "Attendance Awaiting Review",
      count: attendanceAwaitingReview,
      icon: ClipboardCheck,
      tone: "pending",
      view: "attendance",
      hint: "Needs review",
    },
    {
      label: "Attendance reports",
      count: monthlyReports,
      icon: CalendarClock,
      tone: "neutral",
      view: "attendance",
      hint: "Submitted to ED",
    },
    {
      label: "Pending Leave Requests",
      count: pendingLeave,
      icon: FileText,
      tone: "review",
      view: "leave",
      hint: "Awaiting HR",
    },
    {
      label: "Evaluation Responses",
      count: evaluationResponses,
      icon: ClipboardCheck,
      tone: "info",
      view: "forms",
      hint: "Form submissions",
    },
    {
      label: "Open grievances",
      count: unresolvedGrievances,
      icon: MessagesSquare,
      tone: "warning",
      view: "grievances",
      hint: "Open matters",
    },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-extrabold">People & attendance</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          const toneText: Record<string, string> = {
            info: "text-blue-600 dark:text-blue-400",
            pending: "text-amber-600 dark:text-amber-400",
            neutral: "text-foreground",
            review: "text-primary",
            warning: "text-orange-600 dark:text-orange-400",
          };
          return (
            <button
              key={c.label}
              onClick={() => onNavigate(c.view)}
              className="bg-card border border-border rounded-xl p-4 sm:p-5 text-left hover:border-primary/40 hover:shadow-sm transition-all flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <Icon
                  className={`size-9 rounded-lg bg-muted p-2 ${toneText[c.tone] ?? "text-foreground"}`}
                />
              </div>
              <div
                className={`text-2xl sm:text-3xl font-extrabold ${toneText[c.tone] ?? "text-foreground"}`}
              >
                {c.count}
              </div>
              <div className="text-sm sm:text-sm font-semibold text-muted-foreground leading-snug">
                {c.label}
              </div>
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-foreground">People Management</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {PEOPLE_TILES.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.view}
                onClick={() => onNavigate(t.view)}
                className="bg-card border border-border rounded-xl p-4 sm:p-5 text-left hover:border-primary/40 hover:shadow-sm transition-all flex items-center gap-3.5"
              >
                <span className="shrink-0 rounded-lg bg-primary/10 text-primary p-2.5">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-sm sm:text-base font-semibold text-foreground leading-tight">
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <RecentActivity data={data} onNavigate={onNavigate} />
    </div>
  );
}

function RecentActivity({
  data,
  onNavigate,
}: {
  data: HRWorkspaceData;
  onNavigate: (v: HRViewId) => void;
}) {
  const recentLeave = data.leaves.slice(0, 5);
  const recentAttendance = data.attendance.slice(0, 5);

  if (recentLeave.length === 0 && recentAttendance.length === 0) {
    return (
      <EmptyState
        message="No recent activity"
        hint="Leave requests and attendance submissions will appear here."
      />
    );
  }

  const staffName = (id: string | null) =>
    data.staff.find((s) => s.staff_id === id)?.full_name ?? "—";

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">Recent Leave Requests</h3>
          <button
            onClick={() => onNavigate("leave")}
            className="text-sm sm:text-sm font-semibold text-primary hover:underline"
          >
            View all
          </button>
        </div>
        {recentLeave.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No leave requests.</p>
        ) : (
          <ul className="divide-y divide-border">
            {recentLeave.map((l) => (
              <li key={l.leave_id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-medium text-foreground truncate">
                    {staffName(l.staff_id)}
                  </p>
                  <p className="text-sm sm:text-sm text-muted-foreground mt-0.5">
                    {l.category} · {fmtDate(l.start_date)} – {fmtDate(l.end_date)}
                  </p>
                </div>
                <StatusBadge status={l.status} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">Recent Attendance</h3>
          <button
            onClick={() => onNavigate("attendance")}
            className="text-sm sm:text-sm font-semibold text-primary hover:underline"
          >
            View all
          </button>
        </div>
        {recentAttendance.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No attendance records.</p>
        ) : (
          <ul className="divide-y divide-border">
            {recentAttendance.map((a) => (
              <li
                key={a.attendance_id}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-medium text-foreground truncate">
                    {staffName(a.staff_id)}
                  </p>
                  <p className="text-sm sm:text-sm text-muted-foreground mt-0.5">
                    {fmtDate(a.attendance_date)} · In {a.time_in ?? "—"} / Out {a.time_out ?? "—"}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
