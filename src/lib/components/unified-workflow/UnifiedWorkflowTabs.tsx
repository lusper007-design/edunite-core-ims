import { HistoryView } from "@/lib/components/HistoryView";
// UnifiedWorkflow tabs — Requests, Approval Inbox, Tasks, Activity History,
// Reports and Connections. Each department retains control of its own
// responsibilities; these views surface the consolidated organisational
// workflow across HR, Finance, Procurement, Programme, MEAL, Staff,
// Executive and Regional field activities.
import { useEffect, useMemo, useState } from "react";
import {
  Inbox as InboxIcon,
  ListTodo,
  ClipboardList,
  History as HistoryIcon,
  Network,
  Plus,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  XCircle,
  AlertTriangle,
  Clock,
} from "lucide-react";
import {
  StatusBadge,
  StatCard,
  SectionCard,
  Field,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  InfoCallout,
  RefChip,
} from "../ui-primitives";
import { supabase } from "@/integrations/supabase/client";
import { useUnifiedWorkflow } from "./useUnifiedWorkflow";
import { RequestDetail } from "./RequestDetail";
import {
  LIFECYCLE,
  REQUEST_CATEGORIES,
  PRIORITIES,
  classifyInbox,
  isOverdue,
  nextStatuses,
  type WorkflowRequest,
} from "./unifiedWorkflowTypes";
import { Modal, inputCls, formatDate, deptName, PriorityBadge } from "./uwfUi";

function NewRequestForm({
  wf,
  onDone,
}: {
  wf: ReturnType<typeof useUnifiedWorkflow>;
  onDone: () => void;
}) {
  const [form, setForm] = useState({
    originating_department_code: wf.current.departmentCode ?? "",
    receiving_department_code: "",
    requesting_employee: wf.current.fullName,
    request_category: "General",
    assigned_reviewer: "",
    responsible_officer: "",
    priority: "Normal",
    title: "",
    description: "",
    due_date: "",
    required_completion_date: "",
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.originating_department_code || !form.receiving_department_code || !form.title.trim())
      return;
    if (form.receiving_department_code === form.originating_department_code) return;
    setBusy(true);
    const created = await wf.createRequest({
      originating_department_code: form.originating_department_code,
      receiving_department_code: form.receiving_department_code,
      requesting_employee: form.requesting_employee,
      request_category: form.request_category,
      assigned_reviewer: form.assigned_reviewer || null,
      responsible_officer: form.responsible_officer || null,
      priority: form.priority,
      title: form.title,
      description: form.description,
      due_date: form.due_date || null,
      required_completion_date: form.required_completion_date || null,
    });
    setBusy(false);
    if (created) onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Requesting Department" required>
          <select
            className={inputCls}
            value={form.originating_department_code}
            onChange={(e) =>
              setForm((f) => ({ ...f, originating_department_code: e.target.value }))
            }
            required
          >
            <option value="">Select…</option>
            {wf.departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assigned Department" required>
          <select
            className={inputCls}
            value={form.receiving_department_code}
            onChange={(e) => setForm((f) => ({ ...f, receiving_department_code: e.target.value }))}
            required
          >
            <option value="">Select…</option>
            {wf.departments
              .filter((d) => d.code !== form.originating_department_code)
              .map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name} ({d.code})
                </option>
              ))}
          </select>
        </Field>
        <Field label="Requesting Employee">
          <input
            className={inputCls}
            value={form.requesting_employee}
            onChange={(e) => setForm((f) => ({ ...f, requesting_employee: e.target.value }))}
            placeholder="Name of requester"
          />
        </Field>
        <Field label="Assigned Reviewer">
          <select
            className={inputCls}
            value={form.assigned_reviewer}
            onChange={(e) => setForm((f) => ({ ...f, assigned_reviewer: e.target.value }))}
          >
            <option value="">Select a receiving department staff member</option>
            {wf.staff
              .filter((s) => s.department_code === form.receiving_department_code)
              .map((s) => (
                <option key={s.staff_id} value={s.staff_id}>
                  {s.full_name} ({s.position})
                </option>
              ))}
          </select>
        </Field>
        <Field label="Request Category">
          <select
            className={inputCls}
            value={form.request_category}
            onChange={(e) => setForm((f) => ({ ...f, request_category: e.target.value }))}
          >
            {REQUEST_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select
            className={inputCls}
            value={form.priority}
            onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title" required>
          <input
            className={inputCls}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
            placeholder="Brief request title"
          />
        </Field>
        <Field label="Responsible Officer">
          <input
            className={inputCls}
            value={form.responsible_officer}
            onChange={(e) => setForm((f) => ({ ...f, responsible_officer: e.target.value }))}
            placeholder="Owning officer"
          />
        </Field>
        <Field label="Due Date">
          <input
            type="date"
            className={inputCls}
            value={form.due_date}
            onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
          />
        </Field>
        <Field label="Required Completion Date">
          <input
            type="date"
            className={inputCls}
            value={form.required_completion_date}
            onChange={(e) => setForm((f) => ({ ...f, required_completion_date: e.target.value }))}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description">
            <textarea
              className={inputCls}
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What is needed and why"
            />
          </Field>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <RotateCcw className="hidden" />
        <XCircle className="hidden" />
        <CheckCircle2 className="hidden" />
        <Network className="hidden" />
        <HistoryIcon className="hidden" />
        <Clock className="hidden" />
        <ListTodo className="hidden" />
        <ArrowRight className="hidden" />
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? "Submitting…" : "Submit Request"}
        </PrimaryButton>
      </div>
    </form>
  );
}

