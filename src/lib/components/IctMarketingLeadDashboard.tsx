import { useTaskSync } from "@/lib/use-task-sync";
/**
 * ICT & Marketing Lead Dashboard.
 *
 * Live EMIS records for the ICT & Marketing team: the active roster, team
 * workload and team tasks. Every figure is derived from emis_staff and
 * emis_staff_tasks — a failed query shows an error, never a misleading zero.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ListTodo, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SectionCard, StatCard, StatusBadge } from "./ui-primitives";
import { mapTaskRow, type LeadTask } from "./vlc-lead/types";
import type { IctViewId } from "./ict-marketing-apps";
import {
  DataTable,
  ErrorBanner,
  LeadHeader,
  LoadingPanel,
  errorMsg,
  fmtDate,
} from "./lead-dashboard-ui";

interface IctStaff {
  staff_id: string;
  full_name: string;
  position: string;
  department_code: string;
}

interface IctWorkspace {
  team: IctStaff[];
  tasks: LeadTask[];
}

const ICT_DEPT_CODES = ["EDU"];
const ICT_POSITION = /\bict\b|marketing|digital|website/i;
const STAGE_LABEL: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Completed",
};

function isIctStaff(s: { position: string | null; department_code: string | null }): boolean {
  if (ICT_DEPT_CODES.includes((s.department_code ?? "").toUpperCase())) return true;
  return ICT_POSITION.test(s.position ?? "");
}

function isOpenTask(t: LeadTask): boolean {
  return (t.progression as string) !== "done" && !t.completed_at;
}

function isOverdueTask(t: LeadTask, today: string): boolean {
  return isOpenTask(t) && !!t.due_date && String(t.due_date).slice(0, 10) < today;
}

async function loadIctWorkspace(): Promise<IctWorkspace> {
  const staffRes = await supabase
    .from("emis_staff")
    .select("staff_id, full_name, position, department_code")
    .eq("status", "active")
    .order("full_name");
  if (staffRes.error) throw staffRes.error;

  const team: IctStaff[] = (staffRes.data ?? [])
    .filter((s) => isIctStaff(s))
    .map((s) => ({
      staff_id: s.staff_id,
      full_name: s.full_name,
      position: s.position ?? "",
      department_code: s.department_code ?? "",
    }));

  const ids = team.map((m) => m.staff_id);
  if (ids.length === 0) return { team, tasks: [] };

  const taskRes = await (supabase as any)
    .from("emis_staff_tasks")
    .select("*")
    .in("staff_id", ids)
    .order("created_at", { ascending: false });
  if (taskRes.error) throw taskRes.error;

  return { team, tasks: ((taskRes.data ?? []) as any[]).map(mapTaskRow) };
}

function buildModel(d: IctWorkspace) {
  const today = new Date().toISOString().slice(0, 10);
  const nameById = new Map(d.team.map((m) => [m.staff_id, m.full_name] as const));
  const rank = (t: LeadTask) => (isOverdueTask(t, today) ? 0 : isOpenTask(t) ? 1 : 2);
  const tasks = [...d.tasks].sort((a, b) => rank(a) - rank(b));
  const rows = d.team.map((staff) => {
    const mine = d.tasks.filter((t) => (t.assigned_to_staff_id ?? t.staff_id) === staff.staff_id);
    return {
      staff,
      open: mine.filter(isOpenTask).length,
      overdue: mine.filter((t) => isOverdueTask(t, today)).length,
      done: mine.filter((t) => !isOpenTask(t)).length,
    };
  });
  return {
    today,
    nameById,
    tasks,
    rows,
    totals: {
      members: d.team.length,
      open: d.tasks.filter(isOpenTask).length,
      overdue: d.tasks.filter((t) => isOverdueTask(t, today)).length,
      done: d.tasks.filter((t) => !isOpenTask(t)).length,
    },
  };
}

type IctModel = ReturnType<typeof buildModel>;

export interface IctMarketingLeadDashboardProps {
  activeSection?: IctViewId;
}

export function IctMarketingLeadDashboard({ activeSection }: IctMarketingLeadDashboardProps = {}) {
  const view: IctViewId = activeSection ?? "overview";
  const [data, setData] = useState<IctWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await loadIctWorkspace());
    } catch (err) {
      setData(null);
      setError(errorMsg(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useTaskSync(load);

  const model = useMemo(() => (data ? buildModel(data) : null), [data]);
  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  if (loading) return <LoadingPanel label="Loading ICT & Marketing dashboard…" />;

  const header = (
    <LeadHeader
      title="ICT & Marketing Lead"
      description="Team roster, workload and tasks from live EMIS records"
      onRefresh={refresh}
      refreshing={refreshing}
    />
  );

  if (error || !model) {
    return (
      <div className="space-y-4">
        {header}
        <ErrorBanner error={error ?? "Unknown error"} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {header}
      {view === "overview" && <IctOverview model={model} />}
      {view === "team" && <IctTeam model={model} />}
      {view === "tasks" && <IctTasks model={model} />}
    </div>
  );
}

function IctOverview({ model }: { model: IctModel }) {
  const t = model.totals;
  const overdue = model.tasks.filter((task) => isOverdueTask(task, model.today)).slice(0, 10);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Team members"
          value={t.members}
          icon={Users}
          hint="Active ICT & Marketing staff"
        />
        <StatCard
          label="Open tasks"
          value={t.open}
          icon={ListTodo}
          tone="review"
          hint="To do or in progress"
        />
        <StatCard
          label="Overdue tasks"
          value={t.overdue}
          icon={AlertTriangle}
          tone={t.overdue > 0 ? "danger" : "neutral"}
          hint="Past their due date"
        />
        <StatCard
          label="Completed tasks"
          value={t.done}
          icon={CheckCircle2}
          tone="positive"
          hint="Marked completed"
        />
      </div>
      <SectionCard title="Overdue tasks" description="Open team tasks past their due date">
        <TaskTable
          tasks={overdue}
          model={model}
          empty="No overdue tasks — the team is on schedule."
        />
      </SectionCard>
    </div>
  );
}

function IctTeam({ model }: { model: IctModel }) {
  return (
    <SectionCard
      title="Team roster & workload"
      description="Open, overdue and completed tasks per member"
    >
      <DataTable
        empty="No active ICT & Marketing staff were found in the staff directory."
        headers={["Name", "Position", "Department", "Open", "Overdue", "Completed"]}
        rows={model.rows.map((r) => [
          <span className="font-medium text-foreground">{r.staff.full_name}</span>,
          r.staff.position || "—",
          r.staff.department_code || "—",
          r.open,
          <span className={r.overdue > 0 ? "font-bold text-destructive" : ""}>{r.overdue}</span>,
          r.done,
        ])}
      />
    </SectionCard>
  );
}

function IctTasks({ model }: { model: IctModel }) {
  return (
    <SectionCard title="Team tasks" description="Overdue first, then open, then completed">
      <TaskTable
        tasks={model.tasks}
        model={model}
        empty="No tasks have been assigned to the team yet."
      />
    </SectionCard>
  );
}

function TaskTable({ tasks, model, empty }: { tasks: LeadTask[]; model: IctModel; empty: string }) {
  return (
    <DataTable
      empty={empty}
      headers={["Task", "Assignee", "Due", "Priority", "Stage"]}
      rows={tasks.map((t) => {
        const assignee =
          model.nameById.get(t.assigned_to_staff_id ?? t.staff_id ?? "") ?? "Unassigned";
        const late = isOverdueTask(t, model.today);
        return [
          <span className="font-medium text-foreground">{t.title}</span>,
          assignee,
          <span className={late ? "font-semibold text-destructive" : ""}>
            {fmtDate(t.due_date)}
            {late ? " · overdue" : ""}
          </span>,
          String(t.priority ?? "—"),
          <StatusBadge status={STAGE_LABEL[t.progression as string] ?? String(t.progression)} />,
        ];
      })}
    />
  );
}
