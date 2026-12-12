import { taskError } from "@/lib/task-write";
/**
 * Executive Decision Management server functions.
 *
 * Persistent executive decisions with a full lifecycle workflow:
 *   Draft → Issued → Acknowledged → In Progress → Submitted for Verification
 *        → Verified → Closed   (with Return for further action at any stage).
 *
 * Reuses the existing EMIS infrastructure: the caller's RLS-scoped client for
 * decision writes, the admin client only for notification inserts and email
 * lookups (the documented pattern). Decisions live in emis_executive_decisions;
 * follow-up actions reuse emis_staff_tasks via linked_decision_id.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCallerStaffContext } from "./server-guards";

async function callerSupabase(context: any) {
  return context.supabase as any;
}

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

function isExecutive(ctx: { roles: string[]; dashboardKey: string | null }): boolean {
  return ctx.roles.some((role) => ["executive_director", "executive_lead"].includes(role));
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function resolveLeadEmail(admin: any, staffId: string) {
  const { data: staff } = await admin
    .from("emis_staff")
    .select("email, full_name")
    .eq("staff_id", staffId)
    .maybeSingle();
  const full_name = staff?.full_name ?? null;
  let email = staff?.email ?? null;
  if (!email || !EMAIL_RE.test(email)) {
    const { data: binding } = await admin
      .from("emis_staff_auth_bindings")
      .select("auth_user_id")
      .eq("staff_id", staffId)
      .eq("is_active", true)
      .maybeSingle();
    if (binding?.auth_user_id) {
      const { data: authUser } = await admin
        .from("auth.users")
        .select("email")
        .eq("id", binding.auth_user_id)
        .maybeSingle();
      if (authUser?.email && EMAIL_RE.test(authUser.email)) email = authUser.email;
    }
  }
  return { email: email && EMAIL_RE.test(email) ? email : null, full_name };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const STATUS_FLOW = [
  "draft",
  "issued",
  "acknowledged",
  "in_progress",
  "submitted_for_verification",
  "verified",
  "closed",
] as const;

const createSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(8000).default(""),
  departmentCode: z.string().max(50).optional(),
  assignedToStaffId: z.string().min(1),
  implementationDeadline: z.string().min(1).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  supportingDocuments: z.array(z.any()).default([]),
});

const transitionSchema = z.object({
  decisionId: z.string().uuid(),
  action: z.enum([
    "issue",
    "acknowledge",
    "start",
    "submit_for_verification",
    "verify",
    "close",
    "return",
  ]),
  note: z.string().max(4000).default(""),
});

const progressSchema = z.object({
  decisionId: z.string().uuid(),
  note: z.string().min(1).max(4000),
});

const followUpSchema = z.object({
  decisionId: z.string().uuid(),
  title: z.string().min(1).max(300),
  description: z.string().max(8000).default(""),
  assignedToStaffId: z.string().min(1),
  dueDate: z.string().min(1),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
});

function nextStatus(action: string, current: string): string | null {
  const transitions: Record<string, Record<string, string>> = {
    draft: { issue: "issued" },
    issued: { acknowledge: "acknowledged", return: "returned" },
    acknowledged: { start: "in_progress", return: "returned" },
    in_progress: { submit_for_verification: "submitted_for_verification", return: "returned" },
    submitted_for_verification: { verify: "verified", return: "returned" },
    verified: { close: "closed", return: "returned" },
    returned: { start: "in_progress" },
  };
  return transitions[current]?.[action] ?? null;
}

function genReference(): string {
  const year = new Date().getFullYear();
  return `ED-${year}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

/* ------------------------------------------------------------------ */
/* Create an executive decision (Draft)                               */
/* ------------------------------------------------------------------ */
export const createExecutiveDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => createSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." };
    if (!isExecutive(staffCtx))
      return { ok: false, error: "Executive Management permission required." };
    const sb = await callerSupabase(context);
    const reference = genReference();
    const { data: inserted, error: insErr } = await sb
      .from("emis_executive_decisions")
      .insert({
        reference,
        title: data.title,
        description: data.description,
        department_code: data.departmentCode ?? null,
        assigned_to_staff_id: data.assignedToStaffId,
        issued_by_staff_id: staffCtx.staffId,
        implementation_deadline: data.implementationDeadline ?? null,
        priority: data.priority,
        status: "draft",
        supporting_documents: data.supportingDocuments,
      })
      .select("id, reference")
      .single();
    if (insErr) return { ok: false, error: insErr.message };
    return { ok: true, id: inserted?.id, reference: inserted?.reference };
  });

