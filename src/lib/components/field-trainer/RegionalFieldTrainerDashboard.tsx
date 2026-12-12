import { PrivateMessaging } from "../staff/PrivateMessaging";
/**
 * Regional Field Trainer Dashboard root — resolves the trainer's verified
 * context once, then routes between the launcher applications. National
 * Coordinator-only views (coordination) are gated on the resolved context.
 * Failed context loads show an error with retry; never fabricated zeros.
 */
import { useCallback, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useFieldTrainerContext } from "./RftShared";
import { RftOverview } from "./RftOverview";
import { RftTraining } from "./RftTraining";
import { RftStories } from "./RftStories";
import { RftIssues } from "./RftIssues";
import { RftReports } from "./RftReports";
import { RftMessages } from "./RftMessages";
import { RftAssignments } from "./RftAssignments";
import { RftCoordination } from "./RftCoordination";
import { RftPerformance } from "./RftPerformance";
import type { RftViewId } from "../field-trainer-apps";

interface Props {
  activeSection?: RftViewId;
  onSectionChange?: (view: RftViewId) => void;
}

export function RegionalFieldTrainerDashboard({ activeSection, onSectionChange }: Props = {}) {
  const [internalView, setInternalView] = useState<RftViewId>("overview");
  const view = activeSection ?? internalView;
  const setView = useCallback(
    (v: RftViewId) => {
      setInternalView(v);
      onSectionChange?.(v);
    },
    [onSectionChange],
  );

  const { data, loading, error, reload } = useFieldTrainerContext();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted-foreground">
        Loading Regional Field Trainer workspace…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-5 space-y-3">
        <p className="text-sm font-semibold text-destructive">
          Field Trainer workspace could not be loaded.
        </p>
        <p className="text-sm text-muted-foreground break-words">
          {error ?? "Your staff binding or coordinator could not be resolved."}
        </p>
        <button
          onClick={reload}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <RefreshCw className="w-4 h-4" /> Try again
        </button>
      </div>
    );
  }

  // National Coordination is a National Coordinator-only workspace.
  const isNC = data.isNationalCoordinator;

  return (
    <div className="space-y-5">
      {view === "overview" && <RftOverview ctx={data} onNavigate={setView} />}
      {view === "training" && <RftTraining ctx={data} />}
      {view === "stories" && <RftStories ctx={data} />}
      {view === "issues" && <RftIssues ctx={data} />}
      {view === "reports" && <RftReports ctx={data} />}
      {view === "messages" && (
        <>
          <PrivateMessaging />
          <details>
            <summary className="cursor-pointer text-sm font-semibold">
              Coordinator correspondence and drafts
            </summary>
            <RftMessages ctx={data} />
          </details>
        </>
      )}
      {view === "assignments" && <RftAssignments ctx={data} />}
      {view === "coordination" &&
        (isNC ? (
          <RftCoordination ctx={data} />
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">National Coordinator only</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              The Coordination workspace is available to the National Coordinator for monitoring and
              reviewing regional field activities across all trainers.
            </p>
          </div>
        ))}
      {view === "performance" && <RftPerformance ctx={data} />}
    </div>
  );
}