function RequestsTab({
  wf,
  onOpen,
}: {
  wf: ReturnType<typeof useUnifiedWorkflow>;
  onOpen: (r: WorkflowRequest) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return wf.requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (catFilter !== "all" && r.request_category !== catFilter) return false;
      if (!query) return true;
      return (
        r.reference.toLowerCase().includes(query) ||
        r.title.toLowerCase().includes(query) ||
        (r.requesting_employee ?? "").toLowerCase().includes(query)
      );
    });
  }, [wf.requests, q, statusFilter, catFilter]);

  const statusOptions = [
    ...LIFECYCLE,
    "Rejected",
    "Cancelled",
    "Assigned",
    "Approved by Executive Director",
    "Forwarded to Executive Director",
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputCls} max-w-xs`}
            placeholder="Search requests…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className={inputCls}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className={inputCls}
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="all">All categories</option>
            {REQUEST_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <PrimaryButton size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus className="w-4 h-4" /> New Request
        </PrimaryButton>
      </div>

      {showForm && (
        <SectionCard title="New Organisational Request" icon={Plus}>
          <NewRequestForm wf={wf} onDone={() => setShowForm(false)} />
        </SectionCard>
      )}

      {rows.length === 0 ? (
        <EmptyState
          message="No requests match the current filters."
          hint="Create a request to begin a workflow."
        />
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/40 text-xs uppercase font-bold text-muted-foreground">
                <tr>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Request</th>
                  <th className="py-2.5 px-3">From → To</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Due</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => {
                  const od = isOverdue(r.required_completion_date ?? r.due_date, r.completed_at);
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-muted/20 cursor-pointer"
                      onClick={() => onOpen(r)}
                    >
                      <td className="py-2.5 px-3">
                        <RefChip>{r.reference}</RefChip>
                        {r.original_reference && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            ↳ {r.original_reference}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-foreground">{r.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.requesting_employee ?? "—"}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <div className="font-medium text-foreground">
                          {deptName(r.originating_department_code, wf.departments)}
                        </div>
                        <div className="text-muted-foreground flex items-center gap-1">
                          <ArrowRight className="w-3 h-3" />{" "}
                          {deptName(r.receiving_department_code, wf.departments)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-muted-foreground">
                        {r.request_category ?? "—"}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {od ? (
                          <span className="text-amber-600 font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />{" "}
                            {formatDate(r.required_completion_date ?? r.due_date)}
                          </span>
                        ) : (
                          formatDate(r.required_completion_date ?? r.due_date)
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function InboxTab({
  wf,
  onOpen,
}: {
  wf: ReturnType<typeof useUnifiedWorkflow>;
  onOpen: (r: WorkflowRequest) => void;
}) {
  const buckets = useMemo(
    () => classifyInbox(wf.requests, wf.tasks, wf.current.departmentCode ?? undefined),
    [wf.requests, wf.tasks, wf.current.departmentCode],
  );

  const renderList = (label: string, items: WorkflowRequest[]) => (
    <SectionCard title={label} description={`${items.length} item(s)`}>
      {items.length === 0 ? (
        <EmptyState message={`No ${label.toLowerCase()} right now.`} />
      ) : (
        <div className="divide-y divide-border">
          {items.map((r) => (
            <button
              key={r.id}
              onClick={() => onOpen(r)}
              className="w-full text-left py-2.5 flex items-center gap-3 hover:bg-muted/20 px-2 -mx-2 rounded"
            >
              <RefChip>{r.reference}</RefChip>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{r.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  {deptName(r.originating_department_code, wf.departments)} →{" "}
                  {deptName(r.receiving_department_code, wf.departments)}
                </p>
              </div>
              <StatusBadge status={r.status} />
            </button>
          ))}
        </div>
      )}
    </SectionCard>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          label="Approvals"
          value={buckets.pendingApprovals.length}
          icon={CheckCircle2}
          tone="positive"
        />
        <StatCard
          label="Reviews"
          value={buckets.pendingReviews.length}
          icon={InboxIcon}
          tone="review"
        />
        <StatCard
          label="Returned"
          value={buckets.returned.length}
          icon={RotateCcw}
          tone="warning"
        />
        <StatCard
          label="Overdue"
          value={buckets.overdue.length}
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="Awaiting Verification"
          value={buckets.awaitingVerification.length}
          icon={ClipboardList}
          tone="pending"
        />
        <StatCard
          label="Open Tasks"
          value={buckets.assignedActions.length}
          icon={ListTodo}
          tone="info"
        />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        {renderList("Pending Approvals", buckets.pendingApprovals)}
        {renderList("Pending Reviews", buckets.pendingReviews)}
        {renderList("Returned Submissions", buckets.returned)}
        {renderList("Overdue Requests", buckets.overdue)}
        {renderList("Awaiting Verification", buckets.awaitingVerification)}
        <SectionCard
          title="Assigned Actions"
          description={`${buckets.assignedActions.length} open task(s)`}
        >
          {buckets.assignedActions.length === 0 ? (
            <EmptyState message="No open tasks assigned to you." />
          ) : (
            <div className="divide-y divide-border">
              {buckets.assignedActions.map((t) => {
                const req = wf.requests.find((r) => r.id === t.request_id);
                return (
                  <button
                    key={t.id}
                    onClick={() => req && onOpen(req)}
                    className="w-full text-left py-2.5 flex items-center gap-3 hover:bg-muted/20 px-2 -mx-2 rounded"
                  >
                    <ListTodo className="w-4 h-4 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{t.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.responsible_employee ?? "Unassigned"} · {t.progress}% · Due{" "}
                        {formatDate(t.deadline)}
                      </p>
                    </div>
                    <StatusBadge status={t.status} />
                  </button>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

function TasksTab({ wf }: { wf: ReturnType<typeof useUnifiedWorkflow> }) {
  const [filter, setFilter] = useState("all");
  const rows = wf.tasks.filter((t) => filter === "all" || t.status === filter);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {["all", "Pending", "In Progress", "Completed", "Verified", "Closed"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${filter === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
          >
            {s === "all" ? "All" : s}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState
          message="No tasks in this view."
          hint="Tasks are created from approved requests."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {rows.map((t) => {
            const req = wf.requests.find((r) => r.id === t.request_id);
            return (
              <SectionCard key={t.id} title={t.title} description={req ? req.reference : ""}>
                <div className="space-y-2 text-sm">
                  <p className="text-muted-foreground">{t.description || "—"}</p>
                  <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                    <span>👤 {t.responsible_employee ?? "Unassigned"}</span>
                    <span>📁 {deptName(t.department_code, wf.departments)}</span>
                    <span>⏰ {formatDate(t.deadline)}</span>
                    <PriorityBadge priority={t.priority} />
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="h-2 rounded bg-muted overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${t.progress}%` }} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <SecondaryButton
                      size="sm"
                      onClick={() =>
                        wf.updateTask(t.id, {
                          progress: Math.min(100, t.progress + 25),
                          status: t.progress + 25 >= 100 ? "Completed" : "In Progress",
                        })
                      }
                    >
                      +25%
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      onClick={() => wf.updateTask(t.id, { progress: 100, status: "Completed" })}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                    </SecondaryButton>
                    {t.status === "Completed" && (
                      <PrimaryButton
                        size="sm"
                        onClick={() => wf.updateTask(t.id, { status: "Verified" })}
                      >
                        Verify
                      </PrimaryButton>
                    )}
                  </div>
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HistoryTab({
  wf,
  onOpen,
}: {
  wf: ReturnType<typeof useUnifiedWorkflow>;
  onOpen: (r: WorkflowRequest) => void;
}) {
  const reqMap = useMemo(() => new Map(wf.requests.map((r) => [r.id, r])), [wf.requests]);
  return (
    <SectionCard
      title="Central Activity History"
      description="Chronological log of all workflow activities"
    >
      {wf.history.length === 0 ? (
        <EmptyState message="No workflow activity recorded yet." />
      ) : (
        <HistoryView section="activity" rows={wf.history} entry={(r) => String(r.id)}>
          {(visible) => (
            <ol className="space-y-2">
              {visible.map((h) => {
                const r = reqMap.get(h.request_id);
                return (
                  <li
                    key={h.id}
                    className="flex gap-3 py-2 border-b border-border/60 last:border-0"
                  >
                    <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-sm font-medium text-foreground">
                          {h.action}
                          {h.to_status && (
                            <>
                              {` · `}
                              <span className="text-muted-foreground">{h.to_status}</span>
                            </>
                          )}
                        </p>
                        <button
                          onClick={() => r && onOpen(r)}
                          className="text-[11px] font-mono text-primary hover:underline"
                        >
                          {r?.reference ?? h.request_id.slice(0, 8)}
                        </button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {h.actor_name ?? "System"} · {formatDate(h.created_at)}
                      </p>
                      {h.comments && (
                        <p className="text-sm text-foreground/80 mt-0.5">{h.comments}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </HistoryView>
      )}
    </SectionCard>
  );
}

function ReportsTab({ wf }: { wf: ReturnType<typeof useUnifiedWorkflow> }) {
  const byDept = useMemo(() => {
    const map = new Map<string, { total: number; open: number; closed: number; overdue: number }>();
    for (const r of wf.requests) {
      const key = r.receiving_department_code;
      const e = map.get(key) ?? { total: 0, open: 0, closed: 0, overdue: 0 };
      e.total++;
      if (["Closed", "Verified", "Rejected", "Cancelled"].includes(r.status)) e.closed++;
      else e.open++;
      if (isOverdue(r.required_completion_date ?? r.due_date, r.completed_at) && !r.completed_at)
        e.overdue++;
      map.set(key, e);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [wf.requests]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of wf.requests)
      map.set(r.request_category ?? "General", (map.get(r.request_category ?? "General") ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [wf.requests]);

  const byStatus = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of wf.requests) map.set(r.status, (map.get(r.status) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [wf.requests]);

  const totals = {
    requests: wf.requests.length,
    open: wf.requests.filter(
      (r) => !["Closed", "Verified", "Rejected", "Cancelled"].includes(r.status),
    ).length,
    overdue: wf.requests.filter(
      (r) => isOverdue(r.required_completion_date ?? r.due_date, r.completed_at) && !r.completed_at,
    ).length,
    tasks: wf.tasks.length,
    openTasks: wf.tasks.filter((t) => t.status === "Pending" || t.status === "In Progress").length,
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Total Requests" value={totals.requests} icon={InboxIcon} tone="info" />
        <StatCard label="Open" value={totals.open} icon={ClipboardList} tone="review" />
        <StatCard label="Overdue" value={totals.overdue} icon={AlertTriangle} tone="danger" />
        <StatCard label="Total Tasks" value={totals.tasks} icon={ListTodo} tone="neutral" />
        <StatCard label="Open Tasks" value={totals.openTasks} icon={Clock} tone="pending" />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="By Department" description="Workload & completion across departments">
          {byDept.length === 0 ? (
            <EmptyState message="No data." />
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left py-1.5">Department</th>
                  <th className="text-right py-1.5">Total</th>
                  <th className="text-right py-1.5">Open</th>
                  <th className="text-right py-1.5">Overdue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {byDept.map(([code, e]) => (
                  <tr key={code}>
                    <td className="py-1.5 font-medium text-foreground">
                      {deptName(code, wf.departments)}
                    </td>
                    <td className="py-1.5 text-right">{e.total}</td>
                    <td className="py-1.5 text-right">{e.open}</td>
                    <td className="py-1.5 text-right text-amber-600">{e.overdue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>
        <SectionCard title="By Category" description="Request mix across the organisation">
          {byCategory.length === 0 ? (
            <EmptyState message="No data." />
          ) : (
            <div className="space-y-2">
              {byCategory.map(([cat, n]) => {
                const pct = totals.requests ? Math.round((n / totals.requests) * 100) : 0;
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span className="font-medium text-foreground">{cat}</span>
                      <span>
                        {n} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded bg-muted overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
      <SectionCard title="Status Distribution" description="Current position across the lifecycle">
        {byStatus.length === 0 ? (
          <EmptyState message="No data." />
        ) : (
          <div className="flex flex-wrap gap-2">
            {byStatus.map(([s, n]) => (
              <div key={s} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/40">
                <StatusBadge status={s} />
                <span className="text-sm font-bold text-foreground">{n}</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

interface StreamRow {
  id: string;
  label: string;
  sub: string;
  status: string;
}
interface StreamDef {
  key: string;
  label: string;
  table: string;
  cols: string;
}
const STREAMS: StreamDef[] = [
  {
    key: "fin",
    label: "Finance Requisitions",
    table: "emis_financial_requests",
    cols: "request_id,purpose,status",
  },
  {
    key: "prog",
    label: "Programme Activities",
    table: "emis_programme_activities",
    cols: "activity_id,title,status",
  },
  {
    key: "staff",
    label: "Staff Assignments",
    table: "emis_staff_tasks",
    cols: "work_id,title,status",
  },
  {
    key: "ent",
    label: "Procurement / Enterprise",
    table: "emis_enterprise_requests",
    cols: "request_id,request_title,fulfilment_status",
  },
];

function ConnectionsTab({ wf }: { wf: ReturnType<typeof useUnifiedWorkflow> }) {
  const [streams, setStreams] = useState<Record<string, StreamRow[]>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const out: Record<string, StreamRow[]> = {};
    await Promise.all(
      STREAMS.map(async (s) => {
        try {
          // Dynamic table names are not expressible in the generated client
          // types, so query through an untyped handle and normalise to a
          // common row shape.
          const { data } = await (
            supabase as unknown as {
              from: (t: string) => {
                select: (c: string) => {
                  order: (
                    c: string,
                    o: { ascending: boolean },
                  ) => {
                    limit: (n: number) => Promise<{ data: Record<string, unknown>[] | null }>;
                  };
                };
              };
            }
          )
            .from(s.table)
            .select(s.cols)
            .order("created_at", { ascending: false })
            .limit(8);
          const rows = data ?? [];
          const pick = (r: Record<string, unknown>, k: string) =>
            (r[k] as string | null | undefined) ?? "—";
          if (s.key === "fin")
            out[s.key] = rows.map((d) => ({
              id: pick(d, "request_id"),
              label: pick(d, "purpose"),
              sub: pick(d, "request_id"),
              status: pick(d, "status"),
            }));
          else if (s.key === "prog")
            out[s.key] = rows.map((d) => ({
              id: pick(d, "activity_id"),
              label: pick(d, "title"),
              sub: pick(d, "activity_id"),
              status: pick(d, "status"),
            }));
          else if (s.key === "staff")
            out[s.key] = rows.map((d) => ({
              id: pick(d, "work_id"),
              label: pick(d, "title"),
              sub: pick(d, "work_id"),
              status: pick(d, "status"),
            }));
          else if (s.key === "ent")
            out[s.key] = rows.map((d) => ({
              id: pick(d, "request_id"),
              label: pick(d, "request_title"),
              sub: pick(d, "request_id"),
              status: pick(d, "fulfilment_status"),
            }));
        } catch {
          out[s.key] = [];
        }
      }),
    );
    setStreams(out);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const connected = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of wf.requests)
      map.set(r.request_category ?? "General", (map.get(r.request_category ?? "General") ?? 0) + 1);
    return map;
  }, [wf.requests]);

  return (
    <div className="space-y-4">
      <InfoCallout tone="info" icon={Network}>
        Each department retains control of its own responsibilities while sharing relevant
        information with authorised departments. The streams below are connected to the unified
        workflow so HR, Finance, Procurement, Programme, MEAL, Staff, Executive and Regional
        activities feed into one integrated organisational workflow.
      </InfoCallout>
      <div className="grid md:grid-cols-2 gap-4">
        {STREAMS.map((s) => (
          <SectionCard
            key={s.key}
            title={s.label}
            description={loading ? "Loading…" : `${streams[s.key]?.length ?? 0} recent item(s)`}
          >
            {(streams[s.key] ?? []).length === 0 ? (
              <EmptyState message="No items in scope." />
            ) : (
              <div className="divide-y divide-border/60">
                {(streams[s.key] ?? []).map((row) => (
                  <div key={row.id} className="py-2 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{row.label}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">{row.sub}</p>
                    </div>
                    <StatusBadge status={row.status} />
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        ))}
      </div>
      <SectionCard
        title="Unified Workflow Connections"
        description="Requests routed by connected workflow"
      >
        <div className="flex flex-wrap gap-2">
          {REQUEST_CATEGORIES.map((c) => (
            <div
              key={c}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/40 text-sm"
            >
              <span className="font-medium text-foreground">{c}</span>
              <span className="font-bold text-primary">{connected.get(c) ?? 0}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

export function UnifiedWorkflowTabs({
  wf,
  tab,
  onOpen,
}: {
  wf: ReturnType<typeof useUnifiedWorkflow>;
  tab: string;
  onOpen: (r: WorkflowRequest) => void;
}) {
  if (tab === "requests") return <RequestsTab wf={wf} onOpen={onOpen} />;
  if (tab === "inbox") return <InboxTab wf={wf} onOpen={onOpen} />;
  if (tab === "tasks") return <TasksTab wf={wf} />;
  if (tab === "history") return <HistoryTab wf={wf} onOpen={onOpen} />;
  if (tab === "reports") return <ReportsTab wf={wf} />;
  if (tab === "connections") return <ConnectionsTab wf={wf} />;
  return <RequestsTab wf={wf} onOpen={onOpen} />;
}

export { RequestDetail, nextStatuses };
