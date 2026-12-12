import { taskRecipient, taskError } from "@/lib/task-write";
/**
 * VlcWorkPlans — activity register for work plans. Leads create and assign
 * activities, request updates, return work, and verify completion. Responsible
 * employees record progress and challenges. Completion is lead-only.
 */
import { useMemo, useState } from "react";
import { SectionCard, PrimaryButton, SecondaryButton, StatusBadge } from "../../ui-primitives";
import { fmtDate, todayISO } from "../vlcShared";
import {
  db,
  labelOf,
  ACTIVITY_STATUSES,
  MEMBER_ACTIVITY_STATUSES,
  isActivityDelayed,
  clampProgress,
  type ActivityStatus,
  type VlcActivity,
  type VlcProgrammeWorkspace,
} from "./vlcProgrammeData";
import {
  DataTable,
  Detail,
  Field,
  Notice,
  ProgressBar,
  inputCls,
  useAction,
} from "./vlcProgrammeUi";

const EMPTY_FORM = {
  title: "",
  programme_id: "",
  description: "",
  expected_outcome: "",
  responsible_staff_id: "",
  supporting_team: "",
  start_date: "",
  due_date: "",
  required_resources: "",
  expected_deliverables: "",
  finance_reference: "",
  meal_reference: "",
  add_to_tasks: true,
};

