// Live capability catalogue for the EMIS Assistant.
//
// The dashboard and application lists are derived from the same launcher
// registry the UI renders (STAFF_APPS, VLC_APPS, FINANCE_APPS, ...). Nothing
// here is hand-typed, so when an application is added, renamed or removed the
// assistant's answers change with it — no stale copy to maintain.
import { STAFF_APPS } from "../staff-apps";
import { VLC_APPS } from "../vlc-apps";
import { FINANCE_APPS, FINANCE_OVERVIEW_APP } from "../finance-apps";
import { HR_APPS } from "../hr-apps";
import { MEAL_ALL_APPS } from "../meal-lead-apps";
import { EXEC_APPS, EXEC_OVERVIEW_APP } from "../exec-apps";
import { EA_APPS, EA_OVERVIEW_APP } from "../exec-assistant-apps";
import { RFT_APPS } from "../field-trainer-apps";
import { ICT_APPS } from "../ict-marketing-apps";
import { ENROLLMENT_APPS } from "../enrollment-apps";
import { SUPER_ADMIN_APPS } from "../launcher-modules";
import type { EmisKbEntry } from "./emis-knowledge-base";

export type CapabilityGroup = {
  id: string;
  title: string;
  audience: string;
  apps: string[];
};

/** Both LauncherModule and StaffAppItem carry a label; that is all we read. */
function labels(mods: readonly { label: string }[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const mod of mods) {
    const label = (mod.label ?? "").trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

/**
 * Every dashboard in the running build, with the applications its launcher
 * actually shows. Order mirrors the organisation: staff → leads → executive.
 */
export const EMIS_CAPABILITY_GROUPS: CapabilityGroup[] = [
  {
    id: "staff",
    title: "Regular Staff Dashboard",
    audience: "every employee's personal workspace",
    apps: labels(STAFF_APPS),
  },
  {
    id: "vlc",
    title: "VLC Lead Dashboard",
    audience: "the Virtual Learning Community lead and their functional teams",
    apps: labels(VLC_APPS),
  },
  {
    id: "finance",
    title: "Finance Lead / CFO Dashboard",
    audience: "the finance lead who reviews requisitions and runs the finance cycle",
    apps: labels([FINANCE_OVERVIEW_APP, ...FINANCE_APPS]),
  },
  {
    id: "hr",
    title: "HR Lead Dashboard",
    audience: "the HR workspace for organisation-wide staff administration",
    apps: labels(HR_APPS),
  },
  {
    id: "meal",
    title: "MEAL Lead Dashboard",
    audience: "monitoring, evaluation, accountability and learning",
    apps: labels(MEAL_ALL_APPS),
  },
  {
    id: "exec",
    title: "Executive Director Dashboard",
    audience: "whole-organisation oversight, decisions and approvals",
    apps: labels([EXEC_OVERVIEW_APP, ...EXEC_APPS]),
  },
  {
    id: "ea",
    title: "Executive Assistant Dashboard",
    audience: "the executive office: incoming reports, minutes, briefings and follow-ups",
    apps: labels([EA_OVERVIEW_APP, ...EA_APPS]),
  },
  {
    id: "rft",
    title: "Regional Field Trainer Dashboard",
    audience: "field training, success stories, corrective actions and field reporting",
    apps: labels(RFT_APPS),
  },
  {
    id: "ict",
    title: "ICT & Marketing Lead Dashboard",
    audience: "information technology, communications and outreach",
    apps: labels(ICT_APPS),
  },
  {
    id: "enrollment",
    title: "Enrollment & Recruitment Dashboard",
    audience: "learner enrollment and recruitment pipelines",
    apps: labels(ENROLLMENT_APPS),
  },
  {
    id: "superadmin",
    title: "Super Admin Dashboard",
    audience: "organisational configuration, access and system administration",
    apps: labels(SUPER_ADMIN_APPS),
  },
];

/**
 * Cross-cutting features that are not launcher tiles. Keep each line short and
 * factual; the assistant quotes them verbatim.
 */
export const EMIS_SHARED_FEATURES: { title: string; detail: string }[] = [
  {
    title: "Connected Inbox",
    detail:
      "Reports and private chat share one inbox. Open it from Reports & Submissions (staff), the Reporting Hub, the VLC Lead's Reports, Private Messaging, or the Inbox tile where a dashboard shows one. A report moves Draft → Submitted → Reviewing → Returned or Resubmitted → Accepted, Approved or Rejected, and an authorised reviewer can forward it on. Chat supports replies, voice notes, pinning and deleting a message for yourself or for everyone.",
  },
  {
    title: "In-document signatures",
    detail:
      "When the Executive Director approves a requisition or reviews an executive report, they sign inside the document with the signature pad. The signature is stored on the record and stays attached as the document moves to Finance and the requesting Lead. A rejection or a return is never signed.",
  },
  {
    title: "Attendance with GPS",
    detail:
      "Open Attendance, scan the QR code or use the manual code, allow location access, then Time In or Time Out. Attendance is only accepted when the device location matches the office location configured by HR or the Super Admin. Records go to the HR attendance review.",
  },
  {
    title: "Jira Cloud sync",
    detail:
      "Super Admin → Jira Integration connects a Jira Cloud site and project. Tasks sync one-way (EMIS → Jira) by default and can be switched to two-way; each task keeps its Jira issue key, sync status and last error, and administrators can retry or bulk-sync.",
  },
  {
    title: "Unified workflow",
    detail:
      "Cross-Department Coordination and the Unified Workflow panel track requests that span departments, with a central approval inbox, linked tasks, reminders and a shared activity history.",
  },
  {
    title: "Notifications",
    detail:
      "The bell in the navbar shows unread notifications. Clicking one opens the related record. Notifications stay in history after being read and can be dismissed per user without deleting the underlying record.",
  },
  {
    title: "Policies",
    detail:
      "Open Policies from the dashboard launcher to search, filter, open and download organisational policies.",
  },
  {
    title: "Audit and history",
    detail:
      "Important actions — submissions, reviews, decisions, signatures, task changes and sync attempts — are recorded with the actor and timestamp, and remain available after sign-out.",
  },
];

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Labels too generic to identify a single dashboard. */
const GENERIC_LABELS = new Set([
  "overview",
  "messages",
  "policies",
  "tasks",
  "reports",
  "attendance",
  "documents",
  "settings",
  "dashboard",
  "my tasks",
  "team tasks",
  "documents",
]);

/**
 * The dashboard/application catalogue injected into the assistant's system
 * prompt. Generated at module load from the live registry.
 */
export function capabilityCatalogue(): string {
  const lines: string[] = [
    "DASHBOARDS AND THEIR APPLICATIONS",
    "This list is generated from the running system, so it always matches the current build. Trust it over any older description of the system.",
    "",
  ];
  EMIS_CAPABILITY_GROUPS.forEach((group, index) => {
    lines.push(`${index + 1}) ${group.title} — ${group.audience}.`);
    lines.push(`   Applications: ${group.apps.join(" · ")}`);
  });
  lines.push("", "SHARED FEATURES");
  for (const feature of EMIS_SHARED_FEATURES) {
    lines.push(`- ${feature.title}: ${feature.detail}`);
  }
  return lines.join("\n");
}

/** Compact one-line-per-dashboard summary, used for "what does EMIS do" answers. */
export function capabilityDigest(): string {
  return EMIS_CAPABILITY_GROUPS.map((group) => `• ${group.title}: ${group.apps.join(", ")}`).join(
    "\n",
  );
}

/**
 * Knowledge-base entries generated from the live registry. Because these are
 * rebuilt from the launcher arrays, a renamed or new application is answered
 * correctly without editing the knowledge base.
 */
export function capabilityKbEntries(): EmisKbEntry[] {
  return EMIS_CAPABILITY_GROUPS.map((group) => {
    const keywords = [group.title.toLowerCase()];
    for (const app of group.apps) {
      const key = app.toLowerCase();
      if (GENERIC_LABELS.has(key)) continue;
      keywords.push(key);
    }
    return {
      keywords,
      // Outranks a curated description so the answer always lists the
      // applications that exist in the running build.
      priority: 2,
      answer: `The ${group.title} is ${group.audience}. Its applications are: ${group.apps.join(
        ", ",
      )}. Open any of them from the application launcher on that dashboard.`,
    } satisfies EmisKbEntry;
  });
}

/**
 * Answers "where do I find X?" for a named application, using only
 * applications that exist in the current build.
 */
export function capabilityAnswerFor(question: string): string | null {
  const nq = norm(question);
  if (!nq) return null;
  let best: { group: CapabilityGroup; app: string; score: number } | null = null;
  for (const group of EMIS_CAPABILITY_GROUPS) {
    for (const app of group.apps) {
      const key = norm(app);
      if (!key || key.length < 5 || GENERIC_LABELS.has(key)) continue;
      if (!nq.includes(key)) continue;
      if (!best || key.length > best.score) best = { group, app, score: key.length };
    }
  }
  if (!best) return null;
  return `${best.app} is an application on the ${best.group.title}. Open the application launcher on that dashboard and choose ${best.app}.`;
}

/**
 * Current-build summary for "what is new / what has changed" questions. Built
 * from the live registry at answer time, so it describes the system as it is
 * now. It deliberately reports no change history: the assistant cannot verify
 * dates or versions, and must not invent them.
 */
export function capabilityUpdateSummary(): string {
  const dashboards = EMIS_CAPABILITY_GROUPS.map(
    (group) => `• ${group.title} — ${group.apps.join(", ")}`,
  ).join("\n");
  const features = EMIS_SHARED_FEATURES.map(
    (feature) => `• ${feature.title}: ${feature.detail}`,
  ).join("\n");
  return [
    `This is the current build of EMIS, read from the running system: ${EMIS_CAPABILITY_GROUPS.length} dashboards plus the shared features below.`,
    "",
    "DASHBOARDS",
    dashboards,
    "",
    "SHARED FEATURES",
    features,
    "",
    "Ask me about any dashboard, application or workflow and I will explain how it works today.",
  ].join("\n");
}
