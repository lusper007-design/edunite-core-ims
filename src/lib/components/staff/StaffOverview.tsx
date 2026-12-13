import { useTaskSync } from "@/lib/use-task-sync";
/**
 * StaffOverview — personal overview for the Regular Staff Dashboard.
 *
 * Shows: name, department, role, pending tasks, recent attendance,
 * reports awaiting review, upcoming deadlines, and quick links.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../../ims-context";
import { displayNameFromEmail } from "../../display-name";
import {
  CalendarClock,
  CheckSquare,
  FileText,
  TrendingUp,
  ArrowRight,
  ClipboardList,
} from "lucide-react";
import type { StaffTab } from "./StaffDashboard";
import { StatusPieChart } from "../ui/DataCharts";

interface OverviewData {
  pendingTasks: number;
  recentAttendance: { date: string; status: string }[];
  reportsPending: number;
  sowDrafts: number;
  hrFormsAwaiting: number;
  taskStatus: {
    notStarted: number;
    inProgress: number;
    inReview: number;
    done: number;
  };
}

interface StaffProfile {
  staff_id: string;
  full_name: string;
  position: string | null;
  department_name: string | null;
}

export function StaffOverview({ onNavigate }: { onNavigate: (t: StaffTab) => void }) {
  const { currentUser } = useIMS();
  // Resolve real text staff_id from auth binding, not the auth UUID
  const [staffId, setStaffId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: authData } = await supabase.auth.getUser();
      const authUid = authData.user?.id;
      if (!authUid || !active) return;
      const { data: binding } = await supabase
        .from("emis_staff_auth_bindings")
        .select("staff_id")
        .eq("auth_user_id", authUid)
        .eq("is_active", true)
        .maybeSingle();
      if (active && binding?.staff_id) setStaffId(binding.staff_id as string);
    })();
    return () => {
      active = false;
    };
  }, []);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [data, setData] = useState<OverviewData>({
    pendingTasks: 0,
    recentAttendance: [],
    reportsPending: 0,
    sowDrafts: 0,
    hrFormsAwaiting: 0,
    taskStatus: { notStarted: 0, inProgress: 0, inReview: 0, done: 0 },
  });
  const [loading, setLoading] = useState(true);

  // Resolve the authoritative authenticated email so the greeting always
  // reflects the signed-in account (e.g. lusungu@... -> "Lusungu").
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const email = data.user?.email ?? null;
      if (email) setAuthEmail(email);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email ?? null;
      if (email) setAuthEmail(email);
      else setAuthEmail(null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Prefer the verified official staff name; fall back to the email-derived
  // display name (e.g. "Lusungu") so the greeting is never blank or stale.
  const displayName =
    profile?.full_name?.trim() ||
    (authEmail ? displayNameFromEmail(authEmail) : currentUser.name) ||
    "there";

  useEffect(() => {
    if (!staffId) {
      setLoadingProfile(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await supabase
          .from("emis_staff")
          .select("staff_id, full_name, position, department_name")
          .eq("staff_id", staffId)
          .maybeSingle();
        if (!active) return;
        setProfile(
          res.data
            ? (res.data as unknown as {
                staff_id: string;
                full_name: string;
                position: string | null;
                department_name: string | null;
              })
            : null,
        );
      } catch {
        if (active) setProfile(null);
      } finally {
        if (active) setLoadingProfile(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [staffId]);

  const [revision, setRevision] = useState(0);
  useTaskSync(() => setRevision((n) => n + 1));
  useEffect(() => {
    if (!staffId) return;
    let active = true;
    (async () => {
      try {
        const [att, sow, opr, tasksRes, execActRes, hrWsRes] = await Promise.all([
          supabase
            .from("emis_attendance_records")
            .select("attendance_date, source_note")
            .eq("staff_id", staffId)
            .order("attendance_date", { ascending: false })
            .limit(5),
          supabase
            .from("emis_scope_of_work")
            .select("id")
            .eq("staff_id", staffId)
            .in("status", ["draft", "returned"]),
          supabase
            .from("emis_operational_reports")
            .select("id")
            .eq("author_staff_id", staffId)
            .in("status", ["draft", "changes_requested"]),
          (supabase as any)
            .from("emis_staff_tasks")
            .select("progression")
            .or(`staff_id.eq.${staffId},assigned_to_staff_id.eq.${staffId}`),
          supabase
            .from("emis_executive_actions")
            .select("id", { count: "exact", head: true })
            .eq("assigned_to_staff_id", staffId)
            .in("status", ["pending", "in_progress"]),
          // HR forms published to this staff member's department + their own
          // responses, so we can count forms still awaiting a response.
          (supabase.rpc as any)("emis_hr_workspace"),
        ]);
        if (!active) return;
        const staffTasks = (tasksRes?.data ?? []) as Array<{ progression?: string }>;
        const taskStatus = {
          notStarted: staffTasks.filter((t) => !t.progression || t.progression === "todo").length,
          inProgress: staffTasks.filter((t) => t.progression === "in_progress").length,
          inReview: staffTasks.filter((t) => t.progression === "pending_review").length,
          done: staffTasks.filter((t) => t.progression === "done").length,
        };
        const pendingCount =
          staffTasks.filter((t) => t.progression !== "done").length + (execActRes?.count ?? 0);

        // HR forms awaiting response = forms in my dept without a submitted response.
        const hrWs = hrWsRes?.data as any;
        const hrForms: any[] = hrWs?.forms ?? [];
        const hrResponses: any[] = hrWs?.responses ?? [];
        const respondedFormIds = new Set(hrResponses.map((r) => r.form_id));
        const hrFormsAwaiting = hrForms.filter((f) => !respondedFormIds.has(f.id)).length;

        setData({
          pendingTasks: pendingCount,
          recentAttendance: (att.data || []).map((r) => ({
            date: (r as { attendance_date: string }).attendance_date,
            status: "submitted",
          })),
          reportsPending: opr.data?.length ?? 0,
          sowDrafts: sow.data?.length ?? 0,
          hrFormsAwaiting,
          taskStatus,
        });
      } catch {
        // graceful fallback
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [staffId, revision]);

  const cards = [
    {
      label: "Pending Tasks",
      value: data.pendingTasks,
      icon: CheckSquare,
      color: "bg-brand text-white",
      tab: "my-tasks" as StaffTab,
    },
    {
      label: "Reports in Progress",
      value: data.reportsPending,
      icon: FileText,
      color: "bg-brand-cyan text-white",
      tab: "reports" as StaffTab,
    },
    {
      label: "HR forms to complete",
      value: data.hrFormsAwaiting,
      icon: ClipboardList,
      color: "bg-indigo-500 text-white",
      tab: "reports" as StaffTab,
    },
    {
      label: "Work plans to finish",
      value: data.sowDrafts,
      icon: TrendingUp,
      color: "bg-brand-green text-white",
      tab: "scope-of-work" as StaffTab,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Greeting — verified staff name, or email-derived display name */}
      <div className="emis-welcome">
        {loadingProfile ? (
          <h2 className="text-xl font-extrabold text-foreground">Loading your profile…</h2>
        ) : (
          <>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Staff workspace
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {displayName}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {profile?.position || "Staff"}
              {profile?.department_name ? ` · ${profile.department_name}` : ""}
              {profile?.staff_id ? ` · ${profile.staff_id}` : ""}
            </p>
          </>
        )}
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <button
            key={c.label}
            onClick={() => onNavigate(c.tab)}
            className="min-w-0 rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:shadow-sm transition-all group"
          >
            <div
              className={`float-right ml-1 w-8 h-8 rounded-lg ${c.color} flex items-center justify-center mb-2`}
            >
              <c.icon className="w-5 h-5" />
            </div>
            <p className="text-3xl tabular-nums font-extrabold text-foreground">
              {loading ? "—" : c.value}
            </p>
            <p className="clear-both pt-1 text-sm font-semibold text-muted-foreground">{c.label}</p>
          </button>
        ))}
      </div>

      {/* Quick actions */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <QuickAction
          icon={CalendarClock}
          label="Submit Attendance"
          desc="Sign and send your daily attendance to HR"
          onClick={() => onNavigate("attendance")}
        />
        <QuickAction
          icon={FileText}
          label="File a Report"
          desc="Submit an operational report to your Lead"
          onClick={() => onNavigate("reports")}
        />
        <QuickAction
          icon={CheckSquare}
          label="View My Tasks"
          desc="Check and update your assigned tasks"
          onClick={() => onNavigate("my-tasks")}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StatusPieChart
          title="My Task Status"
          subtitle="Tasks assigned to you by stage"
          emptyMessage="No tasks assigned yet."
          data={[
            { name: "To Do", value: data.taskStatus.notStarted, color: "#64748b" },
            { name: "In Progress", value: data.taskStatus.inProgress, color: "#2696C2" },
            { name: "Pending Review", value: data.taskStatus.inReview, color: "#EA751B" },
            { name: "Completed", value: data.taskStatus.done, color: "#008A65" },
          ]}
        />

        {/* Recent attendance */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">Recent Attendance</h3>
            <button
              onClick={() => onNavigate("attendance")}
              className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {data.recentAttendance.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-3">
              No attendance submitted yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {data.recentAttendance.map((a, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-1.5 border-b border-border/30 last:border-0"
                >
                  <span className="text-sm text-foreground">
                    {new Date(a.date).toLocaleDateString("en-GB", {
                      timeZone: "Africa/Blantyre",
                    })}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
                    {a.status ? a.status.charAt(0).toUpperCase() + a.status.slice(1) : "Submitted"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  desc,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="min-w-0 rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:shadow-sm transition-all group"
    >
      <Icon className="w-5 h-5 text-brand mb-2 group-hover:scale-110 transition-transform" />
      <p className="text-sm font-semibold text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
    </button>
  );
}
