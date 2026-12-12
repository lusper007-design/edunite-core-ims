/**
 * VlcPerformance — programme performance overview for the VLC department.
 *
 * Displays planned, completed and delayed activities, outstanding
 * deliverables, per-programme progress, and departmental implementation
 * performance. Cross-department links to Finance (budget) and MEAL
 * (indicators) are shown where connected.
 */
import { useMemo } from "react";
import { SectionCard, StatCard, StatusBadge } from "../../ui-primitives";
import { fmtDate } from "../vlcShared";
import {
  labelOf,
  ACTIVITY_STATUSES,
  DELIVERABLE_STATUSES,
  isActivityDelayed,
  pct,
  type VlcProgrammeWorkspace,
} from "./vlcProgrammeData";
import { DataTable, ProgressBar } from "./vlcProgrammeUi";
import { CheckCircle2, Clock, AlertCircle, ListTodo, Package, TrendingUp } from "lucide-react";

export function VlcPerformance({ ws }: { ws: VlcProgrammeWorkspace }) {
  const stats = useMemo(() => {
    const acts = ws.activities.filter((a) => a.status !== "cancelled");
    const planned = acts.filter((a) => a.status === "planned").length;
    const inProgress = acts.filter((a) => a.status === "in_progress").length;
    const completed = acts.filter((a) => a.status === "completed").length;
    const delayed = acts.filter(isActivityDelayed).length;
    const outstandingDeliverables = ws.deliverables.filter(
      (d) => d.status === "pending" || d.status === "submitted",
    ).length;
    const avgProgress = acts.length
      ? Math.round(acts.reduce((s, a) => s + a.progress, 0) / acts.length)
      : 0;
    return {
      planned,
      inProgress,
      completed,
      delayed,
      outstandingDeliverables,
      avgProgress,
      total: acts.length,
    };
  }, [ws.activities, ws.deliverables]);

  const perProgramme = useMemo(() => {
    return ws.programmes.map((p) => {
      const acts = ws.activities.filter((a) => a.programme_id === p.id && a.status !== "cancelled");
      const done = acts.filter((a) => a.status === "completed").length;
      const delayed = acts.filter(isActivityDelayed).length;
      const avg = acts.length
        ? Math.round(acts.reduce((s, a) => s + a.progress, 0) / acts.length)
        : 0;
      const delivs = ws.deliverables.filter((d) => d.programme_id === p.id);
      const delivVerified = delivs.filter((d) => d.status === "verified").length;
      return {
        programme: p,
        total: acts.length,
        done,
        delayed,
        avg,
        delivTotal: delivs.length,
        delivVerified,
      };
    });
  }, [ws.programmes, ws.activities, ws.deliverables]);

  const delayedActivities = useMemo(
    () => ws.activities.filter((a) => isActivityDelayed(a) && a.status !== "cancelled"),
    [ws.activities],
  );

  const outstandingDeliverables = useMemo(
    () => ws.deliverables.filter((d) => d.status === "pending" || d.status === "submitted"),
    [ws.deliverables],
  );

  const programmeName = (id: string | null) => ws.programmes.find((p) => p.id === id)?.title ?? "—";
  const financeRefs = new Set(
    [...ws.programmes, ...ws.activities]
      .map((item) => item.finance_reference)
      .filter((ref): ref is string => !!ref),
  );
  const mealRefs = new Set(
    [...ws.programmes, ...ws.activities]
      .map((item) => item.meal_reference)
      .filter((ref): ref is string => !!ref),
  );
  const linkedFinance = ws.finance?.filter((item) => financeRefs.has(item.reference)) ?? null;
  const linkedMeal = ws.meal?.filter((item) => mealRefs.has(item.code)) ?? null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-foreground">Programme Performance</h2>
        <p className="text-sm text-muted-foreground">
          Planned, completed and delayed activities, outstanding deliverables, and departmental
          implementation progress.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          label="Planned"
          value={stats.planned}
          icon={ListTodo}
          tone="info"
          hint="Not yet started"
        />
        <StatCard
          label="In progress"
          value={stats.inProgress}
          icon={Clock}
          tone="pending"
          hint="Under implementation"
        />
        <StatCard
          label="Completed"
          value={stats.completed}
          icon={CheckCircle2}
          tone="positive"
          hint="Verified by lead"
        />
        <StatCard
          label="Delayed"
          value={stats.delayed}
          icon={AlertCircle}
          tone={stats.delayed ? "danger" : "positive"}
          hint="Past deadline"
        />
        <StatCard
          label="Outstanding deliverables"
          value={stats.outstandingDeliverables}
          icon={Package}
          tone={stats.outstandingDeliverables ? "pending" : "positive"}
          hint="Pending or submitted"
        />
        <StatCard
          label="Avg. progress"
          value={`${stats.avgProgress}%`}
          icon={TrendingUp}
          tone="review"
          hint={`Across ${stats.total} activities`}
        />
      </div>

      <SectionCard
        title="Programme progress"
        description="Per-programme activity completion and deliverable verification."
      >
        {perProgramme.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No programmes or projects yet.
          </p>
        ) : (
          <DataTable
            headers={[
              "Programme",
              "Activities",
              "Completed",
              "Delayed",
              "Deliverables",
              "Progress",
            ]}
            empty="No programmes."
            rows={perProgramme.map((pp) => [
              <div className="min-w-[180px]">
                <div className="font-semibold text-foreground">{pp.programme.title}</div>
                <div className="font-mono text-xs text-muted-foreground">
                  {pp.programme.reference}
                </div>
              </div>,
              String(pp.total),
              String(pp.done),
              <span className={pp.delayed > 0 ? "font-semibold text-destructive" : ""}>
                {pp.delayed}
              </span>,
              pp.delivTotal > 0 ? `${pp.delivVerified}/${pp.delivTotal} verified` : "—",
              <div className="min-w-[120px]">
                <ProgressBar value={pp.avg} />
              </div>,
            ])}
          />
        )}
      </SectionCard>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title={`Delayed activities (${delayedActivities.length})`}>
          {delayedActivities.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No delayed activities. 🎉
            </p>
          ) : (
            <DataTable
              headers={["Reference", "Activity", "Responsible", "Due", "Status"]}
              empty="No delayed activities."
              rows={delayedActivities.map((a) => [
                <span className="font-mono text-xs whitespace-nowrap">{a.reference}</span>,
                <div className="min-w-[160px]">
                  <div className="font-semibold text-foreground">{a.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {programmeName(a.programme_id)}
                  </div>
                </div>,
                a.responsible_name ?? "—",
                fmtDate(a.due_date),
                <StatusBadge status={labelOf(ACTIVITY_STATUSES, a.status)} />,
              ])}
            />
          )}
        </SectionCard>

        <SectionCard title={`Outstanding deliverables (${outstandingDeliverables.length})`}>
          {outstandingDeliverables.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              All deliverables verified.
            </p>
          ) : (
            <DataTable
              headers={["Reference", "Deliverable", "Owner", "Due", "Status"]}
              empty="No outstanding deliverables."
              rows={outstandingDeliverables.map((d) => [
                <span className="font-mono text-xs whitespace-nowrap">{d.reference}</span>,
                <div className="min-w-[160px]">
                  <div className="font-semibold text-foreground">{d.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {programmeName(d.programme_id)}
                  </div>
                </div>,
                d.owner_name ?? "—",
                fmtDate(d.due_date),
                <StatusBadge status={labelOf(DELIVERABLE_STATUSES, d.status)} />,
              ])}
            />
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Cross-department reporting"
        description="Programme activities connected to Finance for budget tracking and MEAL for indicator monitoring."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-2">Finance links</h3>
            {linkedFinance === null ? (
              <p className="text-xs text-muted-foreground">Finance requisitions unavailable.</p>
            ) : linkedFinance.length === 0 ? (
              <p className="text-xs text-muted-foreground">No finance requisitions linked.</p>
            ) : (
              <DataTable
                headers={["Reference", "Title", "Amount", "Status"]}
                empty="No finance records."
                rows={linkedFinance
                  .slice(0, 10)
                  .map((f) => [
                    <span className="font-mono text-xs">{f.reference}</span>,
                    f.title ?? "—",
                    f.amount != null ? `${f.currency ?? ""} ${f.amount.toLocaleString()}` : "—",
                    f.status ?? "—",
                  ])}
              />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-2">MEAL indicator links</h3>
            {linkedMeal === null ? (
              <p className="text-xs text-muted-foreground">MEAL indicators unavailable.</p>
            ) : linkedMeal.length === 0 ? (
              <p className="text-xs text-muted-foreground">No MEAL indicators linked.</p>
            ) : (
              <DataTable
                headers={["Code", "Indicator", "Target", "Actual", "Achievement"]}
                empty="No MEAL records."
                rows={linkedMeal
                  .slice(0, 10)
                  .map((m) => [
                    <span className="font-mono text-xs">{m.code}</span>,
                    m.name,
                    m.target != null ? String(m.target) : "—",
                    m.actual != null ? String(m.actual) : "—",
                    pct(m.actual ?? 0, m.target ?? 0) != null
                      ? `${pct(m.actual ?? 0, m.target ?? 0)}%`
                      : "—",
                  ])}
              />
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