export function VlcWorkPlans({
  ws,
  reload,
}: {
  ws: VlcProgrammeWorkspace;
  reload: () => Promise<void>;
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<ActivityStatus>("planned");
  const [progress, setProgress] = useState(0);
  const [challenges, setChallenges] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [search, setSearch] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const { busy, flash, run } = useAction(reload);
  const me = ws.me;

  const selected = ws.activities.find((a) => a.id === selectedId) ?? null;
  const programmeName = (id: string | null) => ws.programmes.find((p) => p.id === id)?.title ?? "—";
  const canUpdate = (a: VlcActivity) =>
    me.isLead || (me.staffId !== null && a.responsible_staff_id === me.staffId);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ws.activities.filter((a) => {
      if (mineOnly && a.responsible_staff_id !== me.staffId) return false;
      return !q || a.title.toLowerCase().includes(q) || a.reference.toLowerCase().includes(q);
    });
  }, [ws.activities, search, mineOnly, me.staffId]);

  const open = (a: VlcActivity) => {
    setSelectedId(a.id);
    setStatus(a.status);
    setProgress(a.progress);
    setChallenges(a.challenges ?? "");
    setReviewComment(a.review_comment ?? "");
    setAssignee(a.responsible_staff_id ?? "");
    setDueDate(a.due_date ?? "");
  };

  const setF = (key: keyof typeof EMPTY_FORM, value: string | boolean) =>
    setForm((f) => ({ ...f, [key]: value }));

  const create = () =>
    run(async () => {
      if (!form.title.trim()) throw new Error("Activity title is required.");
      if (form.start_date && form.due_date && form.due_date < form.start_date) {
        throw new Error("Deadline cannot be before the start date.");
      }
      const responsible = ws.staff.find((s) => s.staff_id === form.responsible_staff_id) ?? null;
      const recipient = form.add_to_tasks && responsible ? taskRecipient(responsible) : null;
      const { data, error } = await db
        .from("vlc_activities")
        .insert({
          title: form.title.trim(),
          programme_id: form.programme_id || null,
          description: form.description.trim() || null,
          expected_outcome: form.expected_outcome.trim() || null,
          responsible_staff_id: responsible?.staff_id ?? null,
          responsible_name: responsible?.full_name ?? null,
          supporting_team: form.supporting_team.trim() || null,
          start_date: form.start_date || null,
          due_date: form.due_date || null,
          required_resources: form.required_resources.trim() || null,
          expected_deliverables: form.expected_deliverables.trim() || null,
          finance_reference: form.finance_reference || null,
          meal_reference: form.meal_reference || null,
          created_by_name: me.name || null,
        })
        .select("reference")
        .single();
      if (error) throw error;

      if (recipient) {
        const { error: taskErr } = await db.from("emis_staff_tasks").insert({
          title: form.title.trim(),
          description: `${data.reference}${form.expected_outcome.trim() ? ` — ${form.expected_outcome.trim()}` : ""}`,
          ...recipient,
          progression: "todo",
          priority: "medium",
          start_date: form.start_date || null,
          due_date: form.due_date || null,
          tags: ["vlc-activity", data.reference],
          position: 0,
          reminder_state: {},
          attachments: [],
        });
        if (taskErr) {
          setForm(EMPTY_FORM);
          setShowForm(false);
          await reload();
          throw new Error(`Activity ${data.reference} was saved. ${taskError(taskErr)}`);
        }
      }
      setForm(EMPTY_FORM);
      setShowForm(false);
    }, "Activity created.");

  const saveProgress = (a: VlcActivity) =>
    run(async () => {
      const { error } = await db
        .from("vlc_activities")
        .update({
          status,
          progress: clampProgress(progress),
          challenges: challenges.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", a.id);
      if (error) throw error;
    }, "Progress saved.");

  const saveAssignment = (a: VlcActivity) =>
    run(async () => {
      const responsible = ws.staff.find((s) => s.staff_id === assignee) ?? null;
      const { error } = await db
        .from("vlc_activities")
        .update({
          responsible_staff_id: responsible?.staff_id ?? null,
          responsible_name: responsible?.full_name ?? null,
          due_date: dueDate || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", a.id);
      if (error) throw error;
    }, "Assignment and deadline saved.");

  const requestUpdate = (a: VlcActivity) =>
    run(async () => {
      const now = new Date().toISOString();
      const { error } = await db
        .from("vlc_activities")
        .update({ progress_update_requested: true, progress_requested_at: now, updated_at: now })
        .eq("id", a.id);
      if (error) throw error;
    }, "Progress update requested.");

  const returnForCorrection = (a: VlcActivity) =>
    run(async () => {
      if (!reviewComment.trim())
        throw new Error("Add a review comment explaining what needs correcting.");
      const { error } = await db
        .from("vlc_activities")
        .update({
          status: "in_progress",
          review_comment: reviewComment.trim(),
          progress_update_requested: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", a.id);
      if (error) throw error;
    }, "Returned to the responsible employee.");

  const verifyCompletion = (a: VlcActivity) =>
    run(async () => {
      const now = new Date().toISOString();
      const { error } = await db
        .from("vlc_activities")
        .update({
          status: "completed",
          progress: 100,
          completion_date: todayISO(),
          review_comment: reviewComment.trim() || a.review_comment,
          verified_by: me.userId,
          verified_at: now,
          progress_update_requested: false,
          updated_at: now,
        })
        .eq("id", a.id);
      if (error) throw error;
    }, "Completion verified.");

  const flagsFor = (a: VlcActivity): string[] => {
    const flags: string[] = [];
    if (isActivityDelayed(a)) flags.push("Overdue");
    if (a.progress_update_requested) flags.push("Update requested");
    if (a.status === "submitted") flags.push("Awaiting review");
    return flags;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Work Plans & Activities</h2>
          <p className="text-sm text-muted-foreground">
            Expected outcomes, responsible employees, deadlines, progress and verification.
          </p>
        </div>
        {me.isLead && (
          <PrimaryButton size="sm" onClick={() => setShowForm((s) => !s)}>
            {showForm ? "Close form" : "New activity"}
          </PrimaryButton>
        )}
      </div>

      {!me.isLead && (
        <Notice tone="info">
          You can update progress on activities assigned to you. VLC leads assign work and verify
          completion.
        </Notice>
      )}
      {flash && <Notice tone={flash.tone}>{flash.text}</Notice>}

      {me.isLead && showForm && (
        <SectionCard
          title="New work plan activity"
          description="When an employee is assigned, the activity is also added to Team Tasks unless you untick the option."
        >
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <Field label="Activity title *" className="md:col-span-2">
              <input
                className={inputCls}
                maxLength={200}
                value={form.title}
                onChange={(e) => setF("title", e.target.value)}
              />
            </Field>
            <Field label="Programme / project">
              <select
                className={inputCls}
                value={form.programme_id}
                onChange={(e) => setF("programme_id", e.target.value)}
              >
                <option value="">Not linked</option>
                {ws.programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference} · {p.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Responsible employee">
              <select
                className={inputCls}
                value={form.responsible_staff_id}
                onChange={(e) => setF("responsible_staff_id", e.target.value)}
              >
                <option value="">Unassigned</option>
                {ws.staff.map((s) => (
                  <option key={s.staff_id} value={s.staff_id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Activity description" className="md:col-span-2">
              <textarea
                rows={2}
                className={inputCls}
                value={form.description}
                onChange={(e) => setF("description", e.target.value)}
              />
            </Field>
            <Field label="Expected outcome" className="md:col-span-2">
              <textarea
                rows={2}
                className={inputCls}
                value={form.expected_outcome}
                onChange={(e) => setF("expected_outcome", e.target.value)}
              />
            </Field>
            <Field label="Supporting team">
              <input
                className={inputCls}
                value={form.supporting_team}
                onChange={(e) => setF("supporting_team", e.target.value)}
              />
            </Field>
            <Field label="Required resources">
              <input
                className={inputCls}
                value={form.required_resources}
                onChange={(e) => setF("required_resources", e.target.value)}
              />
            </Field>
            <Field label="Start date">
              <input
                type="date"
                className={inputCls}
                value={form.start_date}
                onChange={(e) => setF("start_date", e.target.value)}
              />
            </Field>
            <Field label="Deadline">
              <input
                type="date"
                className={inputCls}
                value={form.due_date}
                onChange={(e) => setF("due_date", e.target.value)}
              />
            </Field>
            <Field label="Expected deliverables" className="md:col-span-2">
              <textarea
                rows={2}
                className={inputCls}
                value={form.expected_deliverables}
                onChange={(e) => setF("expected_deliverables", e.target.value)}
              />
            </Field>
            <Field label="Finance requisition (optional)">
              <select
                className={inputCls}
                value={form.finance_reference}
                onChange={(e) => setF("finance_reference", e.target.value)}
              >
                <option value="">None</option>
                {(ws.finance ?? []).map((f) => (
                  <option key={f.reference} value={f.reference}>
                    {f.reference} · {f.title ?? "Untitled"}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="MEAL indicator (optional)">
              <select
                className={inputCls}
                value={form.meal_reference}
                onChange={(e) => setF("meal_reference", e.target.value)}
              >
                <option value="">None</option>
                {(ws.meal ?? []).map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} · {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <label className="md:col-span-2 flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.add_to_tasks}
                onChange={(e) => setF("add_to_tasks", e.target.checked)}
              />
              Add to Team Tasks for the responsible employee
            </label>
            <div className="md:col-span-2 flex justify-end gap-2">
              <SecondaryButton type="button" onClick={() => setShowForm(false)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save activity"}
              </PrimaryButton>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard title={`Activities (${visible.length} of ${ws.activities.length})`}>
        <div className="mb-4 grid gap-3 md:grid-cols-3">
          <input
            className={inputCls}
            placeholder="Search title or reference"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
            />
            Only my activities
          </label>
        </div>
        <DataTable
          headers={[
            "Reference",
            "Activity",
            "Responsible",
            "Timeline",
            "Status",
            "Progress",
            "Flags",
            "",
          ]}
          empty="No activities match these filters."
          rows={visible.map((a) => [
            <span className="font-mono text-xs whitespace-nowrap">{a.reference}</span>,
            <div className="min-w-[180px]">
              <div className="font-semibold text-foreground">{a.title}</div>
              <div className="text-xs text-muted-foreground">{programmeName(a.programme_id)}</div>
            </div>,
            a.responsible_name ?? "Unassigned",
            <span className="text-xs whitespace-nowrap">
              {fmtDate(a.start_date)} → {fmtDate(a.due_date)}
            </span>,
            <StatusBadge status={labelOf(ACTIVITY_STATUSES, a.status)} />,
            <div className="min-w-[120px]">
              <ProgressBar value={a.progress} />
            </div>,
            <div className="flex flex-wrap gap-1">
              {flagsFor(a).map((f) => (
                <span
                  key={f}
                  className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-foreground"
                >
                  {f}
                </span>
              ))}
            </div>,
            <SecondaryButton size="sm" onClick={() => open(a)}>
              {selectedId === a.id ? "Viewing" : "Open"}
            </SecondaryButton>,
          ])}
        />
      </SectionCard>

      {selected && (
        <SectionCard
          title={`${selected.reference} · ${selected.title}`}
          description={`${programmeName(selected.programme_id)} · Responsible: ${selected.responsible_name ?? "Unassigned"}`}
          actions={
            <SecondaryButton size="sm" onClick={() => setSelectedId(null)}>
              Close
            </SecondaryButton>
          }
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Detail label="Expected outcome" value={selected.expected_outcome} />
            <Detail label="Expected deliverables" value={selected.expected_deliverables} />
            <Detail label="Supporting team" value={selected.supporting_team} />
            <Detail label="Required resources" value={selected.required_resources} />
            <Detail label="Challenges recorded" value={selected.challenges} />
            <Detail label="Latest review comment" value={selected.review_comment} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {canUpdate(selected) && (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveProgress(selected);
                }}
              >
                <h3 className="text-sm font-semibold text-foreground">Progress update</h3>
                <Field label="Status">
                  <select
                    className={inputCls}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ActivityStatus)}
                  >
                    {(me.isLead ? ACTIVITY_STATUSES : MEMBER_ACTIVITY_STATUSES).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Progress (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className={inputCls}
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                  />
                </Field>
                <Field label="Implementation challenges">
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={challenges}
                    onChange={(e) => setChallenges(e.target.value)}
                  />
                </Field>
                <PrimaryButton type="submit" disabled={busy}>
                  Save progress
                </PrimaryButton>
              </form>
            )}

            {me.isLead && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">Lead review</h3>
                <Field label="Assigned employee">
                  <select
                    className={inputCls}
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {ws.staff.map((s) => (
                      <option key={s.staff_id} value={s.staff_id}>
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Deadline">
                  <input
                    type="date"
                    className={inputCls}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </Field>
                <Field label="Review comment">
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <SecondaryButton
                    size="sm"
                    disabled={busy}
                    onClick={() => void saveAssignment(selected)}
                  >
                    Save assignment
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    disabled={busy}
                    onClick={() => void requestUpdate(selected)}
                  >
                    Request progress update
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    disabled={busy}
                    onClick={() => void returnForCorrection(selected)}
                  >
                    Return for correction
                  </SecondaryButton>
                  <PrimaryButton
                    size="sm"
                    disabled={busy || selected.status === "completed"}
                    onClick={() => void verifyCompletion(selected)}
                  >
                    Verify completion
                  </PrimaryButton>
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
