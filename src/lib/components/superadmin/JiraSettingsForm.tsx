import React, { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Plug, Save } from "lucide-react";
import { toast } from "sonner";
import { Field, PrimaryButton, SecondaryButton, SectionCard } from "@/lib/components/ui-primitives";
import { saveJiraSettings, testJiraConnection, type JiraSettingsView } from "@/lib/jira.functions";

const STATUS_ROWS: Array<{ key: string; label: string }> = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "pending_review", label: "Pending Review" },
  { key: "done", label: "Done" },
];

const WEBHOOK_PATH = "/api/jira-webhook";

function when(value: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{checked ? "Enabled" : "Disabled"}</span>
      </label>
    </div>
  );
}

export function JiraSettingsForm({
  settings,
  configured,
  onSaved,
}: {
  settings: JiraSettingsView | null;
  configured: boolean;
  onSaved: () => Promise<void> | void;
}) {
  const persistSettings = useServerFn(saveJiraSettings);
  const runConnectionTest = useServerFn(testJiraConnection);

  const [siteUrl, setSiteUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [defaultProjectKey, setDefaultProjectKey] = useState("");
  const [defaultIssueType, setDefaultIssueType] = useState("Task");
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [inboundEnabled, setInboundEnabled] = useState(false);
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setSiteUrl(settings.siteUrl);
    setEmail(settings.accountEmail);
    setDefaultProjectKey(settings.defaultProjectKey);
    setDefaultIssueType(settings.defaultIssueType || "Task");
    setSyncEnabled(settings.syncEnabled);
    setInboundEnabled(settings.inboundEnabled);
    setStatusMap(settings.statusMap);
    setApiToken("");
    setWebhookSecret("");
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistSettings({
        data: {
          siteUrl,
          accountEmail: email,
          apiToken,
          webhookSecret,
          defaultProjectKey,
          defaultIssueType,
          syncEnabled,
          inboundEnabled,
          statusMap,
        },
      });
      await onSaved();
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
      const result = await runConnectionTest();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Connection test failed.");
    } finally {
      setTesting(false);
    }
  };

  return (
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
          {configured ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Plug className="h-3.5 w-3.5" />}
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
          hint={
            settings?.hasToken
              ? "A token is stored. Leave blank to keep it."
              : "Create one in Atlassian account settings."
          }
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
        <Toggle
          label="Automatic synchronisation"
          hint="Push new and updated IMS tasks to Jira as they change."
          checked={syncEnabled}
          onChange={setSyncEnabled}
        />
        <div className="border-t border-border pt-3">
          <Toggle
            label="Inbound synchronisation"
            hint="Apply Jira webhook changes to the linked IMS task."
            checked={inboundEnabled}
            onChange={setInboundEnabled}
          />
        </div>

        <div className="border-t border-border pt-3">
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
        Inbound webhook endpoint: <code className="font-mono">{WEBHOOK_PATH}</code>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Webhook health: {settings?.webhookLastStatus ?? "no events received"}
        {settings?.webhookLastEventAt ? ` · last event ${when(settings.webhookLastEventAt)}` : ""}
        {settings?.webhookLastMessage ? ` — ${settings.webhookLastMessage}` : ""}
      </p>
    </SectionCard>
  );
}
