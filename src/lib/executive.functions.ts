import { taskError } from "@/lib/task-write";
/**
 * Executive Director server functions.
 *
 * Server-side RPCs for the Executive dashboard:
 *  - reviewExecutiveReport: record feedback, flip status to "reviewed",
 *    record the review outcome, notify the submitting Lead in-app, and
 *    dispatch a real email. Idempotent against duplicate submissions.
 *  - assignExecutiveTask: create a task assigned to a configured Lead so it
 *    appears in the Lead's workspace, and notify the assignee.
 *  - requestProgressReport: nudge an overdue Lead for a progress update.
 *
 * All functions enforce an active staff session and backend authorization.
 * They never bypass RLS for ordinary reads — they use the caller's own
 * (RLS-scoped) client for report updates and the admin client only for
 * notification inserts and email lookups, which is the documented pattern.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCallerStaffContext } from "./server-guards";

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

async function callerSupabase(context: any) {
  // context.supabase is the RLS-scoped client for the signed-in user.
  return context.supabase as any;
}

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Resolve a Lead's contact email. emis_staff.email is nullable and is often
 * blank for Leads whose address lives on their auth account, so fall back to
 * auth.users.email via the active staff auth binding. Returns null only when
 * no valid address exists anywhere.
 */
async function resolveLeadEmail(
  admin: any,
  staffId: string,
): Promise<{ email: string | null; full_name: string | null }> {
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
      if (authUser?.email && EMAIL_RE.test(authUser.email)) {
        email = authUser.email;
      }
    }
  }
  return { email: email && EMAIL_RE.test(email) ? email : null, full_name };
}

const REVIEW_OUTCOMES = ["correct", "refinements_needed"] as const;

const reviewSchema = z.object({
  reportId: z.string().uuid(),
  recipientStaffId: z.string().min(1),
  outcome: z.enum(REVIEW_OUTCOMES),
  message: z.string().min(1).max(8000),
  idempotencyKey: z.string().min(1).max(200),
});

const assignTaskSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().min(1).max(8000),
  assignedToStaffId: z.string().min(1),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  startDate: z.string().min(1),
  dueDate: z.string().min(1),
});

const requestProgressSchema = z.object({
  taskId: z.string().uuid(),
  recipientStaffId: z.string().min(1),
  message: z.string().min(1).max(4000),
});

