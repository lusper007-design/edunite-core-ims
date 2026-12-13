import { useEffect, useRef } from "react";
import { useRealtimeTable } from "./use-realtime";

// Coalesce task and bell events. A restored tab also reconciles missed changes.
export function useTaskSync(refresh: () => void) {
  const current = useRef(refresh);
  current.current = refresh;
  const timer = useRef<number | undefined>(undefined);
  const schedule = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (!document.hidden) current.current();
    }, 100);
  };
  useRealtimeTable("emis_staff_tasks", { onChange: schedule, initialSync: false });
  useEffect(() => {
    window.addEventListener("emis-task-notice", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("emis-task-notice", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, []);
}
