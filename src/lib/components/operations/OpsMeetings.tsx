/**
 * Meeting management: schedules, invitations and attendance, agendas, minutes,
 * decisions, and assigned actions with follow-up deadlines.
 * Minutes are required before a meeting can be marked minuted (database guard).
 */
import { useMemo, useState, type FormEvent } from "react";
import { Plus, Send, AlertTriangle } from "lucide-react";
import type { OpsMeeting, OpsParticipant, OpsAction } from "./opsTypes";
import { ACTION_STATUSES, MEETING_STATUSES, MEETING_TYPES } from "./opsTypes";
import {
  daysFromToday,
  db,
  dbWrite,
  formatDate,
  labelOf,
  nullIfEmpty,
  todayIso,
  type OpsWorkspace,
} from "./opsData";
import {
  btnGhost,
  btnPrimary,
  cardCls,
  FormGrid,
  inputCls,
  Labeled,
  Modal,
  Notice,
  OpsTable,
  useOpsAction,
} from "./opsUi";
import { StatusBadge } from "../ui-primitives";

const linkBtn = "text-xs font-semibold text-primary hover:underline disabled:opacity-40";

export function OpsMeetings({ ws, reload }: { ws: OpsWorkspace; reload: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [addingAction, setAddingAction] = useState(false);
  const manager = ws.me.isManager;

  const meetings = useMemo(
    () => [...ws.meetings].sort((a, b) => b.meeting_date.localeCompare(a.meeting_date)),
    [ws.meetings],
  );
  const selected = meetings.find((m) => m.id === selectedId) ?? null;

  const upcoming = ws.meetings.filter(
    (m) =>
      m.status === "scheduled" &&
      (daysFromToday(m.meeting_date) ?? -1) >= 0 &&
      (daysFromToday(m.meeting_date) ?? 99) <= 14,
  ).length;
  const openActions = ws.actions.filter((a) => a.status !== "done" && a.status !== "cancelled");
  const overdueActions = openActions.filter((a) => (daysFromToday(a.due_date) ?? 0) < 0).length;
  const awaitingMinutes = ws.meetings.filter(
    (m) =>
      m.status === "held" || (m.status === "scheduled" && (daysFromToday(m.meeting_date) ?? 0) < 0),
  ).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Meetings in next 14 days" value={upcoming} />
        <Stat label="Open actions" value={openActions.length} />
        <Stat
          label="Overdue follow-ups"
          value={overdueActions}
          tone={overdueActions ? "danger" : undefined}
        />
        <Stat label="Awaiting minutes" value={awaitingMinutes} />
      </div>

      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-foreground">Meeting schedule</h3>
          {manager && (
            <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Schedule meeting
            </button>
          )}
        </div>
        <OpsTable
          empty="No meetings scheduled."
          headers={["Reference", "Meeting", "Date", "Time", "Location", "Participants", "Status"]}
          rows={meetings.map((m) => [
            <button
              key="r"
              type="button"
              className="font-mono text-xs font-semibold text-primary hover:underline"
              onClick={() => setSelectedId(m.id)}
            >
              {m.reference}
            </button>,
            <span key="t">
              <span className="font-semibold">{m.title}</span>
              <br />
              <span className="text-xs text-muted-foreground">
                {labelOf(MEETING_TYPES, m.meeting_type)}
                {m.department_code ? ` · ${m.department_code}` : ""}
              </span>
            </span>,
            formatDate(m.meeting_date),
            m.start_time
              ? `${m.start_time.slice(0, 5)}${m.end_time ? `–${m.end_time.slice(0, 5)}` : ""}`
              : "—",
            m.location ?? "—",
            `${m.participants.filter((p) => p.attended).length}/${m.participants.length} attended`,
            <StatusBadge key="s" status={labelOf(MEETING_STATUSES, m.status)} />,
          ])}
        />
      </div>

      {selected && (
        <MeetingDetail
          ws={ws}
          meeting={selected}
          manager={manager}
          onAddAction={() => setAddingAction(true)}
          onClose={() => setSelectedId(null)}
          onSaved={reload}
        />
      )}
      {creating && <MeetingForm ws={ws} onClose={() => setCreating(false)} onSaved={reload} />}
      {addingAction && selected && (
        <ActionForm
          ws={ws}
          meetingId={selected.id}
          onClose={() => setAddingAction(false)}
          onSaved={reload}
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "danger" | undefined;
}) {
  return (
    <div className={`${cardCls} p-4`}>
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div
        className={`mt-1 text-xl font-bold ${tone === "danger" ? "text-destructive" : "text-foreground"}`}
      >
        {value}
      </div>
    </div>
  );
}

function MeetingDetail({
  ws,
  meeting,
  manager,
  onAddAction,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  meeting: OpsMeeting;
  manager: boolean;
  onAddAction: () => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [participants, setParticipants] = useState<OpsParticipant[]>(meeting.participants);
  const [minutes, setMinutes] = useState(meeting.minutes ?? "");
  const [decisions, setDecisions] = useState(meeting.decisions ?? "");
  const { busy, flash, run } = useOpsAction(onSaved);
  const actions = ws.actions.filter((a) => a.meeting_id === meeting.id);
  const canMinute = manager && meeting.status !== "cancelled";

  const setStatus = (status: string) =>
    run(async () => {
      const ok = await dbWrite(db.from("ops_meetings").update({ status }).eq("id", meeting.id));
      if (!ok) throw new Error("The meeting status could not be changed.");
    }, "Meeting status updated.");

  const sendInvites = () =>
    run(async () => {
      const recipientIds = participants.map((p) => p.staff_id).filter((id): id is string => !!id);
      if (recipientIds.length === 0) throw new Error("Select staff participants first.");
      const { dispatchWorkflowNotificationFn } =
        await import("../../staff-submission-notifications.functions");
      const dispatched = await dispatchWorkflowNotificationFn({
        data: {
          recipients: recipientIds,
          type: "meeting_invitation",
          recordId: meeting.id,
          recordType: "ops_meeting",
          message: `You have been invited to ${meeting.title} on ${meeting.meeting_date}. Open the Operations meeting workspace for details.`,
        },
      });
      if (!dispatched.ok || dispatched.notified === 0) {
        throw new Error("No invitation notifications could be dispatched.");
      }
      const saved = await dbWrite(
        db
          .from("ops_meetings")
          .update({ participants, invitations_sent_at: new Date().toISOString() })
          .eq("id", meeting.id),
      );
      if (!saved)
        throw new Error("Invitations were dispatched, but their record could not be updated.");
    }, "In-app invitations dispatched; email delivery is not yet verified.");

  const saveParticipants = () =>
    run(async () => {
      const ok = await dbWrite(
        db.from("ops_meetings").update({ participants }).eq("id", meeting.id),
      );
      if (!ok) throw new Error("Attendance could not be saved.");
    }, "Attendance saved.");

  const saveMinutes = (markMinuted: boolean) =>
    run(
      async () => {
        const ok = await dbWrite(
          db
            .from("ops_meetings")
            .update({
              minutes: nullIfEmpty(minutes),
              decisions: nullIfEmpty(decisions),
              status: markMinuted
                ? "minuted"
                : meeting.status === "scheduled"
                  ? "held"
                  : meeting.status,
            })
            .eq("id", meeting.id),
        );
        if (!ok) throw new Error("Minutes could not be saved.");
      },
      markMinuted ? "Minutes finalised." : "Minutes saved.",
    );

  const togglePresent = (i: number, attended: boolean) =>
    setParticipants((p) =>
      p.map((x, idx) =>
        idx === i ? { ...x, attended, invitation: attended ? "accepted" : x.invitation } : x,
      ),
    );
  const setInvitation = (i: number, invitation: OpsParticipant["invitation"]) =>
    setParticipants((p) => p.map((x, idx) => (idx === i ? { ...x, invitation } : x)));

  return (
    <div className={`${cardCls} p-4 space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-mono text-xs font-semibold text-primary">{meeting.reference}</div>
          <h3 className="text-base font-bold text-foreground">{meeting.title}</h3>
          <p className="text-xs text-muted-foreground">
            {formatDate(meeting.meeting_date)}
            {meeting.start_time ? ` · ${meeting.start_time.slice(0, 5)}` : ""}
            {meeting.location ? ` · ${meeting.location}` : ""}
            {meeting.chair_name ? ` · Chair: ${meeting.chair_name}` : ""}
            {meeting.secretary_name ? ` · Secretary: ${meeting.secretary_name}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge status={labelOf(MEETING_STATUSES, meeting.status)} />
          <button type="button" className={btnGhost} onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {meeting.agenda && (
        <section className="space-y-1">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Agenda
          </h4>
          <p className="whitespace-pre-line text-sm text-foreground">{meeting.agenda}</p>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Invitations & attendance{" "}
            {meeting.invitations_sent_at
              ? `· sent ${formatDate(meeting.invitations_sent_at)}`
              : "· not yet sent"}
          </h4>
          {manager && (
            <div className="flex gap-2">
              <button
                type="button"
                className={btnGhost}
                disabled={busy || !participants.length}
                onClick={() => void sendInvites()}
              >
                <Send className="h-4 w-4" /> Send in-app invitations
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy}
                onClick={() => void saveParticipants()}
              >
                Save attendance
              </button>
            </div>
          )}
        </div>
        {participants.length === 0 ? (
          <p className="text-sm text-muted-foreground">No participants invited.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {participants.map((p, i) => (
              <li
                key={`${p.name}-${i}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span className="font-medium text-foreground">{p.name}</span>
                <div className="flex items-center gap-3">
                  <select
                    className="rounded-md border border-input bg-background px-2 py-1 text-xs"
                    value={p.invitation}
                    disabled={!manager}
                    onChange={(e) =>
                      setInvitation(i, e.target.value as OpsParticipant["invitation"])
                    }
                  >
                    <option value="invited">Invited</option>
                    <option value="accepted">Accepted</option>
                    <option value="declined">Declined</option>
                  </select>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <input
                      type="checkbox"
                      checked={p.attended}
                      disabled={!manager}
                      onChange={(e) => togglePresent(i, e.target.checked)}
                    />
                    Attended
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Labeled label="Minutes" span={false}>
          <textarea
            rows={6}
            className={inputCls}
            value={minutes}
            disabled={!canMinute}
            onChange={(e) => setMinutes(e.target.value)}
            placeholder="Discussion summary"
          />
        </Labeled>
        <Labeled label="Decisions" span={false}>
          <textarea
            rows={6}
            className={inputCls}
            value={decisions}
            disabled={!canMinute}
            onChange={(e) => setDecisions(e.target.value)}
            placeholder="One decision per line"
          />
        </Labeled>
      </section>

      {canMinute && (
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={btnGhost}
            disabled={busy}
            onClick={() => void saveMinutes(false)}
          >
            Save draft minutes
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || !minutes.trim()}
            onClick={() => void saveMinutes(true)}
          >
            Finalise minutes
          </button>
        </div>
      )}

      {manager && meeting.status === "scheduled" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnGhost}
            disabled={busy}
            onClick={() => void setStatus("held")}
          >
            Mark as held
          </button>
          <button
            type="button"
            className={btnGhost}
            disabled={busy}
            onClick={() => void setStatus("cancelled")}
          >
            Cancel meeting
          </button>
        </div>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Assigned actions & follow-up
          </h4>
          {manager && (
            <button type="button" className={btnPrimary} onClick={onAddAction}>
              <Plus className="h-4 w-4" /> Add action
            </button>
          )}
        </div>
        <ActionsTable ws={ws} actions={actions} onSaved={onSaved} />
      </section>

      {flash && <Notice tone={flash.tone} text={flash.text} />}
    </div>
  );
}

function ActionsTable({
  ws,
  actions,
  onSaved,
}: {
  ws: OpsWorkspace;
  actions: OpsAction[];
  onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<{ id: string; status: string; note: string } | null>(null);
  const { busy, flash, run } = useOpsAction(onSaved);
  const manager = ws.me.isManager;

  const save = () => {
    if (!editing) return;
    const row = actions.find((a) => a.id === editing.id);
    if (!row) return;
    void run(async () => {
      const ok = await dbWrite(
        db
          .from("ops_meeting_actions")
          .update({ status: editing.status, completion_note: nullIfEmpty(editing.note) })
          .eq("id", editing.id),
      );
      if (!ok) throw new Error("The action could not be updated.");
      setEditing(null);
    }, "Action updated.");
  };

  return (
    <>
      <OpsTable
        empty="No actions assigned for this view."
        headers={["Reference", "Action", "Owner", "Due", "Status", "Completed", ""]}
        rows={actions.map((a) => {
          const overdue =
            a.status !== "done" && a.status !== "cancelled" && (daysFromToday(a.due_date) ?? 0) < 0;
          const isOwner = a.owner_staff_id === ws.me.staffId;
          const canEdit = manager || isOwner;
          return [
            <span key="r" className="font-mono text-xs">
              {a.reference}
            </span>,
            a.description,
            a.owner_name,
            <span key="d" className={overdue ? "font-semibold text-destructive" : ""}>
              {formatDate(a.due_date)}
              {overdue ? <AlertTriangle className="ml-1 inline h-3.5 w-3.5" /> : null}
            </span>,
            <StatusBadge key="s" status={labelOf(ACTION_STATUSES, a.status)} />,
            a.completed_at ? formatDate(a.completed_at) : "—",
            canEdit ? (
              <button
                key="e"
                type="button"
                className={linkBtn}
                onClick={() =>
                  setEditing({ id: a.id, status: a.status, note: a.completion_note ?? "" })
                }
              >
                Update
              </button>
            ) : (
              ""
            ),
          ];
        })}
      />
      {editing && (
        <Modal title="Update action" onClose={() => setEditing(null)}>
          <div className="space-y-3">
            <Labeled label="Status">
              <select
                className={inputCls}
                value={editing.status}
                onChange={(e) => setEditing({ ...editing, status: e.target.value })}
              >
                {ACTION_STATUSES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Progress or completion note">
              <textarea
                rows={3}
                className={inputCls}
                value={editing.note}
                onChange={(e) => setEditing({ ...editing, note: e.target.value })}
              />
            </Labeled>
            {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="button" className={btnPrimary} disabled={busy} onClick={save}>
                Save update
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function MeetingForm({
  ws,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({
    title: "",
    meeting_type: "departmental",
    department_code: "",
    meeting_date: todayIso(),
    start_time: "",
    end_time: "",
    location: "",
    chair_name: ws.me.name ?? "",
    secretary_name: "",
    agenda: "",
  });
  const [picked, setPicked] = useState<string[]>([]);
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const participants: OpsParticipant[] = picked.map((id) => {
        const s = ws.staff.find((x) => x.staff_id === id);
        return { staff_id: id, name: s?.full_name ?? id, invitation: "invited", attended: false };
      });
      const ok = await dbWrite(
        db.from("ops_meetings").insert({
          title: f.title.trim(),
          meeting_type: f.meeting_type,
          department_code: nullIfEmpty(f.department_code),
          meeting_date: f.meeting_date,
          start_time: f.start_time || null,
          end_time: f.end_time || null,
          location: nullIfEmpty(f.location),
          chair_name: nullIfEmpty(f.chair_name),
          secretary_name: nullIfEmpty(f.secretary_name),
          agenda: nullIfEmpty(f.agenda),
          participants,
          status: "scheduled",
          created_by_name: ws.me.name || null,
        }),
      );
      if (!ok) throw new Error("The meeting could not be scheduled.");
      onClose();
    }, "Meeting scheduled.");
  };

  return (
    <Modal
      title="Schedule meeting"
      description="Choose participants below, then record invitations from the meeting page."
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="Meeting title" required span>
            <input required className={inputCls} value={f.title} onChange={set("title")} />
          </Labeled>
          <Labeled label="Meeting type">
            <select className={inputCls} value={f.meeting_type} onChange={set("meeting_type")}>
              {MEETING_TYPES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Department">
            <select
              className={inputCls}
              value={f.department_code}
              onChange={set("department_code")}
            >
              <option value="">Organisation-wide</option>
              {ws.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Date" required>
            <input
              type="date"
              required
              className={inputCls}
              value={f.meeting_date}
              onChange={set("meeting_date")}
            />
          </Labeled>
          <Labeled label="Location">
            <input className={inputCls} value={f.location} onChange={set("location")} />
          </Labeled>
          <Labeled label="Start time">
            <input
              type="time"
              className={inputCls}
              value={f.start_time}
              onChange={set("start_time")}
            />
          </Labeled>
          <Labeled label="End time">
            <input type="time" className={inputCls} value={f.end_time} onChange={set("end_time")} />
          </Labeled>
          <Labeled label="Chair">
            <input className={inputCls} value={f.chair_name} onChange={set("chair_name")} />
          </Labeled>
          <Labeled label="Secretary">
            <input className={inputCls} value={f.secretary_name} onChange={set("secretary_name")} />
          </Labeled>
          <Labeled label="Agenda" span>
            <textarea
              rows={4}
              className={inputCls}
              value={f.agenda}
              onChange={set("agenda")}
              placeholder="One item per line"
            />
          </Labeled>
        </FormGrid>
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">
            Invite participants ({picked.length} selected)
          </span>
          <div className="grid max-h-48 grid-cols-1 sm:grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-border p-2">
            {ws.staff.map((s) => (
              <label key={s.staff_id} className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={picked.includes(s.staff_id)}
                  onChange={() => toggle(s.staff_id)}
                />
                {s.full_name}{" "}
                <span className="text-xs text-muted-foreground">{s.department_code ?? ""}</span>
              </label>
            ))}
          </div>
        </div>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            Schedule meeting
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ActionForm({
  ws,
  meetingId,
  onClose,
  onSaved,
}: {
  ws: OpsWorkspace;
  meetingId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState({ description: "", owner: "", due_date: "" });
  const { busy, flash, run } = useOpsAction(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const owner = ws.staff.find((s) => s.staff_id === f.owner);
    void run(async () => {
      const ok = await dbWrite(
        db.from("ops_meeting_actions").insert({
          meeting_id: meetingId,
          description: f.description.trim(),
          owner_staff_id: owner?.staff_id ?? null,
          owner_name: owner?.full_name ?? "Unassigned",
          due_date: f.due_date,
          status: "open",
        }),
      );
      if (!ok) throw new Error("The action could not be created.");
      onClose();
    }, "Action assigned.");
  };

  return (
    <Modal
      title="Assign action"
      description="The owner is notified through their progress updates; deadlines drive follow-up flags."
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <FormGrid>
          <Labeled label="Action" required span>
            <textarea
              required
              rows={2}
              className={inputCls}
              value={f.description}
              onChange={set("description")}
            />
          </Labeled>
          <Labeled label="Owner" required>
            <select required className={inputCls} value={f.owner} onChange={set("owner")}>
              <option value="">Select owner</option>
              {ws.staff.map((s) => (
                <option key={s.staff_id} value={s.staff_id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Follow-up deadline" required>
            <input
              type="date"
              required
              className={inputCls}
              value={f.due_date}
              onChange={set("due_date")}
            />
          </Labeled>
        </FormGrid>
        {flash?.tone === "error" && <Notice tone="error" text={flash.text} />}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={busy || !f.owner || !f.due_date}>
            Assign action
          </button>
        </div>
      </form>
    </Modal>
  );
}
