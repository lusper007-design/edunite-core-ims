import React, { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plug,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  EmptyState,
  Field,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  SectionCard,
  StatCard,
  StatusBadge,
} from "@/lib/components/ui-primitives";
import {
  bulkSyncJira,
  deleteJiraMapping,
  getJiraDashboard,
  getJiraSettings,
  retryJiraSync,
  saveJiraMapping,
  saveJiraSettings,
  testJiraConnection,
  type JiraMappingView,
  type JiraSettingsView,
} from "@/lib/jira.functions";

type JiraEventView = {
  eventId: string;
  taskId: string | null;
  direction: string;
  action: string;
  outcome: string;
  message: string | null;
  createdAt: string;
};

type JiraStatsView = {
  total: number;
  synced: number;
  pending: number;
  failed: number;
  skipped: number;
  lastSyncedAt: string | null;
  recentEvents: JiraEventView[];
};

const STATUS_ROWS: Array<{ key: string; label: string }> = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "pending_review", label: "Pending Review" },
  { key: "done", label: "Done" },
];

const BULK_STATUSES: Array<{ value: string; label: string }> = [
  { value: "", label: "Any status" },
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "pending_review", label: "Pending Review" },
  { value: "done", label: "Done" },
];

function when(value: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}


export function JiraIntegrationTab() {
  const loadSettings = useServerFn(getJiraSettings);
  const loadDashboard = useServerFn(getJiraDashboard);
  const persistSettings = useServerFn(saveJiraSettings);
  const runConnectionTest = useServerFn(testJiraConnection);
  const persistMapping = useServerFn(saveJiraMapping);
  const removeMapping = useServerFn(deleteJiraMapping);
  const retryFailed = useServerFn(retryJiraSync);
  const runBulk = useServerFn(bulkSyncJira);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<JiraSettingsView | null>(null);
  const [mappings, setMappings] = useState<JiraMappingView[]>([]);
  const [departments, setDepartments] = useState<Array<{ code: string; name: string }>>([]);
  const [stats, setStats] = useState<JiraStatsView | null>(null);

  const [siteUrl, setSiteUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [defaultProjectKey, setDefaultProjectKey] = useState("");
  const [defaultIssueType, setDefaultIssueType] = useState("Task");
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [bulking, setBulking] = useState(false);

  const [newDept, setNewDept] = useState("");
  const [newProject, setNewProject] = useState("");
  const [newIssueType, setNewIssueType] = useState("Task");
  const [mappingBusy, setMappingBusy] = useState(false);

  const [bulkDept, setBulkDept] = useState("");
  const [bulkStatus, setBulkStatus] = useState("");
  const [bulkLimit, setBulkLimit] = useState("50");

  const applySettings = useCallback((view: JiraSettingsView) => {
    setSettings(view);
    setSiteUrl(view.siteUrl);
    setEmail(view.email);
    setDefaultProjectKey(view.defaultProjectKey);
    setDefaultIssueType(view.defaultIssueType || "Task");
    setSyncEnabled(view.syncEnabled);
    setStatusMap(view.statusMap);
    setApiToken("");
    setWebhookSecret("");
  }, []);

  const refresh = useCallback(async () => {
    setLoadError(null);
    try {
      const [settingsResult, dashboardResult] = await Promise.all([
        loadSettings({ data: {} }),
        loadDashboard({ data: {} }),
      ]);
      applySettings(settingsResult.settings);
      setMappings(settingsResult.mappings);
      setDepartments(settingsResult.departments);
      setStats(dashboardResult.stats);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load Jira settings.");
    } finally {
      setLoading(false);
    }
  }, [applySettings, loadDashboard, loadSettings]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await persistSettings({
        data: {
          siteUrl,
          email,
          apiToken,
          webhookSecret,
          defaultProjectKey,
          defaultIssueType,
          syncEnabled,
          statusMap,
        },
      });
      applySettings(result.settings);
      toast.success("Jira settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save Jira settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const result = await runConnectionTest({ data: {} });
      if (result.ok) {
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Connection test failed.");
    } finally {
      setTesting(false);
    }
  };

  const handleAddMapping = async () => {
    if (!newDept || !newProject.trim()) {
      toast.error("Choose a department and enter a Jira project key.");
      return;
    }
    setMappingBusy(true);
    try {
      await persistMapping({
        data: {
          departmentCode: newDept,
          projectKey: newProject.trim(),
          issueType: newIssueType.trim() || "Task",
          isActive: true,
        },
      });
      setNewDept("");
      setNewProject("");
      setNewIssueType("Task");
      toast.success("Department mapping saved.");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the mapping.");
    } finally {
      setMappingBusy(false);
    }
  };

  const handleToggleMapping = async (row: JiraMappingView) => {
    setMappingBusy(true);
    try {
      await persistMapping({
        data: {
          departmentCode: row.departmentCode,
          projectKey: row.projectKey,
          issueType: row.issueType,
          isActive: !row.isActive,
        },
      });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the mapping.");
    } finally {
      setMappingBusy(false);
    }
  };

  const handleRemoveMapping = async (row: JiraMappingView) => {
    setMappingBusy(true);
    try {
      await removeMapping({ data: { departmentCode: row.departmentCode } });
      toast.success("Mapping removed.");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the mapping.");
    } finally {
      setMappingBusy(false);
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      const result = await retryFailed({ data: { limit: 25 } });
      toast.success(
        `Retried ${result.retried} task${result.retried === 1 ? "" : "s"} — ${result.succeeded} synced, ${result.failed} failed.`,
      );
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Retry failed.");
    } finally {
      setRetrying(false);
    }
  };

  const handleBulk = async () => {
    setBulking(true);
    try {
      const limit = Number(bulkLimit);
      const result = await runBulk({
        data: {
          limit: Number.isFinite(limit) && limit > 0 ? limit : 50,
          ...(bulkDept ? { departments: [bulkDept] } : {}),
          ...(bulkStatus ? { statuses: [bulkStatus] } : {}),
        },
      });
      toast.success(
        `Queued ${result.queued} task${result.queued === 1 ? "" : "s"} for Jira — ${result.skipped} already linked.`,
      );
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Bulk sync failed.");
    } finally {
      setBulking(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading Jira integration…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="space-y-2">
          <p>{loadError}</p>
          <SecondaryButton onClick={() => void refresh()}>Try again</SecondaryButton>
        </div>
      </div>
    );
  }

  const configured = settings?.configured === true;
  const webhookPath = "/api/jira-webhook";
  const unmapped = departments.filter(
    (dept) => !mappings.some((row) => row.departmentCode === dept.code),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jira Cloud Integration"
        description="Two-way task synchronisation between Edunite Core IMS and Jira Cloud."
      />

      <SectionCard
        title="Connection"
        description="Credentials are stored on the server and never sent to the browser."
        actions={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              configured
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {configured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Plug className="h-3.5 w-3.5" />
            )}
            {configured ? "Configured" : "Not configured"}
          </span>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Jira instance URL" hint="For example https://your-org.atlassian.net">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={siteUrl}
              onChange={(event) => setSiteUrl(event.target.value)}
              placeholder="https://your-org.atlassian.net"
              autoComplete="off"
            />
          </Field>
          <Field label="Atlassian account email">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.org"
              autoComplete="off"
            />
          </Field>
          <Field
            label="API token"
            hint={settings?.hasToken ? "A token is stored. Leave blank to keep it." : "Create one in Atlassian account settings."}
          >
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              type="password"
              value={apiToken}
              onChange={(event) => setApiToken(event.target.value)}
              placeholder={settings?.hasToken ? "••••••••" : "Paste the API token"}
              autoComplete="new-password"
            />
          </Field>
          <Field
            label="Webhook secret"
            hint={
              settings?.hasWebhookSecret
                ? "A secret is stored. Leave blank to keep it."
                : "Used to verify inbound Jira webhook signatures."
            }
          >
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              type="password"
              value={webhookSecret}
              onChange={(event) => setWebhookSecret(event.target.value)}
              placeholder={settings?.hasWebhookSecret ? "••••••••" : "Shared signing secret"}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Default project key" hint="Used when a department has no mapping.">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={defaultProjectKey}
              onChange={(event) => setDefaultProjectKey(event.target.value.toUpperCase())}
              placeholder="EDU"
              autoComplete="off"
            />
          </Field>
          <Field label="Default issue type">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={defaultIssueType}
              onChange={(event) => setDefaultIssueType(event.target.value)}
              placeholder="Task"
              autoComplete="off"
            />
          </Field>
        </div>

        <div className="mt-4 space-y-3 rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-foreground">Automatic synchronisation</p>
              <p className="text-xs text-muted-foreground">
                Push new and updated IMS tasks to Jira as they change.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={syncEnabled}
                onChange={(event) => setSyncEnabled(event.target.checked)}
              />
              <span>{syncEnabled ? "Enabled" : "Disabled"}</span>
            </label>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-foreground">Status mapping</p>
            <p className="mb-3 text-xs text-muted-foreground">
              IMS task status to Jira workflow status name.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {STATUS_ROWS.map((row) => (
                <Field key={row.key} label={row.label}>
                  <input
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={statusMap[row.key] ?? ""}
                    onChange={(event) =>
                      setStatusMap((current) => ({ ...current, [row.key]: event.target.value }))
                    }
                    placeholder="Jira status"
                    autoComplete="off"
                  />
                </Field>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <PrimaryButton onClick={() => void handleSave()} disabled={saving}>
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Save settings
          </PrimaryButton>
          <SecondaryButton onClick={() => void handleTest()} disabled={testing || !configured}>
            {testing ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Plug className="mr-1.5 h-4 w-4" />
            )}
            Test connection
          </SecondaryButton>
          {settings?.lastTestedAt ? (
            <span className="text-xs text-muted-foreground">
              Last tested {when(settings.lastTestedAt)}
              {settings.lastTestMessage ? ` — ${settings.lastTestMessage}` : ""}
            </span>
          ) : null}
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Inbound webhook endpoint: <code className="font-mono">{webhookPath}</code>
        </p>
      </SectionCard>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Linked tasks" value={stats?.total ?? 0} />
        <StatCard label="Synced" value={stats?.synced ?? 0} />
        <StatCard label="Pending" value={stats?.pending ?? 0} />
        <StatCard label="Failed" value={stats?.failed ?? 0} />
        <StatCard label="Last sync" value={when(stats?.lastSyncedAt ?? null)} />
      </div>

      <SectionCard
        title="Department mapping"
        description="Each department is synchronised to its own Jira project."
      >
        <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
          <Field label="Department">
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={newDept}
              onChange={(event) => setNewDept(event.target.value)}
            >
              <option value="">Select a department</option>
              {unmapped.map((dept) => (
                <option key={dept.code} value={dept.code}>
                  {dept.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Project key">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={newProject}
              onChange={(event) => setNewProject(event.target.value.toUpperCase())}
              placeholder="EDU"
              autoComplete="off"
            />
          </Field>
          <Field label="Issue type">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={newIssueType}
              onChange={(event) => setNewIssueType(event.target.value)}
              placeholder="Task"
              autoComplete="off"
            />
          </Field>
          <PrimaryButton onClick={() => void handleAddMapping()} disabled={mappingBusy}>
            Add mapping
          </PrimaryButton>
        </div>

        <div className="mt-4 overflow-x-auto">
          {mappings.length === 0 ? (
            <EmptyState
              message="No department mappings"
              hint="Add a mapping so tasks from that department reach the right Jira project."
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Department</th>
                  <th className="py-2 pr-3 font-medium">Project</th>
                  <th className="py-2 pr-3 font-medium">Issue type</th>
                  <th className="py-2 pr-3 font-medium">State</th>
                  <th className="py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((row) => (
                  <tr key={row.departmentCode} className="border-b border-border/60 last:border-0">
                    <td className="py-2 pr-3">{row.departmentName}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{row.projectKey}</td>
                    <td className="py-2 pr-3">{row.issueType}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={row.isActive ? "active" : "inactive"} />
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <SecondaryButton
                          onClick={() => void handleToggleMapping(row)}
                          disabled={mappingBusy}
                        >
                          {row.isActive ? "Disable" : "Enable"}
                        </SecondaryButton>
                        <SecondaryButton
                          onClick={() => void handleRemoveMapping(row)}
                          disabled={mappingBusy}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </SecondaryButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title="Synchronisation monitoring"
        description="Recent Jira activity and recovery controls."
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton onClick={() => void handleRetry()} disabled={retrying}>
              {retrying ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-1.5 h-4 w-4" />
              )}
              Retry failed
            </SecondaryButton>
            <SecondaryButton onClick={() => void refresh()}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Refresh
            </SecondaryButton>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_0.8fr_auto] sm:items-end">
          <Field label="Bulk sync department">
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={bulkDept}
              onChange={(event) => setBulkDept(event.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((dept) => (
                <option key={dept.code} value={dept.code}>
                  {dept.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Task status">
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={bulkStatus}
              onChange={(event) => setBulkStatus(event.target.value)}
            >
              {BULK_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Limit">
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={bulkLimit}
              onChange={(event) => setBulkLimit(event.target.value.replace(/[^0-9]/g, ""))}
              inputMode="numeric"
            />
          </Field>
          <PrimaryButton onClick={() => void handleBulk()} disabled={bulking || !configured}>
            {bulking ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-1.5 h-4 w-4" />
            )}
            Queue existing tasks
          </PrimaryButton>
        </div>

        <div className="mt-4 overflow-x-auto">
          {!stats || stats.recentEvents.length === 0 ? (
            <EmptyState
              message="No synchronisation activity yet"
              hint="Activity appears here once tasks are pushed to or received from Jira."
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Direction</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Outcome</th>
                  <th className="py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentEvents.map((event) => (
                  <tr key={event.eventId} className="border-b border-border/60 last:border-0">
                    <td className="whitespace-nowrap py-2 pr-3 text-xs text-muted-foreground">
                      {when(event.createdAt)}
                    </td>
                    <td className="py-2 pr-3 text-xs uppercase tracking-wide">{event.direction}</td>
                    <td className="py-2 pr-3">{event.action}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={event.outcome} />
                    </td>
                    <td className="py-2 text-xs text-muted-foreground">
                      {event.message ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
