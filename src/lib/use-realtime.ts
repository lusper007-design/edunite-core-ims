/**
 * useRealtimeData — lightweight Supabase Realtime subscriptions for the
 * Edunite2Serve IMS.
 *
 * Subscribes to postgres_changes on the tables that drive live dashboard
 * updates (notifications, tasks, leave_requests, emis_work_items,
 * emis_hr_requests). When any of those tables change for the current
 * organisation, the supplied callback is invoked so the calling screen can
 * re-fetch the data it needs — keeping dashboards current without a manual
 * refresh.
 *
 * Design notes:
 *  - Subscribes only to the events that matter (INSERT / UPDATE / DELETE).
 *  - RLS governs what rows each user can see over the channel, so no extra
 *    filtering is needed here; the subscription is scoped by the user's own
 *    auth context.
 *  - Isolates subscribers by channel name to avoid losing other listeners during event
 *    processing.
 *  - Cleans up all subscriptions on unmount and handles reconnects
 *    automatically (Supabase client reconnects internally).
 *  - Calls an optional fallback refresh on reconnect so data resyncs even
 *    if an event was missed while offline.
 */
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

export type RealtimeTable =
  | "notifications"
  | "tasks"
  | "task_assignments"
  | "leave_requests"
  | "emis_work_items"
  | "emis_hr_requests"
  | "emis_notifications"
  | "emis_staff_tasks"
  | "emis_qr_attendance_events"
  | "emis_cross_dept_requests";

export interface RealtimeOptions {
  /** Called when a relevant row changes. Use to trigger a data refetch. */
  onChange?: () => void;
  /** Called when the channel reconnects after a network interruption. */
  onReconnect?: () => void;
  /** When true, also fire onChange once immediately (initial sync). Default true. */
  initialSync?: boolean;
}

/**
 * Subscribe to one or more tables for realtime updates.
 *
 * Usage:
 *   useRealtimeData(["notifications", "tasks"], () => refetch());
 */
export function useRealtimeData(tables: RealtimeTable[], options: RealtimeOptions = {}): void {
  const { onChange, onReconnect, initialSync = true } = options;
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const callbackRef = useRef(onChange);
  const reconnectRef = useRef(onReconnect);

  // Keep latest callbacks without re-subscribing on every render.
  callbackRef.current = onChange;
  reconnectRef.current = onReconnect;

  useEffect(() => {
    if (!tables.length) return;

    const channelName = `emis-realtime-${tables.join("-")}-${crypto.randomUUID()}`;

    let disconnected = false;

    const channel = supabase
      .channel(channelName, { config: { private: true } })
      .on("postgres_changes", { event: "*", schema: "public" }, (payload) => {
        // Only react to tables we care about; the broad schema subscription
        // is narrowed by RLS and filtered here.
        const table = (payload as any)?.table as string | undefined;
        if (table && tables.includes(table as RealtimeTable)) {
          callbackRef.current?.();
        }
      })
      .on("system", { event: "connected" }, () => {
        if (disconnected) {
          disconnected = false;
          // Resync after reconnect — both the missed-event fallback and the
          // user callback fire so the dashboard resynchronises cleanly.
          reconnectRef.current?.();
          callbackRef.current?.();
        }
      })
      .on("system", { event: "disconnected" }, () => {
        disconnected = true;
      })
      .subscribe();

    channelRef.current = channel;

    // Initial sync so the first render is fresh without waiting for a change.
    if (initialSync) {
      callbackRef.current?.();
    }

    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
    // Re-subscribe only if the set of tables changes. We serialise the list
    // so the effect identity is stable across renders with the same tables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables.join("|"), initialSync]);
}

/**
 * Convenience helper for components that only care about a single table.
 */
export function useRealtimeTable(table: RealtimeTable, options: RealtimeOptions = {}): void {
  useRealtimeData([table], options);
}
