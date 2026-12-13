import { useEffect, useRef, useState, type ReactNode } from "react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../ims-context";

type Props<T> = {
  section: string;
  rows: T[];
  entry: (row: T) => string;
  children: (visible: T[], remove: (row: T, label: string) => ReactNode) => ReactNode;
  enabled?: boolean;
};

export function HistoryView<T>(props: Props<T>) {
  const { currentUser } = useIMS();
  if (props.enabled === false || !props.rows.length) return props.children(props.rows, () => null);
  return (
    <PersonalList
      key={JSON.stringify([currentUser.id, currentUser.employeeId, props.section])}
      {...props}
    />
  );
}

async function historyKeys(
  section: string,
  action: "list" | "hide" | "restore",
  entries: string[] = [],
) {
  const { data, error } = await supabase.rpc("emis_personal_history", {
    p_section: section,
    p_action: action,
    p_entries: entries,
  });
  if (error || !data) throw error;
  return new Set(data);
}

function PersonalList<T>({ section, rows, entry, children }: Props<T>) {
  const [hidden, setHidden] = useState(new Set<string>());
  const [pending, setPending] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  useEffect(() => {
    const refresh = () => {
      const id = ++version.current;
      void historyKeys(section, "list")
        .then((keys) => {
          if (id === version.current) setHidden(keys);
        })
        .catch(() => {
          /* Keep source records accessible when preferences cannot load. */
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      ++version.current;
      window.removeEventListener("focus", refresh);
    };
  }, [section]);
  const visible = rows.filter((row) => !hidden.has(entry(row)));
  const cleared = rows.filter((row) => hidden.has(entry(row))).map(entry);
  async function change(action: "hide" | "restore", keys: string[]) {
    setBusy(true);
    setPending(null);
    ++version.current;
    try {
      const updated = await historyKeys(section, action, keys);
      ++version.current;
      setHidden(updated);
      if (action === "hide")
        toast.success("Removed from your history", {
          duration: 8000,
          action: { label: "Undo", onClick: () => void change("restore", keys) },
        });
    } catch {
      toast.error("Could not update your history. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const remove = (row: T, label: string) => (
    <button
      type="button"
      className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      aria-label={"Remove from history: " + label}
      title="Remove from my history"
      disabled={busy || !!pending}
      onClick={() => void change("hide", [entry(row)])}
    >
      <X className="size-4" />
    </button>
  );
  const button =
    "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold disabled:opacity-50";
  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-x-2 text-muted-foreground">
        {pending ? (
          <>
            <p className="w-full text-sm text-foreground">
              Clear these entries from your view? Records and approvals stay intact.
            </p>
            <button type="button" className={button} onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={button + " text-destructive"}
              onClick={() => void change("hide", pending)}
            >
              Yes, clear all
            </button>
          </>
        ) : (
          <>
            {cleared.length > 0 && (
              <button
                type="button"
                className={button + " text-primary"}
                disabled={busy}
                onClick={() => void change("restore", cleared)}
              >
                <RotateCcw className="size-4" />
                Restore ({cleared.length})
              </button>
            )}
            {visible.length > 0 && (
              <button
                type="button"
                className={button + " hover:text-destructive"}
                disabled={busy}
                onClick={() => setPending(visible.map(entry))}
              >
                <Trash2 className="size-4" />
                Clear all
              </button>
            )}
          </>
        )}
      </div>
      {visible.length ? (
        children(visible, remove)
      ) : (
        <p role="status" className="py-4 text-center text-sm text-muted-foreground">
          History cleared for you.
        </p>
      )}
    </>
  );
}
