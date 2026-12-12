// Data hook for the Unified Organisational Workflow module.
//
// Loads the current staff record, departments, the full set of cross-department
// requests, the central activity history and linked workflow tasks, and exposes
// the actions that drive the unified request lifecycle (create, advance, reject,
// return, forward, comment) and task tracking (create, update progress, close).
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useRealtimeData, type RealtimeTable } from "../../use-realtime";
import { toast } from "sonner";
import {
  WORKFLOW_TABLE,
  HISTORY_TABLE,
  TASKS_TABLE,
  type WorkflowRequest,
  type WorkflowHistoryEntry,
  type WorkflowTask,
  type DeptOption,
  type StaffOption,
  newReference,
} from "./unifiedWorkflowTypes";

export interface CurrentStaff {
  staffId: string | null;
  fullName: string;
  departmentCode: string | null;
  position: string;
}

export interface UnifiedWorkflowState {
  loading: boolean;
  error: string | null;
  current: CurrentStaff;
  departments: DeptOption[];
  staff: StaffOption[];
  requests: WorkflowRequest[];
  history: WorkflowHistoryEntry[];
  tasks: WorkflowTask[];
}

function errMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: string }).message);
  return "An error occurred.";
}

async function resolveCurrent(): Promise<CurrentStaff> {
  const fallback: CurrentStaff = {
    staffId: null,
    fullName: "",
    departmentCode: null,
    position: "",
  };
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ...fallback, fullName: "Guest" };
    const { data: binding, error: bindingError } = await supabase
      .from("emis_staff_auth_bindings")
      .select("staff_id")
      .eq("auth_user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (bindingError) throw bindingError;
    if (!binding?.staff_id) return fallback;
    const { data, error: staffError } = await supabase
      .from("emis_staff")
      .select("staff_id, full_name, department_code, position")
      .eq("staff_id", binding.staff_id)
      .eq("status", "active")
      .maybeSingle();
    if (staffError) throw staffError;
    if (!data) return fallback;
    return {
      staffId: data.staff_id,
      fullName: data.full_name ?? "Staff",
      departmentCode: data.department_code ?? null,
      position: data.position ?? "",
    };
  } catch {
    return fallback;
  }
}

/** Strongly typed insert payload for a new unified request. */
interface RequestInsert {
  reference: string;
  originating_department_code: string;
  receiving_department_code: string;
  requesting_employee: string | null;
  request_category: string | null;
  assigned_reviewer: string | null;
  responsible_officer: string | null;
  priority: string;
  title: string;
  description: string;
  status: string;
  due_date: string | null;
  required_completion_date: string | null;
  created_by_staff_id: string | null;
  supporting_docs: Json[];
  comments: Json[];
  rejection_reason?: string;
  parent_request_id?: string;
  original_reference?: string;
}

interface TaskInsert {
  request_id: string;
  title: string;
  description: string;
  responsible_employee: string | null;
  responsible_staff_id: string | null;
  department_code: string | null;
  deadline: string | null;
  priority: string;
  progress: number;
  status: string;
  comments: never[];
  evidence: never[];
  created_by_staff_id: string | null;
}

