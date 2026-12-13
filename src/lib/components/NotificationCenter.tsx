import { useState } from "react";
import { CheckCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../ims-context";
import { useRealtimeNotifications } from "../use-realtime-notifications";
import { notificationNavTarget } from "../notification-routing";
import { isExecutiveRole, isHRRole } from "./launcher-modules";
import type { StaffTab } from "./staff/StaffDashboard";
import type { UserRole } from "../ims-types";

async function changeAlerts(action: string, id?: string, before?: string) {
  const { data, error } = await supabase.rpc("emis_notification_action", {
    p_action: action,
    ...(id ? { p_id: id } : {}),
    ...(before ? { p_before: before } : {}),
  });
  if (error) throw error;
  return data;
}

export function useNotificationCenter(
  role: UserRole,
  navigate: (tab: string) => void,
  staff: (section: StaffTab) => void,
) {
  const { currentUser, state, markNotificationRead } = useIMS();
  const owner = currentUser.employeeId || currentUser.id;
  const live = useRealtimeNotifications(owner);
  const [hidden, setHidden] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const local = state.notifications.filter(
    (n) =>
      (n.recipientEmployeeId
        ? n.recipientEmployeeId === currentUser.employeeId
        : n.recipientRole === role) && !hidden.includes(owner + "/" + n.id),
  );
  const items = [
    ...local.map((n) => ({
      key: "local/" + n.id,
      localId: owner + "/" + n.id,
      liveId: "",
      title: n.title,
      message: n.description,
      created: n.createdAt,
      read: n.read,
      open: () => {
        markNotificationRead(n.id);
        navigate("notifications");
      },
    })),
    ...live.notifications.map((n) => ({
      key: "live/" + n.notification_id,
      localId: "",
      liveId: n.notification_id,
      title: n.notification_type.replace(/_/g, " "),
      message: n.message,
      created: n.created_at,
      read: !!n.read_at,
      open: () => {
        void live.markRead(n.notification_id);
        const target = notificationNavTarget(n, {
          role,
          hr: isHRRole(role),
          executive: isExecutiveRole(role),
        });
        if (target.staffSection) staff(target.staffSection as StaffTab);
        else navigate(target.tab);
      },
    })),
  ].sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  async function dismiss(item?: (typeof items)[number]) {
    if (busy) return;
    const localIds = item
      ? item.localId
        ? [item.localId]
        : []
      : local.map((n) => owner + "/" + n.id);
    const latest = live.notifications[0]?.created_at;
    setBusy(true);
    try {
      const batch = item?.liveId
        ? await changeAlerts("dismiss", item.liveId)
        : !item && latest
          ? await changeAlerts("clear", undefined, latest)
          : null;
      setHidden((prev) => [...prev, ...localIds]);
      if (!batch && !localIds.length) {
        await live.refresh();
        return;
      }
      toast.success(item ? "Notification removed" : "Notifications cleared", {
        duration: 8000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              if (batch) await changeAlerts("undo", batch);
              setHidden((prev) => prev.filter((id) => !localIds.includes(id)));
              await live.refresh();
            } catch {
              toast.error("Could not restore notifications.");
            }
          },
        },
      });
      await live.refresh();
    } catch {
      toast.error("Could not remove notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return {
    items,
    busy,
    dismiss,
    live,
    unread: live.unreadCount + local.filter((n) => !n.read).length,
    markAll: () => {
      local.filter((n) => !n.read).forEach((n) => markNotificationRead(n.id));
      void live.markAllRead();
    },
  };
}
export type Center = ReturnType<typeof useNotificationCenter>;

export function NotificationCenter({ center, close }: { center: Center; close?: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const { items, unread, busy, dismiss, live } = center;
  const compact = !!close;
  return (
    <section className={compact ? "" : "mx-auto max-w-3xl rounded-xl border bg-card"}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <h2 className="font-bold">Notifications</h2>
        {unread > 0 && (
          <button
            onClick={center.markAll}
            className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-primary"
          >
            <CheckCheck className="size-4" />
            Mark all read
          </button>
        )}
      </div>
      {!items.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {live.loading ? "Loading…" : "You're all caught up."}
        </p>
      ) : (
        <>
          <ul className={compact ? "max-h-[45dvh] divide-y overflow-y-auto" : "divide-y"}>
            {(compact ? items.slice(0, 12) : items).map((n) => (
              <li key={n.key} className={`flex items-center ${n.read ? "" : "bg-primary/5"}`}>
                <button
                  className="flex min-w-0 flex-1 gap-2 px-3 py-3 text-left hover:bg-muted/60"
                  onClick={() => {
                    n.open();
                    close?.();
                  }}
                >
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-xs font-bold capitalize">{n.title}</span>
                      <time className="text-[11px] text-muted-foreground">
                        {new Date(n.created).toLocaleDateString()}
                      </time>
                    </span>
                    <span
                      className={`mt-1 block text-sm [overflow-wrap:anywhere] ${compact ? "line-clamp-2" : ""}`}
                    >
                      {n.message}
                    </span>
                  </span>
                </button>
                <button
                  disabled={busy}
                  aria-label="Delete notification"
                  title="Delete notification"
                  onClick={() => void dismiss(n)}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          {!compact && live.hasMore && (
            <button
              className="min-h-11 w-full border-t text-sm font-medium text-primary"
              onClick={live.more}
            >
              Load earlier notifications
            </button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-1 border-t px-3 text-sm">
            {confirm ? (
              <>
                <span className="w-full pt-3">
                  Clear all your notifications, including unread ones?
                </span>
                <button className="min-h-11" onClick={() => setConfirm(false)}>
                  Cancel
                </button>
                <button
                  disabled={busy}
                  className="min-h-11 font-semibold text-destructive"
                  onClick={() => {
                    setConfirm(false);
                    void dismiss();
                  }}
                >
                  Yes, clear all
                </button>
              </>
            ) : (
              <button
                className="flex min-h-11 items-center gap-2 font-semibold text-destructive"
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                <Trash2 className="size-4" />
                Clear all
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
