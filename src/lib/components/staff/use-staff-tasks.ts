import { useTaskSync } from "@/lib/use-task-sync";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  StaffTask,
  ProgressionStage,
  isOverdue,
  isApproaching,
  APPROACHING_REMINDER_DAYS,
} from "./task-jira-export";

const LOCAL_STORAGE_KEY = "emis_staff_tasks_offline";

export function useStaffTasks() {
  const [delegated, setDelegated] = useState<
    Pick<StaffTask, "task_id" | "title" | "progression">[]
  >([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentStaffId, setCurrentStaffId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: authData } = await supabase.auth.getUser();
        const uid = authData.user?.id;
        if (!uid || !active) return;
        const { data: staffId, error } = await supabase.rpc("emis_current_staff_id");
        if (active && !error && staffId) {
          setCurrentStaffId(staffId);
          setCurrentUserId(uid);
        }
      } catch (err) {
        console.warn("Could not load auth binding", err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const cacheKey = LOCAL_STORAGE_KEY + ":" + currentUserId + ":" + currentStaffId;
  const version = useRef(0);
  const loadTasks = async () => {
    const request = ++version.current;
    if (!currentUserId || !currentStaffId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("emis_staff_tasks")
        .select("*")
        .order("position", { ascending: true })
        .order("created_at", { ascending: false });

      if (request !== version.current) return;
      setDelegated(
        error
          ? []
          : (data ?? [])
              .filter(
                (row) =>
                  row.created_by_staff_id === currentStaffId &&
                  row.assigned_to_staff_id &&
                  row.assigned_to_staff_id !== currentStaffId,
              )
              .map((row) => ({
                task_id: row.task_id,
                title: row.title,
                progression: row.progression as ProgressionStage,
              })),
      );
      if (error) {
        if (error.code === "42501" || error.code?.startsWith("PGRST")) {
          setTasks([]);
          localStorage.removeItem(cacheKey);
        } else loadLocalFallback();
      } else if (data && data.length > 0) {
        const mapped: StaffTask[] = (data as any[])
          .filter((row) =>
            (row.assigned_to_staff_id ?? row.staff_id)
              ? (row.assigned_to_staff_id ?? row.staff_id) === currentStaffId
              : row.user_id === currentUserId,
          )
          .map((row) => ({
            task_id: row.task_id,
            assigned_to_staff_id: row.assigned_to_staff_id ?? null,
            title: row.title,
            description: row.description || "",
            progression: (row.progression || "todo") as ProgressionStage,
            priority: (row.priority || "medium") as any,
            start_date: row.start_date ?? null,
            due_date: row.due_date ?? null,
            jira_key: row.jira_key,
            jira_issue_type: row.jira_issue_type || "Task",
            position: row.position ?? 0,
            tags: Array.isArray(row.tags) ? row.tags : [],
            estimated_hours: row.estimated_hours,
            completed_at: row.completed_at,
            created_at: row.created_at || new Date().toISOString(),
            reminder_state: row.reminder_state ?? null,
            attachments: Array.isArray(row.attachments) ? row.attachments : [],
            linked_report_id: row.linked_report_id ?? null,
            review_feedback: row.review_feedback ?? null,
          }));
        setTasks(mapped);
        localStorage.setItem(cacheKey, JSON.stringify(mapped));
      } else {
        setTasks([]);
        localStorage.removeItem(cacheKey);
      }
    } catch {
      if (request === version.current) loadLocalFallback();
    } finally {
      if (request === version.current) setLoading(false);
    }
  };

  const loadLocalFallback = () => {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        setTasks(JSON.parse(raw));
        return;
      }
    } catch {}
    setTasks([]);
  };

  useEffect(() => {
    void loadTasks();
  }, [currentUserId, currentStaffId]);

  useTaskSync(loadTasks);
  // ── Due-date reminder notifications ─────────────────────────────────────────
  // On load (and whenever tasks change), surface a single in-app reminder for
  // approaching and overdue tasks that have not been notified yet. The
  // notification insert is scoped by RLS to the current staff binding and
  // deduped via reminder_state so the bell never spams.
  useEffect(() => {
    if (!currentStaffId) return;
    const dueTasks = tasks.filter(
      (t) => t.progression !== "done" && (isOverdue(t.due_date) || isApproaching(t.due_date)),
    );
    if (dueTasks.length === 0) return;

    (async () => {
      let changed = false;
      const next = tasks.map((t) => {
        const overdue = isOverdue(t.due_date);
        const approaching = isApproaching(t.due_date);
        if (t.progression === "done" || (!overdue && !approaching)) return t;
        const state = t.reminder_state ?? {};
        const shouldFireOverdue = overdue && !state.overdue_sent;
        const shouldFireApproaching = approaching && !state.approaching_sent;
        if (!shouldFireOverdue && !shouldFireApproaching) return t;

        const daysWord = overdue
          ? "is overdue"
          : `is due in ${Math.max(0, APPROACHING_REMINDER_DAYS)} day(s)`;
        const msg = `Task "${t.title}" ${daysWord}${t.due_date ? ` (${t.due_date})` : ""}.`;
        void supabase.from("emis_notifications" as any).insert({
          recipient_staff_id: currentStaffId,
          notification_type: overdue ? "task_overdue" : "task_due_soon",
          message: msg.slice(0, 500),
        });
        changed = true;
        return {
          ...t,
          reminder_state: {
            approaching_sent: shouldFireApproaching
              ? new Date().toISOString()
              : (state.approaching_sent ?? null),
            overdue_sent: shouldFireOverdue
              ? new Date().toISOString()
              : (state.overdue_sent ?? null),
          },
        };
      });
      if (changed) {
        setTasks(next);
        localStorage.setItem(cacheKey, JSON.stringify(next));
        for (const t of next) {
          if (
            !t.task_id.startsWith("starter-") &&
            !t.task_id.startsWith("local-") &&
            t.reminder_state
          ) {
            void supabase
              .from("emis_staff_tasks" as any)
              .update({ reminder_state: t.reminder_state })
              .eq("task_id", t.task_id);
          }
        }
      }
    })();
  }, [tasks, currentStaffId, cacheKey]);

  const saveTask = async (
    editingTask: StaffTask | null,
    data: {
      title: string;
      description: string;
      progression: ProgressionStage;
      priority: "low" | "medium" | "high" | "urgent";
      start_date: string | null;
      due_date: string | null;
      jira_key: string | null;
      jira_issue_type: string;
      tags: string[];
      estimated_hours: number | null;
      attachments?: StaffTask["attachments"];
    },
  ) => {
    // Lead-only completion rule: staff cannot mark their own work Done. The
    // staff UI may move a task up to Pending Review to submit for review; the
    // assigned reviewer (Lead) completes it.
    if (data.progression === "done") {
      return;
    }
    if (!currentStaffId || !currentUserId)
      throw Object.assign(new Error("Missing staff binding"), { code: "42501" });
    const values = {
      ...data,
      attachments: data.attachments ?? editingTask?.attachments ?? [],
      completed_at: null,
    };
    const table = supabase.from("emis_staff_tasks" as any);
    const write = editingTask
      ? table
          .update({ ...values, updated_at: new Date().toISOString() })
          .eq("task_id", editingTask.task_id)
      : table.insert({
          ...values,
          user_id: currentUserId,
          staff_id: currentStaffId,
          position: tasks.filter((t) => t.progression === data.progression).length,
        });
    const { error } = await write.select("task_id").single();
    if (error) throw error;
    await loadTasks();
  };

  const deleteTask = async (taskId: string) => {
    const { error } = await supabase
      .from("emis_staff_tasks" as any)
      .delete()
      .eq("task_id", taskId)
      .select("task_id")
      .single();
    if (error) throw error;
    await loadTasks();
  };

  const moveTask = async (taskId: string, targetCol: ProgressionStage) => {
    const task = tasks.find((t) => t.task_id === taskId);
    if (
      !task ||
      task.progression === targetCol ||
      task.progression === "done" ||
      targetCol === "done"
    )
      return;
    const { error } = await supabase
      .from("emis_staff_tasks" as any)
      .update({ progression: targetCol, completed_at: null, updated_at: new Date().toISOString() })
      .eq("task_id", taskId)
      .eq("progression", task.progression)
      .select("task_id")
      .single();
    await loadTasks();
    if (error) throw error;
  };

  return {
    tasks,
    delegated,
    loading,
    loadTasks,
    saveTask,
    deleteTask,
    moveTask,
  };
}
