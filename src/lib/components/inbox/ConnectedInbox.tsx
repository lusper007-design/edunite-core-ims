import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChartNoAxesColumn,
  Pin,
  PinOff,
  Reply,
  Trash2,
  Ban,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  FileText,
  Inbox as InboxIcon,
  MessagesSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  X,
  Download,
  RefreshCw,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useRealtimeTable } from "../../use-realtime";
import {
  isVoice,
  type Quote,
  accept,
  channels,
  download,
  errorText,
  kinds,
  loadInbox,
  needsAction,
  pending,
  request,
  upload,
  validate,
  type Channel,
  type Entry,
  type Inbox,
  type Person,
  type Report,
} from "./transport";

import { Recorder, Preview, VoiceNote } from "./VoiceNote";

function Quoted({ quote, box }: { quote: Quote; box: Inbox }) {
  return (
    <blockquote className="my-1 min-w-0 rounded-lg border-l-4 border-teal-400 bg-black/10 px-3 py-2 text-xs">
      <strong className="block truncate">
        {quote.actor === box.me ? "You" : name(box, quote.actor)}
      </strong>
      <span className="line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {quote.body.slice(0, 180) || "Attachment"}
      </span>
    </blockquote>
  );
}

export type Focus = { mode: "chat" | "reports"; id?: string };
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const label: Record<string, string> = {
  submit: "Submitted",
  draft: "Draft saved",
  review: "Under review",
  approve: "Approved",
  reject: "Rejected",
  accept: "Accepted",
  return: "Returned",
  comment: "Comment",
  resubmit: "Resubmitted",
  forward: "Forwarded",
};
const name = (box: Inbox, id: string) =>
  box.people.find((p) => p.id === id)?.name ?? "Former staff member";
const updateBell = () => window.dispatchEvent(new Event("emis-inbox-read"));
const button =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50";
const field = "w-full min-w-0 rounded-lg border bg-card px-3 py-2 text-sm";
const muted = "text-sm text-muted-foreground";

function useRefresh(refresh: () => void, delay: number) {
  useRealtimeTable("emis_notifications", {
    onChange: refresh,
    onReconnect: refresh,
    initialSync: false,
  });
  useEffect(() => {
    const run = () => {
      if (!document.hidden) refresh();
    };
    run();
    const id = setInterval(run, delay);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", run);
    };
  }, [refresh, delay]);
}

