import { useTaskSync } from "@/lib/use-task-sync";
/**
 * Executive Assistant workspace root — loads the EA's persisted records once and
 * routes between the six launcher applications. Failed loads show an error with
 * retry; they never render fabricated zeros.
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { loadEaWorkspace, type EaWorkspaceData } from "./EaShared";
import { EaOverview } from "./EaOverview";
import { EaIncomingReports } from "./EaIncomingReports";
import { EaMeetingMinutes } from "./EaMeetingMinutes";
import { EaBriefings } from "./EaBriefings";
import { EaTasks } from "./EaTasks";
import { EaMessages } from "./EaMessages";
import type { EaViewId } from "../exec-assistant-apps";

interface EaWorkspaceProps {
  activeSection?: EaViewId;
  onSectionChange?: (view: EaViewId) => void;
}

export function EaWorkspace({ activeSection, onSectionChange }: EaWorkspaceProps = {}) {
  const [internalView, setInternalView] = useState<EaViewId>("overview");
  const view = activeSection ?? internalView;

  const setView = useCallback(
    (v: EaViewId) => {
      setInternalView(v);
      onSectionChange?.(v);
    },
    [onSectionChange],
  );

  const [data, setData] = useState<EaWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await loadEaWorkspace());
    } catch (err) {
      setData(null);
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not load the Executive Assistant workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useTaskSync(load);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted-foreground">
        Loading workspace…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-5 space-y-3">
        <p className="text-sm font-semibold text-destructive">
          Workspace data could not be loaded.
        </p>
        <p className="text-sm text-muted-foreground break-words">{error ?? "Unknown error"}</p>
        <button
          onClick={() => {
            setLoading(true);
            void load();
          }}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <RefreshCw className="w-4 h-4" /> Try again
        </button>
      </div>
    );
  }

  const refresh = () => void load();

  return (
    <div className="space-y-5">
      {view === "overview" && <EaOverview data={data} onNavigate={setView} />}
      {view === "reports" && <EaIncomingReports data={data} onRefresh={refresh} />}
      {view === "minutes" && <EaMeetingMinutes data={data} onRefresh={refresh} />}
      {view === "briefings" && <EaBriefings data={data} onRefresh={refresh} />}
      {view === "tasks" && <EaTasks data={data} onRefresh={refresh} />}
      {view === "messages" && <EaMessages />}
    </div>
  );
}
