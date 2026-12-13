/**
 * useRealtimeNotifications — fetches the current user's unread notifications
 * from the `emis_notifications` table and keeps them live via Supabase Realtime.
 *
 * The navbar bell uses this to show a live unread count and recent list
 * without a manual refresh. RLS on emis_notifications restricts rows to the
 * authenticated user, so no client-side filtering is needed.
 */
import { useCallback, useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useRealtimeTable } from "./use-realtime";

export interface LiveNotification {
  notification_id: string;
  notification_type: string;
  message: string;
  created_at: string;
  read_at: string | null;
  work_id: string | null;
  record_id: string | null;
  record_type: string | null;
  actor_staff_id: string | null;
}

export function useRealtimeNotifications() {
  const [notifications, setNotifications] = useState<LiveNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const seen = useRef<{ owner: string; ids: Set<string> } | null>(null);
  const version = useRef(0);
  const [count, setCount] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const current = ++version.current;
      const { data: myId, error: identityError } = await supabase.rpc("emis_current_staff_id");
      if (identityError || !myId) {
        if (current === version.current) {
          setCount(0);
          setNotifications([]);
        }
        return;
      }
      const { count: unread } = await supabase
        .from("emis_notifications")
        .select("notification_id", { count: "exact", head: true })
        .eq("recipient_staff_id", myId)
        .is("read_at", null);
      const { data, error } = await supabase
        .from("emis_notifications")
        .select(
          "notification_id, notification_type, message, created_at, read_at, work_id, record_id, record_type, actor_staff_id",
        )
        .eq("recipient_staff_id", myId)
        .order("created_at", { ascending: false })
        .limit(60);
      if (error || current !== version.current) return;
      setCount(unread ?? 0);
      const next = (data ?? []) as unknown as LiveNotification[];
      const previous = seen.current;
      if (previous?.owner === myId) {
        const incoming = next.filter(
          (n) => n.record_type === "task" && !n.read_at && !previous.ids.has(n.notification_id),
        );
        if (incoming.length) {
          window.dispatchEvent(new Event("emis-task-notice"));
          toast.info(
            incoming.length === 1 ? incoming[0]!.message : incoming.length + " new task updates",
          );
        }
      }
      seen.current = { owner: myId, ids: new Set(next.map((n) => n.notification_id)) };
      setNotifications(next);
    } catch {
      // silent — RLS or connectivity; the bell simply shows nothing
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refresh();
    };
    sync();
    const timer = setInterval(sync, 30000);
    window.addEventListener("emis-inbox-read", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("emis-inbox-read", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);

  useRealtimeTable("emis_notifications", {
    onChange: refresh,
    onReconnect: refresh,
    initialSync: false,
  });

  const unreadCount = count;
  const markAllRead = useCallback(async () => {
    const { data: myId, error } = await supabase.rpc("emis_current_staff_id");
    if (error || !myId) return;
    await supabase
      .from("emis_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_staff_id", myId)
      .is("read_at", null);
    await refresh();
  }, [refresh]);

  const markRead = useCallback(
    async (notificationId: string) => {
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) =>
          n.notification_id === notificationId ? { ...n, read_at: n.read_at ?? nowIso } : n,
        ),
      );
      await supabase
        .from("emis_notifications")
        .update({ read_at: nowIso })
        .eq("notification_id", notificationId);
      await refresh();
    },
    [refresh],
  );

  return { notifications, unreadCount, loading, markRead, markAllRead, refresh };
}
