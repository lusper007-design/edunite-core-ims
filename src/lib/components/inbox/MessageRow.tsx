import { useState } from "react";
import { Check, CheckCheck, Download, FileText, Reply, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  download,
  errorText,
  isVoice,
  type Entry,
  type Inbox,
  type Person,
  type Quote,
} from "./transport";
import { VoiceNote } from "./VoiceNote";

export type DeleteScope = "me" | "everyone";

function Quoted({ quote, nameOf }: { quote: Quote; nameOf: (id: string) => string }) {
  return (
    <blockquote className="my-1 min-w-0 rounded-lg border-l-4 border-teal-400 bg-black/10 px-3 py-2 text-xs">
      <strong className="block truncate">{nameOf(quote.actor)}</strong>
      <span className="line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {quote.body.slice(0, 180) || "Attachment"}
      </span>
    </blockquote>
  );
}

export function MessageRow({
  entry,
  box,
  contact,
  mine,
  showDate,
  label,
  nameOf,
  onReply,
  onDelete,
}: {
  entry: Entry;
  box: Inbox;
  contact?: Person | undefined;
  mine: boolean;
  showDate: boolean;
  label: Record<string, string>;
  nameOf: (id: string) => string;
  onReply: () => void;
  onDelete: (scope: DeleteScope) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const deleted = !!entry.deleted;
  const canDelete = !!box.canDelete && !deleted;

  const remove = (scope: DeleteScope) => {
    setBusy(true);
    onDelete(scope);
    setConfirming(false);
    setBusy(false);
  };

  return (
    <div>
      {showDate && (
        <div className="mx-auto my-4 w-fit rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
          {new Date(entry.created).toLocaleDateString("en-GB", {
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
          className={`min-w-0 max-w-[85%] rounded-2xl border px-3.5 py-2.5 shadow-sm sm:max-w-[75%] ${
            mine
              ? "rounded-br-sm border-teal-800 bg-teal-800 text-white"
              : "rounded-bl-sm bg-card text-foreground"
          }`}
        >
          {contact && (
            <strong
              className={`mb-1 block truncate text-xs ${mine ? "text-teal-100" : "text-primary"}`}
            >
              {mine ? "You" : contact.name}
            </strong>
          )}
          {entry.quote && !deleted && <Quoted quote={entry.quote} nameOf={nameOf} />}
          {entry.action && (
            <div className="mb-1 text-xs font-bold">
              {nameOf(entry.actor)} · {label[entry.action] ?? entry.action}
              {entry.action === "forward" && entry.target ? " to " + nameOf(entry.target) : ""}
            </div>
          )}
          {entry.body && (
            <p
              className={`whitespace-pre-wrap text-[15px] leading-relaxed [overflow-wrap:anywhere] ${
                deleted ? "italic opacity-70" : ""
              }`}
            >
              {entry.body}
            </p>
          )}
          {!deleted &&
            entry.files?.map((f) =>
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
            {new Date(entry.created).toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
            })}
            {contact &&
              mine &&
              (entry.read_at ? (
                <CheckCheck aria-label="Read" className="size-4 text-cyan-200" />
              ) : (
                <Check aria-label="Sent" className="size-4" />
              ))}
          </div>
        </div>
        {contact && box.pins && !deleted && (
          <div className="flex shrink-0 flex-col items-center gap-1">
            {!confirming && (
              <button
                aria-label="Reply to message"
                title="Reply"
                className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-primary"
                onClick={onReply}
              >
                <Reply className="size-4" />
              </button>
            )}
            {canDelete && !confirming && (
              <button
                aria-label="Delete message"
                title={mine ? "Delete message" : "Delete for me"}
                className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-destructive"
                onClick={() => (mine ? setConfirming(true) : remove("me"))}
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>
      {confirming && (
        <div
          className={`mt-1 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 text-xs shadow-sm ${
            mine ? "ml-auto justify-end" : ""
          }`}
        >
          <span className="text-muted-foreground">Delete this message?</span>
          <button
            type="button"
            disabled={busy}
            className="rounded-md border px-2 py-1 font-semibold hover:bg-muted disabled:opacity-60"
            onClick={() => remove("me")}
          >
            For me
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-md bg-destructive px-2 py-1 font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-60"
            onClick={() => remove("everyone")}
          >
            For everyone
          </button>
          <button
            type="button"
            aria-label="Cancel"
            className="grid size-6 place-items-center rounded-md hover:bg-muted"
            onClick={() => setConfirming(false)}
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
