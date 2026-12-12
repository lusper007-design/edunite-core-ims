/**
 * Executive Assistant — Application 1: Overview.
 * Five clickable statistics drawn from persisted records only.
 */
import { Inbox, ClipboardCheck, Send, ListTodo, MessageSquare } from "lucide-react";
import { StatCard } from "../ui-primitives";
import type { EaWorkspaceData } from "./EaShared";
import type { EaViewId } from "../exec-assistant-apps";

export function EaOverview({
  data,
  onNavigate,
}: {
  data: EaWorkspaceData;
  onNavigate: (v: EaViewId) => void;
}) {
  const incoming = data.incomingReports;
  const awaiting = incoming.filter((r) => r.status === "submitted").length;
  const forwarded = data.briefings.length;
  const pendingFollowups =
    data.tasks.filter((t) => t.progression !== "done").length +
    data.actions.filter((a) => a.status !== "completed" && a.status !== "closed").length;
  const unread = data.unreadMessages;

  const stats: Array<{
    label: string;
    value: number;
    icon: typeof Inbox;
    tone: "neutral" | "info" | "review" | "pending" | "positive";
    view: EaViewId;
  }> = [
    {
      label: "Incoming Reports",
      value: incoming.length,
      icon: Inbox,
      tone: "info",
      view: "reports",
    },
    {
      label: "Awaiting Action",
      value: awaiting,
      icon: ClipboardCheck,
      tone: "pending",
      view: "reports",
    },
    { label: "Forwarded Reports", value: forwarded, icon: Send, tone: "review", view: "briefings" },
    {
      label: "Pending Follow-ups",
      value: pendingFollowups,
      icon: ListTodo,
      tone: "neutral",
      view: "tasks",
    },
    {
      label: "Unread Messages",
      value: unread,
      icon: MessageSquare,
      tone: "info",
      view: "messages",
    },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-extrabold">Executive support</h2>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {stats.map((s) => (
          <button
            key={s.label}
            onClick={() => onNavigate(s.view)}
            className="text-left focus:outline-none focus:ring-2 focus:ring-primary/40 rounded-lg"
          >
            <StatCard
              label={s.label}
              value={s.value}
              icon={s.icon}
              tone={s.tone}

            />
          </button>
        ))}
      </div>

      {!data.edRecipient && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-800 dark:text-amber-200">
          No Executive Director reporting route is configured for your account. Briefings and report
          forwarding to the Executive Director are unavailable until Super Admin configures an
          executive reporting relationship for you.
        </div>
      )}
    </div>
  );
}
