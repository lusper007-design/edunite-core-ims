import { useTaskSync } from "@/lib/use-task-sync";
/**
 * VlcLeadDashboard — the VLC Lead Dashboard shell.
 *
 * Seven applications per the spec:
 *   1. Overview  2. Team Tasks  3. My Attendance  4. Finance Requests
 *   5. Leave Requests  6. Task Reports  7. Policies
 *
 * Driven entirely by live EMIS records. A failed query shows an error, never
 * a misleading zero. Reuses the existing EMIS architecture for attendance,
 * leave, finance, reporting, and policies — no duplicate systems.
 */
import { useState, useCallback, useEffect } from "react";
import {
  loadVlcWorkspace,
  type VlcWorkspaceData,
  VlcHeader,
  VlcErrorBanner,
} from "./vlc-lead/vlcShared";
import { VlcOverview } from "./vlc-lead/VlcOverview";
import { VlcTeamTasks } from "./vlc-lead/VlcTeamTasks";
import { VlcMyAttendance } from "./vlc-lead/VlcMyAttendance";
import { VlcFinanceRequests } from "./vlc-lead/VlcFinanceRequests";
import { VlcLeaveRequests } from "./vlc-lead/VlcLeaveRequests";
import { ConnectedInbox } from "./inbox/ConnectedInbox";
import { VlcPolicies } from "./vlc-lead/VlcPolicies";
import { VlcProgrammeHub } from "./vlc-lead/programme/VlcProgrammeHub";
import { vlcViewFromTab, vlcTabFromView, type VlcViewId } from "./vlc-apps";

export interface VlcLeadDashboardProps {
  onNewReport?: () => void;
  activeSection?: VlcViewId;
  onSectionChange?: (view: VlcViewId) => void;
}

export function VlcLeadDashboard({
  activeSection,
  onSectionChange,
  onNewReport,
}: VlcLeadDashboardProps = {}) {
  const [internalView, setInternalView] = useState<VlcViewId>("overview");
  const view = activeSection ?? internalView;
  const setView = useCallback(
    (v: VlcViewId) => {
      setInternalView(v);
      onSectionChange?.(v);
    },
    [onSectionChange],
  );

  const [data, setData] = useState<VlcWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const ws = await loadVlcWorkspace();
      setData(ws);
    } catch (err) {
      setData(null);
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not load VLC dashboard data.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useTaskSync(load);

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted--foreground">
        Loading VLC Dashboard…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <VlcHeader
          title="VLC Lead"
          description="Edunite2Serve Virtual Learning Community"
          onRefresh={refresh}
          refreshing={refreshing}
        />
        <VlcErrorBanner error={error ?? "Unknown error"} />
      </div>
    );
  }

  const nav = (v: VlcViewId) => setView(v);

  return (
    <div className="space-y-5">
      {view === "overview" && (
        <VlcOverview
          data={data}
          onNavigate={nav}
          onNewReport={onNewReport ?? (() => nav("reports"))}
        />
      )}
      {view === "tasks" && (
        <VlcTeamTasks data={data} onNavigate={nav} onRefresh={refresh} refreshing={refreshing} />
      )}
      {view === "attendance" && <VlcMyAttendance onNavigate={nav} onRefresh={refresh} />}
      {view === "finance" && <VlcFinanceRequests />}
      {view === "leave" && <VlcLeaveRequests onNavigate={nav} onRefresh={refresh} />}
      {view === "reports" && <ConnectedInbox />}
      {view === "policies" && <VlcPolicies />}
      {view === "programmes" && <VlcProgrammeHub />}
    </div>
  );
}
