import { useEffect, useState } from "react";
import { Check, Grid2X2, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import type { LauncherModule } from "./Navigation";

export type WorkspaceApp = Omit<LauncherModule, "children"> & {
  group?: string | undefined;
  active: boolean;
  open: () => void;
};

export function WorkspaceLauncher({ apps }: { apps: WorkspaceApp[] }) {
  const [opened, setOpened] = useState(false);
  const [query, setQuery] = useState("");
  function changeOpen(next: boolean) {
    setOpened(next);
    if (!next) setQuery("");
  }
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "k" ||
        event.defaultPrevented ||
        document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')
      )
        return;
      event.preventDefault();
      setOpened(true);
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const results = apps.filter((app) =>
    terms.every((term) => [app.group, app.label].join(" ").toLowerCase().includes(term)),
  );
  function select(app: Pick<WorkspaceApp, "open">) {
    changeOpen(false);
    app.open();
  }
  return (
    <Dialog open={opened} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex h-10 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          aria-label="Applications"
          aria-keyshortcuts="Control+k Meta+k"
        >
          <Grid2X2 className="size-5" />
          <span className="hidden sm:inline">Apps</span>
          <kbd className="hidden lg:inline rounded border border-current/40 px-1 text-xs">
            Ctrl K
          </kbd>
        </button>
      </DialogTrigger>
      <DialogContent className="w-[min(94vw,44rem)] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl bg-card p-0 sm:p-0">
        <div className="border-b p-5">
          <DialogTitle>Applications</DialogTitle>
          <DialogDescription className="sr-only">
            Search your available applications. Press Enter to open the first match.
          </DialogDescription>
          <label className="mt-4 flex items-center gap-2 rounded-lg border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search className="size-4 text-muted-foreground" />
            <input
              type="search"
              autoComplete="off"
              aria-label="Search applications"
              placeholder="Search applications"
              className="h-11 min-w-0 flex-1 bg-transparent outline-none"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && results[0])
                  select(results[0]);
              }}
            />
          </label>
        </div>
        <div className="max-h-[55dvh] overflow-y-auto overscroll-contain p-3">
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4">
            {results.map(({ icon: Icon, ...app }) => (
              <button
                key={app.id}
                type="button"
                aria-current={app.active ? "page" : undefined}
                onClick={() => select(app)}
                className="relative flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl p-2 text-sm font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:bg-primary/10"
              >
                {app.active && <Check className="absolute top-2 right-2 size-4 text-primary" />}
                <span
                  className={`grid size-11 place-items-center rounded-xl shadow-sm ${app.tile}`}
                >
                  <Icon className="size-6" />
                </span>
                <span>
                  {app.group && <small className="block text-muted-foreground">{app.group}</small>}
                  {app.label}
                </span>
              </button>
            ))}
          </div>
          {!results.length && (
            <div role="status" className="py-8 text-center text-sm">
              No matching applications.{" "}
              <button onClick={() => setQuery("")} className="font-bold text-primary underline">
                Clear search
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