export function useUnifiedWorkflow(): UnifiedWorkflowState & {
  reload: () => Promise<void>;
  createRequest: (input: {
    originating_department_code: string;
    receiving_department_code: string;
    requesting_employee?: string | null;
    request_category?: string;
    assigned_reviewer?: string | null;
    responsible_officer?: string | null;
    priority?: string;
    title: string;
    description?: string;
    due_date?: string | null;
    required_completion_date?: string | null;
  }) => Promise<WorkflowRequest | null>;
  advanceStatus: (id: string, status: string, comment?: string) => Promise<boolean>;
  rejectRequest: (id: string, reason: string) => Promise<boolean>;
  returnForCorrection: (id: string, notes: string) => Promise<boolean>;
  forwardRequest: (id: string, toDept: string, note: string) => Promise<boolean>;
  addComment: (id: string, message: string) => Promise<boolean>;
  createTask: (input: {
    request_id: string;
    title: string;
    description?: string;
    responsible_employee?: string | null;
    responsible_staff_id?: string | null;
    department_code?: string | null;
    deadline?: string | null;
    priority?: string;
  }) => Promise<WorkflowTask | null>;
  updateTask: (id: string, patch: Record<string, unknown>) => Promise<boolean>;
  sendReminder: (id: string, message: string) => Promise<boolean>;
} {
  const [state, setState] = useState<UnifiedWorkflowState>({
    loading: true,
    error: null,
    current: { staffId: null, fullName: "", departmentCode: null, position: "" },
    departments: [],
    staff: [],
    requests: [],
    history: [],
    tasks: [],
  });

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const [current, deptRes, staffRes, reqRes, histRes, taskRes] = await Promise.all([
        resolveCurrent(),
        supabase.from("emis_departments").select("code, name").order("name"),
        supabase
          .from("emis_staff")
          .select("staff_id, full_name, position, department_code")
          .eq("status", "active")
          .order("full_name"),
        supabase.from(WORKFLOW_TABLE).select("*").order("created_at", { ascending: false }),
        supabase
          .from(HISTORY_TABLE)
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from(TASKS_TABLE).select("*").order("updated_at", { ascending: false }),
      ]);

      if (reqRes.error) throw reqRes.error;
      if (histRes.error) throw histRes.error;
      if (taskRes.error) throw taskRes.error;

      setState({
        loading: false,
        error: null,
        current,
        departments: ((deptRes.data as DeptOption[]) ?? []).map((d) => ({
          code: String(d.code),
          name: String(d.name),
        })),
        staff: ((staffRes.data as StaffOption[]) ?? []).map((s) => ({
          staff_id: String(s.staff_id),
          full_name: String(s.full_name ?? ""),
          position: String(s.position ?? ""),
          department_code: s.department_code ?? null,
        })),
        requests: (reqRes.data as unknown as WorkflowRequest[]) ?? [],
        history: (histRes.data as unknown as WorkflowHistoryEntry[]) ?? [],
        tasks: (taskRes.data as unknown as WorkflowTask[]) ?? [],
      });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errMsg(e) }));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useRealtimeData([WORKFLOW_TABLE, HISTORY_TABLE, TASKS_TABLE] as RealtimeTable[], {
    onChange: () => void reload(),
    onReconnect: () => void reload(),
    initialSync: false,
  });

  const logHistory = useCallback(
    async (
      requestId: string,
      action: string,
      fromStatus: string | null,
      toStatus: string | null,
      comments: string,
      actorStaffId: string | null,
      actorName: string,
    ) => {
      try {
        const { error } = await supabase.from(HISTORY_TABLE).insert({
          request_id: requestId,
          actor_staff_id: actorStaffId,
          actor_name: actorName,
          action,
          from_status: fromStatus,
          to_status: toStatus,
          comments,
        });
        if (error) throw error;
      } catch (err) {
        console.error("[EMIS audit history] insert failed", err);
        toast.error(
          "The record was saved, but audit history could not be written. Contact support.",
        );
      }
    },
    [],
  );

  const notify = useCallback(
    async (departmentCode: string, message: string, recipients?: string[], recordId?: string) => {
      try {
        const { dispatchWorkflowNotificationFn } =
          await import("../../staff-submission-notifications.functions");
        const result = await dispatchWorkflowNotificationFn({
          data: {
            departmentCode,
            type: "unified_workflow",
            message,
            ...(recipients ? { recipients } : {}),
            ...(recordId ? { recordId, recordType: "unified_request" } : {}),
          },
        });
        if (!result.ok || result.notified === 0) {
          toast.warning("Record saved, but no workflow recipient was notified.");
        }
      } catch (error) {
        console.error("[EMIS workflow notification] delivery failed", error);
        toast.warning("Record saved, but its notification could not be dispatched.");
      }
    },
    [],
  );

  const createRequest = useCallback(
    async (input: {
      originating_department_code: string;
      receiving_department_code: string;
      requesting_employee?: string | null;
      request_category?: string;
      assigned_reviewer?: string | null;
      responsible_officer?: string | null;
      priority?: string;
      title: string;
      description?: string;
      due_date?: string | null;
      required_completion_date?: string | null;
    }): Promise<WorkflowRequest | null> => {
      if (!state.current.staffId || !state.current.departmentCode) {
        toast.error("An active EMIS staff binding and department are required.");
        return null;
      }
      const ref = newReference();
      const payload: RequestInsert = {
        reference: ref,
        originating_department_code: input.originating_department_code,
        receiving_department_code: input.receiving_department_code,
        requesting_employee: input.requesting_employee ?? null,
        request_category: input.request_category ?? "General",
        assigned_reviewer: input.assigned_reviewer ?? null,
        responsible_officer: input.responsible_officer ?? null,
        priority: input.priority ?? "Normal",
        title: input.title,
        description: input.description ?? "",
        status: "Submitted",
        due_date: input.due_date ?? null,
        required_completion_date: input.required_completion_date ?? null,
        created_by_staff_id: state.current.staffId,
        supporting_docs: [],
        comments: [],
      };
      const { data, error } = await supabase
        .from(WORKFLOW_TABLE)
        .insert(payload)
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
        return null;
      }
      const created = data as unknown as WorkflowRequest;
      // The AFTER INSERT database trigger records the creation in the same transaction.
      await notify(
        input.receiving_department_code,
        `New unified request ${ref}: ${input.title.slice(0, 140)}`,
        undefined,
        created.id,
      );
      toast.success(`Request ${ref} created.`);
      await reload();
      return created;
    },
    [logHistory, notify, reload, state.current],
  );

  const advanceStatus = useCallback(
    async (id: string, status: string, comment?: string): Promise<boolean> => {
      const req = state.requests.find((r) => r.id === id);
      if (!req) return false;
      const patch: Record<string, unknown> = { status };
      if (status === "Completed" || status === "Verified" || status === "Closed")
        patch["completed_at"] = new Date().toISOString();
      if ((status === "Rejected" || status === "Returned for Correction") && !comment?.trim()) {
        toast.error("Please provide a documented reason.");
        return false;
      }
      if (status === "Rejected" || status === "Returned for Correction") {
        patch["rejection_reason"] = comment!.trim();
      }
      const { error } = await supabase
        .from(WORKFLOW_TABLE)
        .update(patch as never)
        .eq("id", id);
      if (error) {
        toast.error(error.message);
        return false;
      }
      // Status and chronological audit are committed atomically by database triggers.
      await notify(
        req.originating_department_code,
        `Request ${req.reference} advanced to ${status}.`,
        undefined,
        req.id,
      );
      toast.success(`Request moved to ${status}.`);
      await reload();
      return true;
    },
    [logHistory, notify, reload, state.requests, state.current],
  );

  const rejectRequest = useCallback(
    async (id: string, reason: string): Promise<boolean> => {
      const req = state.requests.find((r) => r.id === id);
      if (!req || !reason.trim()) return false;
      const { error } = await supabase
        .from(WORKFLOW_TABLE)
        .update({ status: "Rejected", rejection_reason: reason.trim() })
        .eq("id", id);
      if (error) {
        toast.error(error.message);
        return false;
      }
      // The database writes an immutable status-history entry with this update.
      await notify(
        req.originating_department_code,
        `Request ${req.reference} was rejected: ${reason.trim().slice(0, 120)}`,
        undefined,
        req.id,
      );
      toast.success("Request rejected.");
      await reload();
      return true;
    },
    [logHistory, notify, reload, state.requests, state.current],
  );

  const returnForCorrection = useCallback(
    async (id: string, notes: string): Promise<boolean> => {
      const req = state.requests.find((r) => r.id === id);
      if (!req || !notes.trim()) return false;
      const { error } = await supabase
        .from(WORKFLOW_TABLE)
        .update({ status: "Returned for Correction", rejection_reason: notes.trim() })
        .eq("id", id);
      if (error) {
        toast.error(error.message);
        return false;
      }
      // The database writes an immutable status-history entry with this update.
      await notify(
        req.originating_department_code,
        `Request ${req.reference} returned for correction: ${notes.trim().slice(0, 120)}`,
        undefined,
        req.id,
      );
      toast.success("Request returned for correction.");
      await reload();
      return true;
    },
    [logHistory, notify, reload, state.requests, state.current],
  );

  const forwardRequest = useCallback(
    async (id: string, toDept: string, note: string): Promise<boolean> => {
      const req = state.requests.find((r) => r.id === id);
      if (!req || !toDept) return false;
      const ref = newReference("FWD");
      const payload: RequestInsert = {
        reference: ref,
        original_reference: req.original_reference || req.reference,
        parent_request_id: req.id,
        originating_department_code: req.originating_department_code,
        receiving_department_code: toDept,
        requesting_employee: req.requesting_employee ?? null,
        request_category: req.request_category ?? "General",
        assigned_reviewer: null,
        responsible_officer: req.responsible_officer ?? null,
        priority: req.priority,
        title: req.title,
        description: `Forwarded from ${req.reference}. ${note.trim()}`,
        status: "Submitted",
        due_date: req.due_date,
        required_completion_date: req.required_completion_date,
        created_by_staff_id: state.current.staffId,
        supporting_docs: (req.supporting_docs ?? []) as Json[],
        comments: (req.comments ?? []) as Json[],
      };
      const { data: forwarded, error } = await supabase
        .from(WORKFLOW_TABLE)
        .insert(payload)
        .select("id")
        .single();
      if (error) {
        toast.error(error.message);
        return false;
      }
      await logHistory(
        req.id,
        `Forwarded to ${toDept}`,
        req.status,
        req.status,
        note.trim(),
        state.current.staffId,
        state.current.fullName,
      );
      await notify(
        toDept,
        `Request ${req.reference} forwarded to your department: ${req.title.slice(0, 120)}`,
        undefined,
        forwarded?.id,
      );
      toast.success(`Request forwarded to ${toDept} as ${ref}.`);
      await reload();
      return true;
    },
    [logHistory, notify, reload, state.requests, state.current],
  );

  const addComment = useCallback(
    async (id: string, message: string): Promise<boolean> => {
      const req = state.requests.find((r) => r.id === id);
      if (!req || !message.trim()) return false;
      const next = [
        ...((req.comments as unknown as { author: string; message: string; at: string }[]) ?? []),
        {
          author: state.current.fullName || "Staff",
          message: message.trim(),
          at: new Date().toISOString(),
        },
      ];
      const { error } = await supabase
        .from(WORKFLOW_TABLE)
        .update({ comments: next as never })
        .eq("id", id);
      if (error) {
        toast.error(error.message);
        return false;
      }
      toast.success("Comment added.");
      await reload();
      return true;
    },
    [reload, state.requests, state.current],
  );

  const createTask = useCallback(
    async (input: {
      request_id: string;
      title: string;
      description?: string;
      responsible_employee?: string | null;
      responsible_staff_id?: string | null;
      department_code?: string | null;
      deadline?: string | null;
      priority?: string;
    }): Promise<WorkflowTask | null> => {
      const payload: TaskInsert = {
        request_id: input.request_id,
        title: input.title,
        description: input.description ?? "",
        responsible_employee: input.responsible_employee ?? null,
        responsible_staff_id: input.responsible_staff_id ?? null,
        department_code: input.department_code ?? null,
        deadline: input.deadline ?? null,
        priority: input.priority ?? "Normal",
        progress: 0,
        status: "Pending",
        comments: [],
        evidence: [],
        created_by_staff_id: state.current.staffId,
      };
      const { data, error } = await supabase.from(TASKS_TABLE).insert(payload).select("*").single();
      if (error) {
        toast.error(error.message);
        return null;
      }
      const req = state.requests.find((r) => r.id === input.request_id);
      if (req)
        await logHistory(
          req.id,
          "Task created",
          req.status,
          req.status,
          `Task: ${input.title}`,
          state.current.staffId,
          state.current.fullName,
        );
      toast.success("Task created.");
      await reload();
      return data as unknown as WorkflowTask;
    },
    [logHistory, reload, state.requests, state.current],
  );

  const updateTask = useCallback(
    async (id: string, patch: Record<string, unknown>): Promise<boolean> => {
      const { error } = await supabase
        .from(TASKS_TABLE)
        .update(patch as never)
        .eq("id", id);
      if (error) {
        toast.error(error.message);
        return false;
      }
      toast.success("Task updated.");
      await reload();
      return true;
    },
    [reload],
  );

  const sendReminder = useCallback(
    async (id: string, message: string): Promise<boolean> => {
      const req = state.requests.find((r) => r.id === id);
      if (!req) return false;
      await notify(
        req.receiving_department_code,
        `Reminder for ${req.reference}: ${
          message || "Deadline approaching — please action this request."
        }`,
        undefined,
        req.id,
      );
      await logHistory(
        req.id,
        "Reminder sent",
        req.status,
        req.status,
        message || "Reminder manually requested by an authorized user.",
        state.current.staffId,
        state.current.fullName,
      );
      toast.success("Reminder sent.");
      return true;
    },
    [logHistory, notify, state.requests, state.current],
  );

  return {
    ...state,
    reload,
    createRequest,
    advanceStatus,
    rejectRequest,
    returnForCorrection,
    forwardRequest,
    addComment,
    createTask,
    updateTask,
    sendReminder,
  };
}