/* ------------------------------------------------------------------ */
/* Transition a decision through its lifecycle                        */
/* ------------------------------------------------------------------ */
export const transitionExecutiveDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => transitionSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." };
    const sb = await callerSupabase(context);

    const { data: dec, error: loadErr } = await sb
      .from("emis_executive_decisions")
      .select("id, status, title, assigned_to_staff_id, issued_by_staff_id")
      .eq("id", data.decisionId)
      .maybeSingle();
    if (loadErr) return { ok: false, error: loadErr.message };
    if (!dec) return { ok: false, error: "Decision not found or not accessible." };

    const isIssuer = dec.issued_by_staff_id === staffCtx.staffId;
    const isAssignee = dec.assigned_to_staff_id === staffCtx.staffId;
    const newStatus = nextStatus(data.action, dec.status);
    if (!newStatus) return { ok: false, error: `Invalid decision transition from ${dec.status}.` };

    // Authorization per action.
    // Verification / close / return / issue are executive (issuer) actions.
    // Acknowledge / start / submit_for_verification are assignee actions.
    const issuerActions = ["issue", "verify", "close", "return"];
    if (issuerActions.includes(data.action) && (!isIssuer || !isExecutive(staffCtx))) {
      return { ok: false, error: "Only the issuing executive can perform this action." };
    }
    const assigneeActions = ["acknowledge", "start", "submit_for_verification"];
    if (assigneeActions.includes(data.action) && !isAssignee && !isIssuer) {
      return { ok: false, error: "Only the assigned employee can perform this action." };
    }

    const patch: Record<string, unknown> = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };
    if (data.action === "verify") {
      patch["verification_note"] = data.note;
      patch["verified_by"] = staffCtx.staffId;
      patch["verified_at"] = new Date().toISOString();
    }
    if (data.action === "return") {
      // Append a return note as a progress update so the reason is retained.
      const updates = (await sb
        .from("emis_executive_decisions")
        .select("progress_updates")
        .eq("id", data.decisionId)
        .maybeSingle()) as any;
      const arr = Array.isArray(updates?.data?.progress_updates)
        ? updates.data.progress_updates
        : [];
      patch["progress_updates"] = [
        ...arr,
        {
          at: new Date().toISOString(),
          by: staffCtx.staffId,
          type: "return",
          note: data.note || "Returned for further action.",
        },
      ];
    }

    const { error: updErr } = await sb
      .from("emis_executive_decisions")
      .update(patch)
      .eq("id", data.decisionId);
    if (updErr) return { ok: false, error: updErr.message };

    // Notify the other party.
    const admin = await adminClient();
    const recipient =
      data.action === "issue" ||
      data.action === "verify" ||
      data.action === "close" ||
      data.action === "return"
        ? dec.assigned_to_staff_id
        : dec.issued_by_staff_id;
    const verb =
      data.action === "issue"
        ? "issued to you"
        : data.action === "verify"
          ? "verified"
          : data.action === "close"
            ? "closed"
            : data.action === "return"
              ? "returned to you for further action"
              : "updated";
    await admin.from("emis_notifications").insert({
      recipient_staff_id: recipient,
      notification_type: "executive_decision_update",
      message: `Executive decision "${dec.title}" has been ${verb}.`,
      record_id: data.decisionId,
      record_type: "executive_decision",
      actor_staff_id: staffCtx.staffId,
    });

    return { ok: true, status: newStatus };
  });

