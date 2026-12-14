/**
 * MEALLeadDashboard — the MEAL Department Lead Dashboard shell.
 *
 * Four applications per the MEAL Lead spec, driven entirely by live EMIS
 * records (operational reports routed to MEAL + the reporting workspace +
 * the staff directory + emis_messages). A failed query shows an error, never
 * a misleading zero. Reuses the existing EMIS architecture — no duplicate
 * MEAL system.
 *
 *   1. Data Collection    — receive & organize information from Departmental Leads
 *   2. Lead Messages      — request information & communicate with Departmental Leads
 *   3. Executive Reports  — submit consolidated MEAL reports to the Executive Lead
 *   4. FARM STEW Executive Assistant — submit reports to the authorized assistant
 */
import { useState, useCallback, useEffect } from "react";
import {
  loadMealWorkspace,
  MealHeader,
  MealErrorBanner,
  type MealWorkspaceData,
} from "./meal-lead/MealLeadShared";
import { MealLeadOverview } from "./meal-lead/MealLeadOverview";
import { MealDataCollection } from "./meal-lead/MealDataCollection";
import { PrivateMessaging } from "./staff/PrivateMessaging";
import { MealExecutiveReports } from "./meal-lead/MealExecutiveReports";
import { MealFarmStewAssistant } from "./meal-lead/MealFarmStewAssistant";
import { mealViewFromTab, mealTabFromView, type MealViewId } from "./meal-lead-apps";
import { MealProgrammeWorkspace } from "./meal-lead/MealProgrammeWorkspace";

export interface MEALLeadDashboardProps {
  activeSection?: MealViewId;
  onSectionChange?: (view: MealViewId) => void;
}

export function MEALLeadDashboard({ activeSection, onSectionChange }: MEALLeadDashboardProps = {}) {
  const [internalView, setInternalView] = useState<MealViewId>("overview");
  const view = activeSection ?? internalView;
  const setView = useCallback(
    (v: MealViewId) => {
      setInternalView(v);
      onSectionChange?.(v);
    },
    [onSectionChange],
  );

  const [data, setData] = useState<MealWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const ws = await loadMealWorkspace();
      setData(ws);
    } catch (err) {
      setData(null);
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not load MEAL Lead dashboard data.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-muted-foreground">
        Loading MEAL Lead Dashboard…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <MealHeader
          title="MEAL Lead"
          description="Edunite2Serve MEAL Department"
          onRefresh={refresh}
          refreshing={refreshing}
        />
        <MealErrorBanner error={error ?? "Unknown error"} />
      </div>
    );
  }

  const nav = (v: MealViewId) => setView(v);

  return (
    <div className="meal-workspace text-foreground space-y-5">
      {view === "overview" && <MealLeadOverview data={data} onNavigate={nav} />}
      {view === "data" && (
        <MealDataCollection data={data} onRefresh={refresh} refreshing={refreshing} />
      )}
      {view === "messages" && <PrivateMessaging />}
      {view === "exec" && <MealExecutiveReports data={data} onRefresh={refresh} onNavigate={nav} />}
      {view === "assistant" && <MealFarmStewAssistant data={data} onRefresh={refresh} />}
      {view === "programme" && <MealProgrammeWorkspace />}
    </div>
  );
}
