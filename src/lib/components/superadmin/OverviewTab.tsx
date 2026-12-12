import { useState } from "react";
import {
  Users,
  UserCheck,
  Mail,
  Building2,
  ChevronRight,
  ArrowUpRight,
  GitFork,
  Wrench,
  Settings,
  ShieldCheck,
  Search,
  ArrowRight,
} from "lucide-react";
import type { SuperAdminOverviewStats } from "@/lib/superadmin.functions";
import type { SuperAdminTab } from "./types";

interface OverviewTabProps {
  stats: SuperAdminOverviewStats | null;
  onSelectTab: (tab: SuperAdminTab) => void;
}

const eventTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Blantyre",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function OverviewTab({ stats: s, onSelectTab: go }: OverviewTabProps) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  if (!s)
    return (
      <p role="status" className="rounded-xl border bg-card p-6">
        Overview unavailable. Refresh to try again.
      </p>
    );

  const metrics = [
    ["Staff members", s.totalRosterStaff, Users, "users", "bg-teal-100 text-teal-800"],
    ["Departments", s.departmentsCount, Building2, "departments", "bg-sky-100 text-sky-800"],
    ["Active accounts", s.activeAccounts, UserCheck, "rbac", "bg-violet-100 text-violet-800"],
    [
      "Pending invitations",
      s.pendingInvitations,
      Mail,
      "invitations",
      "bg-amber-100 text-amber-900",
    ],
  ] as const;
  // Invitation records may repeat for a single person. Keep counts independent.
  const attention = [
    ["Failed invitations", s.failedInvitations, "invitations"],
    ["Recent denied or failed events", s.securityWarnings, "audit"],
    ["Staff setup incomplete", s.accountsAwaitingConfig, "users"],
    ["Missing dashboard", s.missingDashboardAssignments, "departments"],
    ["Pending invitations", s.pendingInvitations, "invitations"],
    ["Suspended accounts", s.suspendedAccounts, "users"],
  ] as const;
  const departments = [...s.departments].sort(
    (a, b) => b.staffCount - a.staffCount || a.name.localeCompare(b.name),
  );
  const max = Math.max(1, departments[0]?.staffCount ?? 0);
  const filtered = departments.filter((d) =>
    (d.name + " " + d.code).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const rows = expanded || query.trim() ? filtered : filtered.slice(0, 5);
  const setup = !s.departmentsCount
    ? (["Create your first department", "departments"] as const)
    : !s.totalRosterStaff
      ? (["Add staff to the directory", "users"] as const)
      : s.accountsAwaitingConfig
        ? (["Complete staff setup", "users"] as const)
        : !s.activeAccounts && !s.pendingInvitations
          ? (["Review invitations", "invitations"] as const)
          : null;

  return (
    <div className="space-y-4">
      {setup && (
        <button
          className="flex w-full items-center justify-between rounded-lg bg-primary/10 p-4 text-left font-bold text-primary"
          onClick={() => go(setup[1])}
        >
          {setup[0]}
          <ArrowRight className="size-4" />
        </button>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(([label, value, Icon, tab, tone]) => (
          <button
            key={label}
            onClick={() => go(tab)}
            className="group flex min-w-0 flex-col items-start rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary sm:flex-row sm:items-center sm:gap-4 sm:p-5"
          >
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-xl sm:size-11 ${tone}`}
            >
              <Icon className="size-5" />
            </span>
            <span className="mt-2 flex min-w-0 flex-col-reverse gap-1 sm:mt-0">
              <span className="text-sm font-semibold text-muted-foreground">{label}</span>
              <strong className="text-3xl font-extrabold leading-none tabular-nums">{value}</strong>
            </span>
            <ArrowUpRight className="ml-auto hidden size-4 shrink-0 self-start text-muted-foreground group-hover:text-primary xl:block" />
          </button>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">Staff by department</h2>
            <label className="flex w-full items-center gap-2 rounded-lg border bg-background px-3 focus-within:ring-2 focus-within:ring-ring sm:w-48">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                type="search"
                aria-label="Find a department"
                className="w-full bg-transparent text-sm outline-none"
                placeholder="Find department"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          <div className="my-4 flex flex-wrap gap-4 text-xs font-semibold text-muted-foreground">
            <span>
              <i className="mr-1 inline-block size-2.5 rounded-sm bg-teal-600" />
              Active
            </span>
            <span>
              <i className="mr-1 inline-block size-2.5 rounded-sm bg-slate-300" />
              Other staff
            </span>
          </div>
          <ul className="space-y-4">
            {rows.map((d) => (
              <li key={d.code}>
                <div className="mb-1.5 flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words font-semibold">{d.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {d.activeCount} active /{" "}
                    <strong className="text-foreground">{d.staffCount}</strong>
                  </span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-slate-300"
                    style={{ width: (d.staffCount / max) * 100 + "%" }}
                  >
                    <div
                      className="h-full rounded-full bg-teal-600"
                      style={{
                        width: (d.staffCount ? (d.activeCount / d.staffCount) * 100 : 0) + "%",
                      }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {!rows.length && (
            <p role="status" className="py-6 text-sm text-muted-foreground">
              {departments.length ? "No matching department." : "No departments yet."}
            </p>
          )}
          {!query.trim() && departments.length > 5 && (
            <button
              className="mt-5 text-sm font-bold text-primary hover:underline"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show top five" : "Show all " + departments.length + " departments"}
            </button>
          )}
        </section>
        <section className="min-w-0 overflow-hidden rounded-xl border bg-card">
          <div className="bg-[#103647] px-5 py-4 text-white">
            <h2 className="text-lg font-extrabold">Needs review</h2>
            <p className="mt-1 text-xs text-slate-200">Each count opens its management page.</p>
          </div>
          <div className="divide-y px-4">
            {[...attention]
              .sort((a, b) => Number(b[1] > 0) - Number(a[1] > 0))
              .map(([label, value, tab]) => (
                <button
                  key={label}
                  onClick={() => go(tab)}
                  className="flex w-full items-center gap-2 rounded-md px-1 py-3 text-left text-sm font-semibold hover:bg-muted"
                >
                  <span className="mr-auto">{label}</span>
                  <span
                    className={`rounded-md px-2 py-1 text-xs font-bold tabular-nums ${value ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground"}`}
                  >
                    {value}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
          </div>
        </section>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">Recent activity</h2>
            <button
              onClick={() => go("audit")}
              className="text-sm font-bold text-primary hover:underline"
            >
              Audit log ({s.totalAuditEvents})
            </button>
          </div>
          <ul className="mt-3 divide-y">
            {s.recentAuditEvents.slice(0, 5).map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1 basis-36">
                  <strong className="block break-words text-sm">
                    {e.action.replaceAll("_", " ")}
                  </strong>
                  <time className="text-xs text-muted-foreground" dateTime={e.created_at}>
                    {eventTime.format(new Date(e.created_at))} CAT
                  </time>
                </div>
                <span
                  className={`rounded-md px-2 py-1 text-xs font-bold ${e.outcome === "SUCCESS" ? "bg-teal-100 text-teal-900" : "bg-muted text-foreground"}`}
                >
                  {e.outcome}
                </span>
              </li>
            ))}
          </ul>
          {!s.recentAuditEvents.length && (
            <p className="text-sm text-muted-foreground">No recent events.</p>
          )}
        </section>
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-lg font-extrabold">Administration</h2>
          <div className="my-4 grid grid-cols-2 divide-x text-sm text-muted-foreground">
            <button className="text-left hover:underline" onClick={() => go("departments")}>
              <strong className="block text-xl text-foreground">{s.totalRolesCount}</strong>Staff
              roles
            </button>
            <button className="pl-4 text-left hover:underline" onClick={() => go("audit")}>
              <strong className="block text-xl text-foreground">{s.twoFactorEnrolledCount}</strong>
              2FA enrolments
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["Access", "rbac", ShieldCheck],
                ["Workflows", "workflows", GitFork],
                ["Settings", "settings", Settings],
                ["Maintenance", "maintenance", Wrench],
              ] as const
            ).map(([label, tab, Icon]) => (
              <button
                key={tab}
                onClick={() => go(tab)}
                className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3 text-left text-sm font-bold hover:bg-accent"
              >
                <Icon className="size-4 text-primary" />
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