/* ------------------------------------------------------------------ */
/* Append a progress update to a decision                              */
/* ------------------------------------------------------------------ */
export const addDecisionProgressUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => progressSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." };
    const sb = await callerSupabase(context);

    const { data: dec } = await sb
      .from("emis_executive_decisions")
      .select("progress_updates, assigned_to_staff_id, issued_by_staff_id, title")
      .eq("id", data.decisionId)
      .maybeSingle();
    if (!dec) return { ok: false, error: "Decision not found or not accessible." };
    if (
      dec.assigned_to_staff_id !== staffCtx.staffId &&
      dec.issued_by_staff_id !== staffCtx.staffId
    )
      return { ok: false, error: "Only the decision parties may submit progress updates." };

    const arr = Array.isArray(dec.progress_updates) ? dec.progress_updates : [];
    arr.push({
      at: new Date().toISOString(),
      by: staffCtx.staffId,
      type: "progress",
      note: data.note,
    });
    const { error: updErr } = await sb
      .from("emis_executive_decisions")
      .update({ progress_updates: arr, updated_at: new Date().toISOString() })
      .eq("id", data.decisionId);
    if (updErr) return { ok: false, error: updErr.message };

    // Notify the issuing executive of the progress update.
    const admin = await adminClient();
    await admin.from("emis_notifications").insert({
      recipient_staff_id: dec.issued_by_staff_id,
      notification_type: "executive_decision_progress",
      message: `A progress update was added to decision "${dec.title}".`,
      record_id: data.decisionId,
      record_type: "executive_decision",
      actor_staff_id: staffCtx.staffId,
    });
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Assign a follow-up task linked to a decision (reuses emis_staff_tasks) */
/* ------------------------------------------------------------------ */
export const assignDecisionFollowUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => followUpSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." };
    if (!isExecutive(staffCtx) && !staffCtx.roles.includes("executive-dashboard"))
      return { ok: false, error: "Executive Management permission required." };
    const sb = await callerSupabase(context);
    const admin = await adminClient();
    const { data: decision } = await sb
      .from("emis_executive_decisions")
      .select("issued_by_staff_id")
      .eq("id", data.decisionId)
      .maybeSingle();
    if (!decision || decision.issued_by_staff_id !== staffCtx.staffId)
      return { ok: false, error: "Only the issuing executive can assign a decision follow-up." };

    const { data: assignee } = await admin
      .from("emis_staff")
      .select("staff_id, department_code, full_name, status")
      .eq("staff_id", data.assignedToStaffId)
      .maybeSingle();
    if (!assignee || assignee.status !== "active")
      return { ok: false, error: "Selected staff member is not active." };

    const { data: inserted, error: insErr } = await sb
      .from("emis_staff_tasks")
      .insert({
        title: data.title,
        description: data.description,
        staff_id: data.assignedToStaffId,
        assigned_to_staff_id: data.assignedToStaffId,
        department_code: assignee.department_code,
        priority: data.priority,
        progression: "todo",
        start_date: new Date().toISOString().split("T")[0],
        due_date: data.dueDate,
        linked_decision_id: data.decisionId,
      })
      .select("task_id")
      .single();
    if (insErr) return { ok: false, error: taskError(insErr) };

    await admin.from("emis_notifications").insert({
      recipient_staff_id: data.assignedToStaffId,
      notification_type: "executive_decision_followup",
      message: `A follow-up action has been assigned to you for an executive decision: "${data.title}". Due ${data.dueDate}.`,
      work_id: inserted?.task_id ?? null,
      record_id: data.decisionId,
      record_type: "executive_decision",
      actor_staff_id: staffCtx.staffId,
    });
    return { ok: true, taskId: inserted?.task_id };
  });

export { STATUS_FLOW };