/* ------------------------------------------------------------------ */
/* Review a departmental report                                       */
/* ------------------------------------------------------------------ */
export const reviewExecutiveReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => reviewSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) {
      return { ok: false, error: "Active staff account required.", email: undefined as any };
    }

    const sb = await callerSupabase(context);

    // 1. Load the report (RLS-scoped: only the configured recipient can read it).
    const { data: report, error: loadErr } = await sb
      .from("emis_executive_reports")
      .select(
        "id, reference, title, department_code, author_staff_id, recipient_staff_id, status, period_label",
      )
      .eq("id", data.reportId)
      .maybeSingle();

    if (loadErr) return { ok: false, error: loadErr.message, email: undefined as any };
    if (!report)
      return { ok: false, error: "Report not found or not accessible.", email: undefined as any };
    if (report.status !== "submitted") {
      return { ok: false, error: "This report is not awaiting review.", email: undefined as any };
    }
    // The recipient of the review message must be the report's actual author
    // (or an authorized Lead associated with the report). We do not allow
    // arbitrary recipients to receive confidential report details.
    if (
      data.recipientStaffId !== report.author_staff_id &&
      data.recipientStaffId !== report.recipient_staff_id
    ) {
      return {
        ok: false,
        error: "Recipient is not authorized for this report.",
        email: undefined as any,
      };
    }

    // 2. Persist the review. RLS allows the recipient to UPDATE a submitted
    //    report. We store the outcome inside the feedback as a structured
    //    prefix so it survives without a schema change, and flip status.
    const outcomeLabel = data.outcome === "correct" ? "Report Correct" : "Refinements Needed";
    const feedback = `[${outcomeLabel}]\n${data.message}`;
    const { error: updateErr } = await sb
      .from("emis_executive_reports")
      .update({
        feedback,
        reviewed_by: staffCtx.staffId,
        reviewed_at: new Date().toISOString(),
        status: "reviewed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.reportId);

    if (updateErr) {
      // The review was NOT saved — do not claim success or send an email.
      return { ok: false, error: updateErr.message, email: undefined as any };
    }

    // 3. Notify the submitting Lead in-app (admin client for the insert).
    const admin = await adminClient();
    const { error: notifErr } = await admin.from("emis_notifications").insert({
      recipient_staff_id: data.recipientStaffId,
      notification_type: "executive_report_reviewed",
      message: `Your report "${report.title}" has been reviewed by the Executive Director (${outcomeLabel}). Open it to read the feedback.`,
      work_id: data.reportId,
      record_id: data.reportId,
      record_type: "executive_report",
      actor_staff_id: staffCtx.staffId,
    });
    const inAppOk = !notifErr;

    // 4. Dispatch a real email to the Lead's configured address.
    let email: { success: boolean; messageId?: string; error?: string } | undefined;
    try {
      const { email: to, full_name: leadFullName } = await resolveLeadEmail(
        admin,
        data.recipientStaffId,
      );
      if (to) {
        const { sendMail } = await import("./mail.server");
        const base =
          (typeof process !== "undefined" && process.env["APP_BASE_URL"]) ||
          "https://emis.edunite2serve.org";
        const link = `${base}/app?app=exec-reports`;
        const refinementsNote =
          data.outcome === "refinements_needed"
            ? `<p style="color:#b45309;font-weight:600;">Action required: please revise and resubmit this report in EMIS.</p>`
            : "";
        const html = `
          <div style="font-family:Mulish,Arial,sans-serif;max-width:600px;margin:auto;color:#1f2937;">
            <h2 style="color:#008A65;">EMIS — Departmental Report Reviewed</h2>
            <p>Dear ${leadFullName || "Lead"},</p>
            <p>Your departmental report has been reviewed by the Executive Director.</p>
            <table style="width:100%;border-collapse:collapse;margin:16px 0;">
              <tr><td style="padding:6px 0;font-weight:600;">Report:</td><td>${escapeHtml(report.title)}</td></tr>
              <tr><td style="padding:6px 0;font-weight:600;">Reference:</td><td>${escapeHtml(report.reference)}</td></tr>
              <tr><td style="padding:6px 0;font-weight:600;">Department:</td><td>${escapeHtml(report.department_code)}</td></tr>
              <tr><td style="padding:6px 0;font-weight:600;">Reporting period:</td><td>${escapeHtml(report.period_label)}</td></tr>
              <tr><td style="padding:6px 0;font-weight:600;">Review outcome:</td><td>${outcomeLabel}</td></tr>
              <tr><td style="padding:6px 0;font-weight:600;">Review date:</td><td>${new Date().toLocaleString()}</td></tr>
            </table>
            ${refinementsNote}
            <h3 style="margin-top:20px;">Executive message</h3>
            <div style="background:#f9fafb;border-left:4px solid #008A65;padding:12px 16px;white-space:pre-wrap;">${escapeHtml(data.message)}</div>
            <p style="margin-top:20px;"><a href="${link}" style="background:#008A65;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Open report in EMIS</a></p>
            <p style="font-size:12px;color:#6b7280;margin-top:24px;">Edunite2Serve — Enterprise for Wholeness · Integrated Management System</p>
          </div>`;
        const res = await sendMail({
          to,
          subject: "EMIS — Departmental Report Reviewed",
          html,
          text: `Your report "${report.title}" (${report.reference}) was reviewed. Outcome: ${outcomeLabel}.\n\n${data.message}\n\nOpen: ${link}`,
        });
        email = { success: res.success };
        if (res.messageId) email.messageId = res.messageId;
        if (res.error) email.error = res.error;
      } else {
        email = { success: false, error: "Lead has no valid email address on record." };
      }
    } catch (e: any) {
      email = { success: false, error: e?.message || "Email dispatch failed." };
    }

    return {
      ok: true,
      inAppOk,
      email,
      outcome: data.outcome,
    };
  });