function RoutePicker({
  box,
  channel,
  change,
  peer,
  choose,
  exclude = [],
}: {
  box: Inbox;
  channel: Channel;
  change: (c: Channel) => void;
  peer: string;
  choose: (p: string) => void;
  exclude?: string[];
}) {
  const people = box.people.filter((p) => p.routes.includes(channel) && !exclude.includes(p.id));
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="min-w-0">
        Channel
        <select
          className={field}
          value={channel}
          onChange={(e) => change(e.target.value as Channel)}
        >
          {Object.entries(channels)
            .filter(([key]) =>
              box.people.some((p) => p.routes.includes(key as Channel) && !exclude.includes(p.id)),
            )
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
      </label>
      <label className="min-w-0">
        Send to
        <select className={field} value={peer} onChange={(e) => choose(e.target.value)} required>
          <option value="">Select recipient</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.position || p.department}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
function Compose({
  box,
  report,
  contact,
  done,
  entries,
  reply,
  clearReply,
}: {
  box: Inbox;
  report?: Report | undefined;
  contact?: Person | undefined;
  done: (id: string) => void;
  entries: Entry[];
  reply?: Quote | undefined;
  clearReply?: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (reply) input.current?.focus();
  }, [reply]);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [action, setAction] = useState("comment");
  const [cc, setCC] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const sourceOptions = box.reports.filter(
    (r) =>
      r.reviewer === box.me &&
      r.channel === "operational" &&
      ["accepted", "approved"].includes(r.state),
  );
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const reviewing = report?.reviewer === box.me && pending(report);
  const author = report?.author === box.me;
  const draft = author && report?.state === "draft";
  const fresh = !contact && !report;
  const exclude = report
    ? [
        report.author,
        box.me,
        report.copied ?? "",
        ...entries.flatMap((e) => (e.action === "forward" ? [e.actor] : [])),
      ]
    : [box.me];
  const routingBox =
    report?.channel === "hr"
      ? {
          ...box,
          people: box.people.map((person) => ({
            ...person,
            routes: person.routes.filter((c) => c !== "operational"),
          })),
        }
      : box;
  const eligible = routingBox.people.filter((p) => !exclude.includes(p.id) && p.routes.length);
  const initial =
    (Object.keys(channels) as Channel[]).find((c) => eligible.some((p) => p.routes.includes(c))) ??
    "operational";
  const first = (c: Channel) => {
    const recipients = eligible.filter((p) => p.routes.includes(c));
    return recipients.length === 1 ? recipients[0]!.id : "";
  };
  const [channel, setChannel] = useState<Channel>(initial);
  const [peer, setPeer] = useState(first(initial));
  const [kind, setKind] = useState(kinds[initial][0]!);
  const change = (ch: Channel) => {
    setCC("");
    setSources([]);
    setChannel(ch);
    setKind(kinds[ch][0]!);
    setPeer(first(ch));
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const op = contact
    ? "send"
    : fresh || draft
      ? "submit"
      : author && report?.state === "returned"
        ? "resubmit"
        : action;
  if (
    report &&
    !reviewing &&
    (!author || (!pending(report) && !draft && report.state !== "returned"))
  )
    return (
      <div className="border-t p-4 text-center text-sm capitalize text-muted-foreground">
        {report.state} · Read only
      </div>
    );
  if (fresh && !eligible.length)
    return (
      <p className="p-6 text-sm">
        No reporting relationship is configured. Ask your Super Admin to assign a recipient in
        Organisation &amp; Access.
      </p>
    );
  async function perform(command: string) {
    if (busy || recording || (contact && !body.trim() && !files.length)) return;
    setBusy(true);
    setError("");
    try {
      const saved = await request<{ id: string }>(command, {
        id: report?.id,
        cc,
        sources,
        peer: contact?.id ?? peer,
        channel,
        replyTo: reply?.id,
        body: body.trim() || (files.some((f) => isVoice(f.name)) ? "Voice note" : ""),
        kind,
        title: title.trim(),
        from,
        to,
        files: await upload(files, !!contact),
      });
      clearReply?.();
      setBody("");
      setFiles([]);
      setAction("comment");
      done(saved.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const picker = (
    <RoutePicker
      box={routingBox}
      channel={channel}
      change={change}
      peer={peer}
      choose={(p) => {
        setPeer(p);
        setCC("");
      }}
      exclude={exclude}
    />
  );
  return (
    <form
      className={fresh ? "p-4 sm:p-6" : "border-t bg-card p-3"}
      onSubmit={(e) => {
        e.preventDefault();
        void perform((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || op);
      }}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm font-semibold">
        {fresh && (
          <>
            <h2 className="text-xl font-bold">New report</h2>
            {picker}
            {eligible.some((p) => p.id !== peer && p.routes.includes(channel)) && (
              <label className="block">
                Copy to
                <select value={cc} onChange={(e) => setCC(e.target.value)} className={field}>
                  <option value="">No additional recipient</option>
                  {eligible
                    .filter((p) => p.id !== peer && p.routes.includes(channel))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · Read only
                      </option>
                    ))}
                </select>
              </label>
            )}
            {channel === "executive" && sourceOptions.length > 0 && (
              <details>
                <summary className="cursor-pointer text-primary">
                  Consolidate reviewed reports ({sources.length})
                </summary>
                <p className="my-2 text-xs text-muted-foreground">
                  Select sources for your summary. Original files stay private.
                </p>
                <div className="max-h-36 overflow-auto">
                  {sourceOptions.map((r) => (
                    <label className="flex items-center gap-2 p-1" key={r.id}>
                      <input
                        type="checkbox"
                        checked={sources.includes(r.id)}
                        onChange={(e) =>
                          setSources(
                            e.target.checked
                              ? [...sources, r.id]
                              : sources.filter((id) => id !== r.id),
                          )
                        }
                      />
                      {r.title} · {name(box, r.author)}
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="my-2 text-primary underline"
                  onClick={() => {
                    setBody(
                      sourceOptions
                        .filter((r) => sources.includes(r.id))
                        .map((r) => r.title + " (" + r.from_date + " – " + r.to_date + ")")
                        .join("\n") +
                        "\n" +
                        body,
                    );
                  }}
                >
                  Add headings to summary
                </button>
              </details>
            )}
            <label className="block">
              Report type
              <select className={field} value={kind} onChange={(e) => setKind(e.target.value)}>
                {kinds[channel].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="block">
              Title
              <input
                className={field}
                required
                minLength={2}
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0">
                From
                <input
                  className={field}
                  type="date"
                  value={from}
                  required
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="min-w-0">
                To
                <input
                  className={field}
                  type="date"
                  min={from}
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>
          </>
        )}
        {reviewing && (
          <label className="block">
            Review action
            <select className={field} value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="comment">Comment</option>
              {report.state !== "reviewing" && <option value="review">Begin review</option>}
              <option value="return">Return for correction</option>
              <option value="accept">Accept report</option>
              {eligible.length > 0 && <option value="forward">Forward for review</option>}
              <option value="approve">Approve report</option>
              <option value="reject">Reject report</option>
            </select>
          </label>
        )}
        {action === "forward" && picker}
        {reply && (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Quoted quote={reply} box={box} />
            </div>
            <button type="button" aria-label="Cancel reply" className="p-2" onClick={clearReply}>
              <X className="size-5" />
            </button>
          </div>
        )}
        {files.map((f, i) =>
          isVoice(f.name) ? (
            <Preview key={i} file={f} remove={() => setFiles(files.filter((_, j) => i !== j))} />
          ) : (
            <button
              type="button"
              className="flex max-w-full items-center gap-2 rounded-lg bg-muted px-3 py-1.5"
              key={i}
              onClick={() => setFiles(files.filter((_, j) => i !== j))}
            >
              <span className="truncate">{f.name}</span>
              <X className="size-4 shrink-0" />
            </button>
          ),
        )}
        <div className={contact ? "flex flex-wrap items-end gap-2" : "space-y-3"}>
          <textarea
            hidden={recording}
            ref={input}
            className={
              contact
                ? "min-h-11 min-w-0 flex-1 resize-none rounded-2xl bg-muted px-3 py-3 font-normal [field-sizing:content] max-h-32"
                : field + " resize-y font-normal"
            }
            aria-label={contact ? "Message" : "Report or feedback"}
            maxLength={8000}
            rows={fresh ? 5 : contact ? 1 : 2}
            placeholder={
              contact ? "Message" : fresh ? "Write a summary or attach a document" : "Write a note…"
            }
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (contact && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div
            className={
              contact
                ? recording
                  ? "flex min-w-0 flex-wrap items-center gap-1"
                  : "flex items-center gap-1"
                : "flex flex-wrap items-center gap-2"
            }
          >
            <input
              type="file"
              hidden
              multiple
              accept={accept}
              ref={fileInput}
              onChange={(e) => {
                try {
                  const next = [...files, ...Array.from(e.target.files ?? [])];
                  validate(next, !!contact);
                  setFiles(next);
                  setError("");
                } catch (err) {
                  setError(errorText(err));
                }
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className={
                recording
                  ? "hidden"
                  : "mr-auto flex items-center gap-1 rounded-lg p-2 hover:bg-muted"
              }
              disabled={recording}
              title="Up to 5 files, 15 MB each"
              aria-label="Attach documents"
              onClick={() => fileInput.current?.click()}
            >
              <Paperclip className="size-5" />
              {!contact && <span className="hidden sm:inline">Attach</span>}
            </button>
            {contact && box.pins && !files.length && (
              <Recorder
                onFile={(file) => setFiles([file])}
                onBusy={setRecording}
                onError={setError}
              />
            )}
            {(fresh || draft) && (
              <button type="submit" value="draft" className="rounded-lg border px-3 py-2">
                Save draft
              </button>
            )}
            <button
              type="submit"
              value={op}
              style={recording ? { display: "none" } : undefined}
              aria-label={contact ? "Send" : undefined}
              className={
                contact
                  ? "grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
                  : button
              }
              disabled={
                busy ||
                recording ||
                (!body.trim() && !files.length && ["send", "comment", "resubmit"].includes(op)) ||
                (!body.trim() && ["reject", "return"].includes(op))
              }
            >
              {contact
                ? null
                : busy
                  ? "Saving…"
                  : (
                      {
                        send: "Send",
                        submit: "Submit",
                        resubmit: "Resubmit",
                        review: "Begin review",
                        comment: "Reply",
                        return: "Return",
                        accept: "Accept",
                        approve: "Approve",
                        reject: "Reject",
                        forward: "Forward",
                      } as Record<string, string>
                    )[op]}
              <Send className="size-4" />
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
    </form>
  );
}

function Thread({
  box,
  report,
  contact,
  refresh,
  back,
}: {
  box: Inbox;
  report?: Report | undefined;
  contact?: Person | undefined;
  refresh: () => void;
  back: () => void;
}) {
  const [reply, setReply] = useState<Quote>();
  const [pinning, setPinning] = useState(false);
  const pinned = !!contact && box.pins?.includes(contact.id);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [deleteId, setDeleteId] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const selectedMessage = entries.find((e) => e.id === deleteId);
  const recallable = selectedMessage?.actor === box.me && !selectedMessage.deleted;
  const windowSize = useRef(60);
  const [hasOlder, setOlder] = useState(true);
  const limit = 60;
  const [ready, setReady] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const serial = useRef(0);
  const load = useCallback(async () => {
    if (document.hidden) return;
    const token = ++serial.current;
    try {
      // Refresh the loaded window, including earlier pages. Never merge stale
      // message bodies or quotes back into a conversation after a recall.
      let data: Entry[] = [];
      let more = false;
      do {
        const size = Math.min(windowSize.current - data.length, 500);
        const page = await request<Entry[]>(contact ? "chat" : "history", {
          id: report?.id,
          peer: contact?.id,
          limit: size,
          before: data[0]?.created,
          beforeId: data[0]?.id,
        });
        if (token !== serial.current) return;
        more = !!contact && page.length === size;
        data = [...page, ...data];
      } while (more && data.length < windowSize.current);
      setOlder(more);
      setEntries(data);
      setReply((prev) =>
        prev && data.some((item) => item.id === prev.id && !item.deleted) ? prev : undefined,
      );
      setReady(true);
      setError("");
    } catch (e) {
      if (token === serial.current) setError(errorText(e));
    }
  }, [contact?.id, report?.id]);
  useRefresh(load, 12000);
  const last = entries.at(-1)?.id;
  useEffect(() => {
    if (ready) {
      updateBell();
      refresh();
    }
  }, [ready, refresh, last]);
  useEffect(() => {
    if (area.current) area.current.scrollTop = area.current.scrollHeight;
  }, [last]);
  async function removeMessage(scope: "me" | "everyone") {
    if (!contact || !selectedMessage || deleting) return;
    const id = selectedMessage.id;
    setDeleting(true);
    try {
      await request("delete_message", { id, scope });
      // Remove sensitive content immediately, even if reloading fails.
      setEntries((previous) =>
        previous.flatMap((item) => {
          if (item.id === id)
            return scope === "me"
              ? []
              : [
                  {
                    ...item,
                    deleted: true,
                    body: "This message was deleted",
                    quote: null,
                    files: null,
                  },
                ];
          return [item.quote?.id === id ? { ...item, quote: null } : item];
        }),
      );
      setReply((prev) => (prev?.id === id ? undefined : prev));
      setDeleteId(undefined);
      updateBell();
      refresh();
      void load();
      toast.success(scope === "me" ? "Deleted for you" : "Deleted for everyone");
    } catch {
      toast.error("Could not delete this message. Refresh and try again.");
    } finally {
      setDeleting(false);
    }
  }
  const done = () => {
    void load();
    refresh();
  };
  return (
    <div
      className={
        contact
          ? "emis-conversation flex min-w-0 flex-col"
          : "flex h-[min(76dvh,800px)] min-h-[29rem] min-w-0 flex-col"
      }
    >
      <div className="flex items-center gap-2 border-b px-3 py-3">
        <button onClick={back} className="rounded-lg p-2 hover:bg-muted" aria-label="Back to list">
          <ArrowLeft className="size-5" />
        </button>
        {contact && (
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-100 font-bold text-teal-900"
          >
            {contact.name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold">{contact?.name ?? report?.title}</h3>
          <p className="break-words text-xs text-muted-foreground">
            {contact
              ? [contact.position, contact.department].filter(Boolean).join(" · ")
              : report &&
                [report.kind, report.state, report.from_date + " – " + report.to_date].join(" · ")}
          </p>
          {report && (
            <p className="text-xs text-muted-foreground">
              {name(box, report.author)} → {name(box, report.reviewer)}
              {report.copied ? " · Copy to " + name(box, report.copied) : ""}
              {report.included ? " · " + report.included + " sources" : ""}
            </p>
          )}
        </div>
        {contact && box.pins && (
          <button
            type="button"
            disabled={pinning}
            title={pinned ? "Unpin chat" : "Pin chat"}
            aria-label={pinned ? "Unpin chat" : "Pin chat"}
            className="ml-auto rounded-full p-3 text-primary hover:bg-muted"
            onClick={async () => {
              setPinning(true);
              try {
                await request("pin", { peer: contact.id, pinned: !pinned });
                refresh();
              } catch (err) {
                toast.error(errorText(err));
              } finally {
                setPinning(false);
              }
            }}
          >
            {pinned ? <PinOff className="size-5" /> : <Pin className="size-5" />}
          </button>
        )}
      </div>
      <div
        ref={area}
        className="min-h-28 flex-1 space-y-3 overflow-y-auto bg-slate-100 p-3 dark:bg-slate-950 sm:p-5"
        role="log"
      >
        {contact && entries.length >= limit && hasOlder && (
          <button
            className={muted}
            onClick={() => {
              windowSize.current += limit;
              void load();
            }}
          >
            Earlier messages
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {!error && entries.length === 0 && (
          <p className="py-5 text-center text-sm text-muted-foreground">
            {ready ? "Start the conversation" : "Loading…"}
          </p>
        )}
        {entries.map((e, i, all) => {
          const mine = e.actor === box.me;
          return (
            <div key={e.id}>
              {(!i ||
                new Date(all[i - 1]!.created).toDateString() !==
                  new Date(e.created).toDateString()) && (
                <div className="mx-auto my-4 w-fit rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
                  {new Date(e.created).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </div>
              )}
              <div
                data-direction={mine ? "sent" : "received"}
                className={`flex items-center gap-1 ${mine ? "flex-row-reverse" : ""}`}
              >
                <div
                  className={`min-w-0 max-w-[85%] rounded-2xl border px-3.5 py-2.5 shadow-sm sm:max-w-[75%] ${mine ? "rounded-br-sm border-teal-800 bg-teal-800 text-white" : "rounded-bl-sm bg-card text-foreground"}`}
                >
                  {contact && (
                    <strong
                      className={`mb-1 block truncate text-xs ${mine ? "text-teal-100" : "text-primary"}`}
                    >
                      {mine ? "You" : contact.name}
                    </strong>
                  )}
                  {e.quote && <Quoted box={box} quote={e.quote} />}
                  {e.action && (
                    <div className="mb-1 text-xs font-bold">
                      {name(box, e.actor)} · {label[e.action]}
                      {e.action === "forward" && e.target ? " to " + name(box, e.target) : ""}
                    </div>
                  )}
                  {e.deleted && (
                    <p className="flex items-center gap-1.5 text-sm italic">
                      <Ban className="size-4 shrink-0" />
                      {mine ? "You deleted this message" : "This message was deleted"}
                    </p>
                  )}
                  {!e.deleted && e.body && (
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed [overflow-wrap:anywhere]">
                      {e.body}
                    </p>
                  )}
                  {e.files?.map((f) =>
                    isVoice(f.path) ? (
                      <VoiceNote key={f.path} path={f.path} />
                    ) : (
                      <button
                        type="button"
                        className="my-1 flex w-full min-w-0 items-center gap-2 rounded-lg border bg-card p-2 text-left text-sm text-foreground"
                        key={f.path}
                        onClick={() => void download(f).catch((err) => toast.error(errorText(err)))}
                      >
                        <FileText className="size-5 shrink-0" />
                        <span className="min-w-0 flex-1 break-all">{f.filename}</span>
                        <Download className="size-4 shrink-0" />
                      </button>
                    ),
                  )}
                  <div className="mt-1 flex items-center justify-end gap-1 text-[11px] opacity-80">
                    {new Date(e.created).toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {contact &&
                      !e.deleted &&
                      mine &&
                      (e.read_at ? (
                        <CheckCheck aria-label="Read" className="size-4 text-cyan-200" />
                      ) : (
                        <Check aria-label="Sent" className="size-4" />
                      ))}
                  </div>
                </div>
                {contact && (
                  <div className="flex shrink-0 flex-col">
                    {box.pins && !e.deleted && (
                      <button
                        aria-label="Reply to message"
                        title="Reply"
                        className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-primary"
                        onClick={() => setReply(e)}
                      >
                        <Reply className="size-4" />
                      </button>
                    )}
                    {box.canDelete && (
                      <button
                        type="button"
                        aria-label="Delete message"
                        title="Delete message"
                        className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-destructive"
                        onClick={() => setDeleteId(e.id)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {contact && (
        <AlertDialog
          open={!!selectedMessage}
          onOpenChange={(open) => {
            if (!open && !deleting) setDeleteId(undefined);
          }}
        >
          <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl p-5">
            <AlertDialogTitle>Delete message?</AlertDialogTitle>
            <AlertDialogDescription>
              {recallable
                ? "Delete for everyone removes the message and attachments from both chats. Saved copies may remain."
                : "This removes the message from your chat only."}
            </AlertDialogDescription>
            <div className="grid gap-2">
              {recallable && (
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-destructive px-3 font-semibold text-destructive-foreground"
                  disabled={deleting}
                  onClick={() => void removeMessage("everyone")}
                >
                  Delete for everyone
                </button>
              )}
              <button
                type="button"
                className="min-h-11 rounded-lg border px-3 font-semibold"
                disabled={deleting}
                onClick={() => void removeMessage("me")}
              >
                Delete for me
              </button>
              <AlertDialogCancel className="mt-0 min-h-11 border-0 shadow-none" disabled={deleting}>
                Cancel
              </AlertDialogCancel>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {ready && (
        <div className="max-h-[48%] overflow-auto">
          <Compose
            reply={reply}
            clearReply={() => setReply(undefined)}
            box={box}
            report={report}
            contact={contact}
            done={done}
            entries={entries}
          />
        </div>
      )}
    </div>
  );
}
export function ConnectedInbox({ focus = { mode: "reports" } }: { focus?: Focus }) {
  const [mode, setMode] = useState(focus.mode);
  const [insights, showInsights] = useState(false);
  const [selected, select] = useState(focus.id ?? "");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [box, setBox] = useState<Inbox>();
  const [error, setError] = useState("");
  const serial = useRef(0);
  const refresh = useCallback(async () => {
    const token = ++serial.current;
    try {
      const data = await loadInbox();
      if (token === serial.current) {
        setBox(data);
        setError(data.historyError ? "Earlier reports could not be loaded. Refresh to retry." : "");
      }
    } catch (e) {
      if (token === serial.current) {
        setError(errorText(e));
        if (e instanceof Error && e.name === "AccessDenied") setBox(undefined);
      }
    }
  }, []);
  useRefresh(refresh, 20000);
  if (!box)
    return (
      <div className="rounded-xl border bg-card p-6 text-sm">
        {error || "Opening inbox…"}
        {error && (
          <button className="ml-3 text-primary underline" onClick={refresh}>
            Retry
          </button>
        )}
      </div>
    );
  const chat = mode === "chat";
  const contact = chat ? box.people.find((p) => p.id === selected) : undefined;
  const report = !chat ? box.reports.find((r) => r.id === selected) : undefined;
  const stats = new Map(box.chats.map((c) => [c.person, c]));
  const pins = new Set(box.pins);
  const people = box.people
    .filter((p) => p.id !== box.me)
    .sort(
      (a, b) =>
        Number(pins.has(b.id)) - Number(pins.has(a.id)) ||
        (stats.get(b.id)?.latest ?? "").localeCompare(stats.get(a.id)?.latest ?? ""),
    );
  const matches = (...parts: unknown[]) =>
    parts.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const unread = (p: Person) => !!stats.get(p.id)?.unread;
  const contacts = people.filter(
    (p) =>
      matches(p.name, p.department, p.position) &&
      (filter === "All" || (filter === "Unread" ? unread(p) : pins.has(p.id))),
  );
  const chatFilters = [
    ["All", people.length],
    ["Unread", people.filter(unread).length],
    ["Pinned", people.filter((p) => pins.has(p.id)).length],
  ] as const;
  const reports = box.reports.filter(
    (r) =>
      matches(r.title, r.kind, name(box, r.author), name(box, r.reviewer), r.state) &&
      (filter === "All" ||
        (filter === "To do" && needsAction(r, box.me)) ||
        (filter === "Sent" && r.author === box.me && r.state !== "draft") ||
        (filter === "Drafts" && r.state === "draft") ||
        (filter === "Closed" &&
          ["accepted", "approved", "rejected", "closed", "reviewed"].includes(r.state))),
  );
  const tabs = [
    ["reports", "Reports", InboxIcon, box.reports.filter((r) => needsAction(r, box.me)).length],
    ["chat", "Messages", MessagesSquare, box.chats.reduce((n, c) => n + c.unread, 0)],
  ] as const;
  const row = (active: boolean) =>
    "flex w-full min-w-0 items-center gap-3 border-l-[3px] px-3 py-3 text-left hover:bg-muted " +
    (active ? "border-primary bg-primary/10" : "border-transparent");
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm">
      {error && (
        <p role="alert" className="px-4 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1 border-b p-2">
        {tabs.map(([id, title, Icon, count]) => (
          <button
            key={id}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-bold text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground sm:px-4"
            aria-pressed={mode === id}
            onClick={() => {
              setMode(id);
              select("");
              setSearch("");
              setFilter("All");
            }}
          >
            <Icon className="size-4" />
            {title}
            {count > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                {count}
              </span>
            )}
          </button>
        ))}
        {chat && box.activity && (
          <button
            type="button"
            title="My messaging activity"
            aria-label="My messaging activity"
            aria-expanded={insights}
            className="ml-auto rounded-lg p-2 text-primary hover:bg-muted aria-expanded:bg-primary/10"
            onClick={() => showInsights(!insights)}
          >
            <ChartNoAxesColumn className="size-5" />
          </button>
        )}
        <button
          className={`rounded-lg p-2 hover:bg-muted ${chat && box.activity ? "" : "ml-auto"}`}
          aria-label="Refresh inbox"
          onClick={refresh}
        >
          <RefreshCw className="size-4" />
        </button>
        {!chat && (
          <button className={button} onClick={() => select("new")}>
            <Plus className="size-4" />
            New report
          </button>
        )}
      </div>
      {chat && insights && box.activity && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b bg-muted/50 px-4 py-3 text-sm">
          <span className="font-semibold">My last 7 days</span>
          <span>
            <strong>{box.activity.sent}</strong> sent
          </span>
          <span>
            <strong>{box.activity.received}</strong> received
          </span>
        </div>
      )}
      <div className="grid min-w-0 md:grid-cols-[minmax(16rem,30%)_minmax(0,1fr)]">
        <div className={`min-w-0 border-r ${selected ? "hidden md:block" : ""}`}>
          <div className="space-y-2 border-b p-3">
            <label className="flex items-center gap-2 rounded-lg bg-muted px-3">
              <Search className="size-4" />
              <input
                className="h-10 min-w-0 flex-1 bg-transparent text-sm"
                aria-label="Search inbox"
                type="search"
                placeholder={chat ? "Find a colleague" : "Find a report"}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            {chat && (
              <div className="flex flex-wrap gap-1">
                {chatFilters
                  .filter(([key]) => key !== "Pinned" || box.pins)
                  .map(([key, count]) => (
                    <button
                      key={key}
                      aria-pressed={filter === key}
                      onClick={() => setFilter(key)}
                      className="rounded-full bg-muted px-2.5 py-2 text-xs font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    >
                      {key} {count}
                    </button>
                  ))}
              </div>
            )}
            {!chat && (
              <div className="flex flex-wrap gap-1">
                {["All", "To do", "Sent", "Drafts", "Closed"].map((f) => (
                  <button
                    className="rounded-md px-2 py-1.5 text-xs font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    key={f}
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div
            className={
              chat && selected
                ? "max-h-[max(14rem,calc(100dvh-23rem))] divide-y overflow-auto"
                : "max-h-[62dvh] divide-y overflow-auto"
            }
          >
            {chat
              ? contacts.map((p) => (
                  <button
                    key={p.id}
                    className={row(p.id === selected)}
                    onClick={() => select(p.id)}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-100 text-sm font-extrabold text-teal-900">
                      {p.name
                        .split(" ")
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1">
                        <strong className="truncate text-sm">{p.name}</strong>
                        {pins.has(p.id) && (
                          <Pin
                            aria-label="Pinned"
                            className="size-3 shrink-0 fill-primary text-primary"
                          />
                        )}
                        {stats.get(p.id)?.latest && (
                          <time className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                            {stamp(stats.get(p.id)!.latest)}
                          </time>
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {stats.get(p.id)?.preview !== undefined
                          ? (stats.get(p.id)?.mine ? "You · " : "") +
                            (stats.get(p.id)?.preview || "Attachment")
                          : p.position || p.department}
                      </span>
                    </span>
                    {!!stats.get(p.id)?.unread && (
                      <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">
                        {stats.get(p.id)?.unread}
                      </span>
                    )}
                  </button>
                ))
              : reports.map((r) => (
                  <button
                    key={r.id}
                    className={row(r.id === selected)}
                    onClick={() => select(r.id)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs text-muted-foreground">
                        {r.author === box.me
                          ? "To " + (r.archive?.recipient_name || name(box, r.reviewer))
                          : name(box, r.author)}
                      </span>
                      <strong className="my-1 block truncate text-sm">{r.title}</strong>
                      <span className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span
                          className={
                            needsAction(r, box.me)
                              ? "font-bold text-primary capitalize"
                              : "capitalize"
                          }
                        >
                          {r.state}
                        </span>
                        <span className="text-muted-foreground">{stamp(r.updated)}</span>
                      </span>
                    </span>
                  </button>
                ))}
            {!(chat ? contacts.length : reports.length) && (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {search
                  ? "No matches"
                  : chat
                    ? filter === "Unread"
                      ? "All caught up"
                      : filter === "Pinned"
                        ? "Open a chat and tap the pin to keep it here."
                        : "No available contacts"
                    : "No reports here yet"}
              </p>
            )}
          </div>
        </div>
        <div className={`min-w-0 ${!selected ? "hidden md:block" : ""}`}>
          {selected === "new" && !chat ? (
            <>
              <button
                className="ml-4 mt-3 flex items-center gap-2 text-sm"
                onClick={() => select("")}
              >
                <ArrowLeft className="size-4" />
                Cancel
              </button>
              <Compose
                box={box}
                entries={[]}
                done={(id) => {
                  setFilter("All");
                  setSearch("");
                  refresh();
                  select(id);
                }}
              />
            </>
          ) : report?.archive ? (
            <article className="space-y-4 break-words p-5 text-sm">
              <button onClick={() => select("")} className="flex items-center gap-2">
                <ArrowLeft className="size-4" />
                Back to list
              </button>
              <p className={muted}>
                Earlier {report.kind.toLowerCase()} · {report.state}
              </p>
              <h2 className="text-xl font-bold">{report.title}</h2>
              <p>
                {report.archive.reference} · {report.archive.period_label} · {stamp(report.updated)}
              </p>
              <p>To {report.archive.recipient_name || name(box, report.reviewer)}</p>
              {Object.entries({
                Summary:
                  "summary" in report.archive
                    ? report.archive.summary
                    : report.archive.executive_summary,
                Achievements:
                  "achievements" in report.archive
                    ? report.archive.achievements
                    : report.archive.key_achievements,
                Challenges: report.archive.challenges,
                ["next_steps" in report.archive ? "Next steps" : "Resource needs"]:
                  "next_steps" in report.archive
                    ? report.archive.next_steps
                    : report.archive.resource_needs,
                Feedback: report.archive.feedback,
              }).map(
                ([heading, value]) =>
                  value && (
                    <div key={heading}>
                      <h3 className="font-bold">{heading}</h3>
                      <p className="whitespace-pre-wrap">{value}</p>
                    </div>
                  ),
              )}
            </article>
          ) : report || contact ? (
            <Thread
              key={mode + selected}
              contact={contact}
              report={report}
              box={box}
              back={() => select("")}
              refresh={refresh}
            />
          ) : (
            <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-4 text-center text-muted-foreground">
              <MessagesSquare className="size-10" />
              <p className="text-sm">
                {selected
                  ? "This item is unavailable."
                  : chat
                    ? "Choose a colleague to start a conversation."
                    : "Select a report to view its history."}
              </p>
              {selected && (
                <button className={button} onClick={() => select("")}>
                  Back
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function TeamActions({ open }: { open: (to: Focus) => void }) {
  const [counts, setCounts] = useState<number[]>([]);
  const load = useCallback(async () => {
    try {
      const data = await request<{ reports: number; messages: number }>("summary");
      setCounts([data.reports, data.messages]);
    } catch {
      setCounts([]);
    }
  }, []);
  useRefresh(load, 60000);
  return (
    <div className="emis-actions grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
      {(
        [
          ["Reports", "Awaiting action", InboxIcon, "reports", "bg-sky-100 text-sky-800"],
          ["Messages", "Unread", MessagesSquare, "chat", "bg-teal-100 text-teal-800"],
          ["New report", "Choose a recipient", Plus, "reports", "bg-white/15 text-white"],
        ] as const
      ).map(([title, desc, Icon, mode, tone], i) => (
        <button
          key={title}
          onClick={() => open(i === 2 ? { mode, id: "new" } : { mode })}
          className={`flex min-w-0 items-center gap-2 rounded-xl border p-3 text-left sm:gap-3 sm:p-4 ${i === 2 ? "col-span-2 sm:col-span-1 border-transparent bg-teal-800 text-white hover:bg-teal-900" : "bg-card hover:border-primary"}`}
        >
          <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
            <Icon className="size-5" />
          </span>
          <span className="min-w-0">
            <strong className="block text-sm">{title}</strong>
            <span className={`block text-xs ${i === 2 ? "text-teal-50" : "text-muted-foreground"}`}>
              {i === 2 ? desc : counts[i] !== undefined ? desc + " · " + counts[i] : ""}
            </span>
          </span>
          <ArrowRight className="ml-auto hidden size-4 opacity-70 sm:block" />
        </button>
      ))}
    </div>
  );
}