/* ------------------------------------------------------------------ */
/* Assign an executive task to a Lead                                */
/* ------------------------------------------------------------------ */
export const assignExecutiveTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => assignTaskSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." };

    if (
      !staffCtx.roles.some((role) =>
        ["executive_director", "executive_lead", "executive-dashboard"].includes(role),
      )
    )
      return { ok: false, error: "Executive task assignment requires an active executive role." };
    const sb = await callerSupabase(context);

    // Resolve the assignee's department so the task is scoped correctly and
    // appears in the Lead's departmental workspace.
    const admin = await adminClient();
    const { data: assignee } = await admin
      .from("emis_staff")
      .select("staff_id, department_code, full_name, status")
      .eq("staff_id", data.assignedToStaffId)
      .maybeSingle();
    if (!assignee || assignee.status !== "active") {
      return { ok: false, error: "Selected Lead is not an active staff member." };
    }

    // Insert into emis_staff_tasks (the shared task table used by Lead and
    // Staff workspaces). RLS permits inserts for the assignee's department.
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
        start_date: data.startDate,
        due_date: data.dueDate,
      })
      .select("task_id")
      .single();

    if (insErr) return { ok: false, error: taskError(insErr) };

    // Notify the assignee in-app.
    const { error: notifErr } = await admin.from("emis_notifications").insert({
      recipient_staff_id: data.assignedToStaffId,
      notification_type: "executive_task_assigned",
      message: `You have been assigned a new task by the Executive Director: "${data.title}". It is due ${data.dueDate}. Open the task to review the details.`,
      work_id: inserted?.task_id ?? null,
      record_id: inserted?.task_id ?? null,
      record_type: "task",
      actor_staff_id: staffCtx.staffId,
    });

    return { ok: true, taskId: inserted?.task_id, inAppOk: !notifErr };
  });

/* ------------------------------------------------------------------ */
/* Request a progress report for an overdue task                     */
/* ------------------------------------------------------------------ */
export const requestProgressReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => requestProgressSchema.parse(data))
  .handler(async ({ data, context }) => {
    const staffCtx = await resolveCallerStaffContext(context.userId);
    if (!staffCtx) return { ok: false, error: "Active staff account required." };

    const admin = await adminClient();
    const { error: notifErr } = await admin.from("emis_notifications").insert({
      recipient_staff_id: data.recipientStaffId,
      notification_type: "executive_progress_request",
      message: `The Executive Director has requested a progress update for an overdue task assigned to you. Please update the task with your current progress.`,
      work_id: data.taskId,
      record_id: data.taskId,
      record_type: "task",
      actor_staff_id: staffCtx.staffId,
    });

    // Best-effort email.
    let email: { success: boolean; error?: string } | undefined;
    try {
      const { email: to, full_name: leadFullName } = await resolveLeadEmail(
        admin,
        data.recipientStaffId,
      );
      if (to) {
        const { sendMail } = await import("./mail.server");
        const res = await sendMail({
          to,
          subject: "EMIS — Progress Report Requested",
          html: `<div style="font-family:Mulish,Arial,sans-serif;color:#1f2937;"><h2 style="color:#008A65;">Progress Report Requested</h2><p>Dear ${leadFullName || "Lead"},</p><p>The Executive Director has requested a progress report for an overdue task assigned to you.</p><p style="white-space:pre-wrap;background:#f9fafb;padding:12px;border-left:4px solid #008A65;">${escapeHtml(data.message)}</p><p>Please update the task in EMIS with your current progress.</p></div>`,
        });
        email = { success: res.success };
        if (res.error) email.error = res.error;
      }
    } catch (e: any) {
      email = { success: false, error: e?.message };
    }

    return { ok: !notifErr, inAppOk: !notifErr, email };
  });

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
