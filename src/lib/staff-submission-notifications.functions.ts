/**
 * Staff submission notifications — RPC wrappers.
 *
 * Called from client components (StaffAttendanceTab, StaffLeaveTab, etc.)
 * after a successful database write. Triggers email + in-app notifications
 * to both the submitting staff member and their configured reporting recipient.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveStaffMiddleware } from "./server-guards";

const notifySchema = z.object({
  // staffId is optional: when omitted (or empty/mismatched) the authenticated
  // staff identity is resolved from the session binding, so callers that don't
  // have the staff id handy (e.g. SubmitTaskReportModal) can't accidentally
  // notify the wrong person. When supplied, it must match the session binding.
  staffId: z.string().max(64).optional(),
  kind: z.enum(["attendance", "leave", "hr_request", "hr_form", "operational_report"]),
  summary: z.string().min(2).max(500),
  category: z.enum(["hr", "operational", "executive"]).optional(),
  recordId: z.string().uuid().optional(),
  recordType: z.string().max(60).optional(),
});

export const notifyStaffSubmissionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => notifySchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: binding } = await supabaseAdmin
      .from("emis_staff_auth_bindings")
      .select("staff_id")
      .eq("auth_user_id", context.userId)
      .eq("is_active", true)
      .maybeSingle();

    if (!binding?.staff_id) return { ok: false };
    // Resolve the submitting staff from the verified session, not the client.
    const staffId = binding.staff_id;
    if (data.staffId && data.staffId !== staffId) return { ok: false };
    if (!data.recordId) return { ok: false, error: "A persisted submission record is required." };

    if (data.kind === "hr_form") {
      const { data: recentlySaved, error: verifyError } = await (supabaseAdmin as any).rpc(
        "emis_hr_recent_form_submission",
        {
          p_form_id: data.recordId,
          p_staff_id: staffId,
        },
      );
      if (verifyError || recentlySaved !== true) {
        return { ok: false, error: "The submitted HR response could not be verified." };
      }
    } else {
      const sources: Record<string, { table: string; id: string; owner: string }> = {
        attendance: { table: "emis_attendance_records", id: "attendance_id", owner: "staff_id" },
        leave: { table: "emis_leave_requests", id: "leave_id", owner: "staff_id" },
        hr_request: { table: "emis_hr_requests", id: "id", owner: "staff_id" },
        operational_report: {
          table: "emis_operational_reports",
          id: "id",
          owner: "author_staff_id",
        },
      };
      const source = sources[data.kind];
      if (!source) return { ok: false };
      const { data: submission, error: sourceError } = await (supabaseAdmin as any)
        .from(source.table)
        .select(source.owner)
        .eq(source.id, data.recordId)
        .eq(source.owner, staffId)
        .maybeSingle();
      if (sourceError || !submission) {
        return {
          ok: false,
          error: "The submitted record could not be verified for this staff account.",
        };
      }
    }

    const { notifyStaffSubmission } = await import("./staff-submission-notifications.server");
    const opts: Parameters<typeof notifyStaffSubmission>[0] = {
      adminClient: supabaseAdmin,
      staffId,
      kind: data.kind,
      summary: data.summary,
    };
    if (data.category) opts.category = data.category;
    if (data.recordId) opts.recordId = data.recordId;
    // Record types are derived from the verified source kind, not a browser label.
    opts.recordType = data.kind;
    try {
      const outcome = await notifyStaffSubmission(opts);
      return {
        ok: outcome.ok,
        recipientCount: outcome.recipientCount,
        inAppSaved: outcome.inAppSaved,
        emailAccepted: outcome.emailAccepted,
        emailFailed: outcome.emailFailed,
        issues: outcome.issues,
      };
    } catch (err) {
      console.error("[notifyStaffSubmissionFn] notification failed:", err);
      return { ok: false, error: "Report saved, but notification dispatch failed." };
    }
  });

const financeNotifySchema = z.object({
  event: z.enum([
    "submitted",
    "Staff Recommended",
    "Admin Recommended",
    "Management Recommended",
    "ED Approved",
    "Rejected",
    "Returned",
  ]),
  reference: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  amountLabel: z.string().max(80).optional(),
  requesterStaffId: z.string().max(64).optional(),
  comments: z.string().max(300).optional(),
  recordId: z.string().max(120).optional(),
});

export const notifyFinanceUpdateFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => financeNotifySchema.parse(data))
  .handler(async ({ data, context }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { storeInAppNotification } = await import("./notifications.server");

      const { data: binding } = await supabaseAdmin
        .from("emis_staff_auth_bindings")
        .select("staff_id")
        .eq("auth_user_id", context.userId)
        .eq("is_active", true)
        .maybeSingle();

      const actorStaffId = binding?.staff_id ?? null;
      if (!actorStaffId) return { ok: false };

      // Notification events must correspond to a persisted requisition and
      // an actor authorized for the recorded business state.
      const { resolveCallerStaffContext } = await import("./server-guards");
      const staffCtx = await resolveCallerStaffContext(context.userId);
      if (!staffCtx) return { ok: false };
      let reqQuery = supabaseAdmin
        .from("emis_cross_dept_requests")
        .select(
          "id,reference,title,amount,currency,status,created_by_staff_id,receiving_department_code,ed_decided_by_staff_id",
        );
      reqQuery = data.recordId
        ? reqQuery.eq("id", data.recordId)
        : reqQuery.eq("reference", data.reference);
      const { data: requestRow, error: requestError } = await reqQuery.maybeSingle();
      if (
        requestError ||
        !requestRow ||
        !["FD", "FINANCE"].includes(requestRow.receiving_department_code)
      )
        return { ok: false };

      const isCreator = requestRow.created_by_staff_id === actorStaffId;
      const financeRoles = [
        "staff_finance",
        "management_finance",
        "finance_admin",
        "finance_lead",
        "finance-lead",
      ];
      const isFinance =
        staffCtx.departmentCode === "FD" &&
        staffCtx.roles.some((role) => financeRoles.includes(role));
      const isExecutive = staffCtx.roles.some((role) =>
        ["executive_director", "executive_lead"].includes(role),
      );
      const permitted =
        data.event === "submitted"
          ? isCreator && requestRow.status === "Submitted"
          : data.event === "ED Approved"
            ? isExecutive &&
              requestRow.status === "Approved by Executive Director" &&
              requestRow.ed_decided_by_staff_id === actorStaffId
            : data.event === "Rejected" || data.event === "Returned"
              ? (isFinance || isExecutive) &&
                [
                  "Rejected by Executive Director",
                  "Returned by Executive Director",
                  "Returned for Correction",
                ].includes(requestRow.status)
              : isFinance &&
                [
                  "Staff Recommended",
                  "Admin Recommended",
                  "Management Recommended",
                  "Under CFO Review",
                  "Forwarded to Executive Director",
                ].includes(requestRow.status);
      if (!permitted) return { ok: false };
      if (data.requesterStaffId && data.requesterStaffId !== requestRow.created_by_staff_id)
        return { ok: false };
      const reference = requestRow.reference;
      const title = requestRow.title;
      const amountLabel =
        requestRow.amount != null
          ? String(requestRow.amount) + " " + (requestRow.currency ?? "")
          : "";
      const recipients = new Map<string, string>();
      if (requestRow.created_by_staff_id && requestRow.created_by_staff_id !== actorStaffId) {
        const note = data.comments ? ` Comments: ${data.comments.slice(0, 120)}.` : "";
        recipients.set(
          requestRow.created_by_staff_id,
          `Your financial requisition ${reference} ("${title}") has been updated: ${data.event}.${note}`,
        );
      }

      const targetRoles: string[] = [];
      let routeMsg = "";

      if (data.event === "submitted") {
        targetRoles.push(
          "staff_finance",
          "finance_lead",
          "finance-lead",
          "finance_admin",
          "management_finance",
        );
        const amt = amountLabel ? ` Amount: ${amountLabel}.` : "";
        routeMsg = `A new financial requisition has been submitted for your review: ${reference} — "${title}".${amt}`;
      } else if (data.event === "Staff Recommended") {
        targetRoles.push("management_finance", "finance_admin", "finance_lead", "finance-lead");
        routeMsg = `A reviewed financial requisition (${reference} — "${title}") has been recommended by Staff Finance and forwarded to you for a decision.`;
      } else if (data.event === "Admin Recommended" || data.event === "Management Recommended") {
        targetRoles.push("executive_director", "executive_lead");
        routeMsg = `A reviewed financial requisition (${reference} — "${title}") has been forwarded to you for a decision.`;
      } else if (data.event === "ED Approved") {
        targetRoles.push(
          "finance_admin",
          "staff_finance",
          "finance_lead",
          "finance-lead",
          "management_finance",
        );
        routeMsg = `Financial requisition ${reference} ("${title}") has been approved by the Executive Director for payment execution.`;
      } else if (data.event === "Rejected") {
        targetRoles.push(
          "finance_admin",
          "staff_finance",
          "finance_lead",
          "finance-lead",
          "management_finance",
        );
        routeMsg = `Financial requisition ${reference} ("${title}") has been rejected.`;
      } else if (data.event === "Returned") {
        targetRoles.push(
          "finance_admin",
          "staff_finance",
          "finance_lead",
          "finance-lead",
          "management_finance",
        );
        routeMsg = `Financial requisition ${reference} ("${title}") has been returned for correction. Please review the feedback and resubmit it.`;
      }

      if (targetRoles.length > 0) {
        const { getAdminDbClient } = await import("./server-guards");
        const adminDb = await getAdminDbClient();
        const [{ data: staffList }, { data: roleRows }] = await Promise.all([
          adminDb
            .from("emis_staff")
            .select("staff_id, dashboard_key, department_code, status")
            .eq("status", "active"),
          adminDb
            .from("emis_staff_role_assignments")
            .select("staff_id, role_code, is_active")
            .eq("is_active", true),
        ]);

        const staffRolesMap = new Map<string, string[]>();
        for (const r of (roleRows ?? []) as Array<{
          staff_id?: string;
          role_code?: string;
        }>) {
          if (!r.staff_id || !r.role_code) continue;
          const list = staffRolesMap.get(r.staff_id) ?? [];
          list.push(r.role_code.toLowerCase());
          staffRolesMap.set(r.staff_id, list);
        }

        for (const s of (staffList ?? []) as Array<{
          staff_id: string;
          dashboard_key?: string | null;
          department_code?: string | null;
          status?: string | null;
        }>) {
          if (
            !s.staff_id ||
            s.staff_id === actorStaffId ||
            s.staff_id === requestRow.created_by_staff_id
          ) {
            continue;
          }
          const assignedRoles = staffRolesMap.get(s.staff_id) ?? [];
          const matchesRole = assignedRoles.some((rn) => targetRoles.includes(rn));
          if (matchesRole) {
            recipients.set(s.staff_id, routeMsg);
          }
        }
      }

      let notified = 0;
      for (const [staffId, message] of recipients.entries()) {
        const saved = await storeInAppNotification({
          staffId,
          type: "financial_request",
          message,
          recordId: requestRow.id,
          recordType: "finance_requisition",
          actorStaffId,
          adminClient: supabaseAdmin,
        });
        if (saved.success) notified++;
      }
      return { ok: notified > 0, notified };
    } catch (err) {
      console.warn("[notifyFinanceUpdateFn] notification failed:", err);
      return { ok: false };
    }
  });

const workflowNotifySchema = z.object({
  recipients: z.array(z.string().min(1)).max(50).optional(),
  departmentCode: z.string().min(1).max(60).optional(),
  type: z.enum([
    "task_assigned",
    "task_comment",
    "cross_dept_request",
    "cross_dept_update",
    "report_submitted",
    "unified_workflow",
    "meeting_invitation",
  ]),
  message: z.string().min(2).max(500),
  recordId: z.string().max(120).optional(),
  recordType: z.string().max(60).optional(),
});

/**
 * Authenticated workflow notification dispatcher for task assignments, comments,
 * and cross-department coordination where client RLS restricts cross-user inserts.
 */
export const dispatchWorkflowNotificationFn = createServerFn({ method: "POST" })
  .middleware([requireActiveStaffMiddleware])
  .validator((data) => workflowNotifySchema.parse(data))
  .handler(async ({ data, context }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { storeInAppNotification } = await import("./notifications.server");
      const { getAdminDbClient } = await import("./server-guards");

      const targetIds = new Set<string>();
      let validatedRecordType = data.recordType;
      if (data.type === "meeting_invitation") {
        if (!data.recordId || !data.recipients?.length) return { ok: false, notified: 0 };
        const allowedOpsRoles = new Set([
          "coo",
          "lead_admin",
          "operations_lead",
          "operations_manager",
          "procurement_officer",
        ]);
        if (!context.staff.roles.some((role) => allowedOpsRoles.has(role))) {
          return { ok: false, notified: 0 };
        }
        const { data: meeting, error: meetingError } = await supabaseAdmin
          .from("ops_meetings")
          .select("participants")
          .eq("id", data.recordId)
          .maybeSingle();
        if (meetingError || !meeting) return { ok: false, notified: 0 };
        const allowed = new Set(
          (
            (Array.isArray(meeting.participants) ? meeting.participants : []) as Array<{
              staff_id?: string | null;
            }>
          )
            .map((p) => p.staff_id)
            .filter(Boolean),
        );
        if (!data.recipients.every((id) => allowed.has(id))) return { ok: false, notified: 0 };
        for (const id of data.recipients) if (id !== context.staff.staffId) targetIds.add(id);
      } else if (data.type === "cross_dept_request" || data.type === "cross_dept_update") {
        if (!data.recordId) return { ok: false, notified: 0 };
        const { data: request, error: requestError } = await supabaseAdmin
          .from("emis_cross_dept_requests")
          .select(
            "id,created_by_staff_id,assigned_reviewer,originating_department_code,receiving_department_code,forwarded_to_ed_at",
          )
          .eq("id", data.recordId)
          .maybeSingle();
        if (requestError || !request) return { ok: false, notified: 0 };
        const financial = ["FD", "FINANCE"].includes(request.receiving_department_code);
        validatedRecordType = financial ? "finance_requisition" : "cross_dept_request";

        const reviewerRoles = new Set([
          "department_lead",
          "team_lead",
          "coo",
          "lead_admin",
          "vlc_lead",
          "hr_lead",
          "hr_admin",
          "meal_lead",
          "finance_lead",
          "finance-lead",
          "finance_admin",
          "management_finance",
          "staff_finance",
          "operations_lead",
          "operations_manager",
          "national_coordinator",
        ]);
        const financeRoles = new Set([
          "finance_lead",
          "finance-lead",
          "finance_admin",
          "management_finance",
          "staff_finance",
        ]);
        const executiveRoles = new Set(["executive_director", "executive_lead"]);
        const actorRoles = context.staff.roles;
        const senderIsCreator = request.created_by_staff_id === context.staff.staffId;
        const senderIsReceivingLead =
          context.staff.departmentCode === request.receiving_department_code &&
          actorRoles.some((role) => (financial ? financeRoles : reviewerRoles).has(role));
        const senderIsExecutive =
          financial &&
          !!request.forwarded_to_ed_at &&
          actorRoles.some((role) => executiveRoles.has(role));
        const senderIsReviewer = request.assigned_reviewer === context.staff.staffId;
        if (!senderIsCreator && !senderIsReceivingLead && !senderIsExecutive && !senderIsReviewer) {
          return { ok: false, notified: 0 };
        }

        const departments = [
          request.originating_department_code,
          request.receiving_department_code,
          ...(financial && request.forwarded_to_ed_at ? ["ED"] : []),
        ];
        if (data.departmentCode && !departments.includes(data.departmentCode))
          return { ok: false, notified: 0 };
        const { data: parties, error: partyError } = await supabaseAdmin
          .from("emis_staff")
          .select("staff_id,department_code")
          .eq("status", "active")
          .in("department_code", departments);
        if (partyError) return { ok: false, notified: 0 };
        const { data: assignedRoles, error: rolesError } = await (supabaseAdmin as any)
          .from("emis_staff_role_assignments")
          .select("staff_id,role_code")
          .eq("is_active", true);
        if (rolesError) return { ok: false, notified: 0 };
        const roles = new Map<string, Set<string>>();
        for (const row of assignedRoles ?? []) {
          const items = roles.get(row.staff_id) ?? new Set<string>();
          items.add(String(row.role_code).toLowerCase());
          roles.set(row.staff_id, items);
        }
        const eligible = new Set<string>();
        if (request.created_by_staff_id) eligible.add(request.created_by_staff_id);
        if (request.assigned_reviewer) eligible.add(request.assigned_reviewer);
        for (const party of parties ?? []) {
          const assigned = roles.get(party.staff_id) ?? new Set<string>();
          if (
            party.department_code === request.receiving_department_code &&
            [...assigned].some((role) => (financial ? financeRoles : reviewerRoles).has(role))
          ) {
            eligible.add(party.staff_id);
          }
          if (
            financial &&
            request.forwarded_to_ed_at &&
            party.department_code === "ED" &&
            [...assigned].some((role) => executiveRoles.has(role))
          ) {
            eligible.add(party.staff_id);
          }
          if (
            !financial &&
            party.department_code === request.originating_department_code &&
            [...assigned].some((role) => reviewerRoles.has(role))
          ) {
            eligible.add(party.staff_id);
          }
        }

        if (data.recipients) {
          if (!data.recipients.every((id) => eligible.has(id))) return { ok: false, notified: 0 };
          for (const id of data.recipients) targetIds.add(id);
        }
        if (data.departmentCode) {
          if (data.departmentCode === request.originating_department_code) {
            if (request.created_by_staff_id) targetIds.add(request.created_by_staff_id);
          } else {
            for (const party of parties ?? []) {
              if (party.department_code === data.departmentCode && eligible.has(party.staff_id))
                targetIds.add(party.staff_id);
            }
          }
        }
      } else if (data.type === "unified_workflow") {
        if (!data.recordId || !data.departmentCode) return { ok: false, notified: 0 };
        const { data: request, error: reqError } = await supabaseAdmin
          .from("emis_cross_dept_requests")
          .select(
            "created_by_staff_id, originating_department_code, receiving_department_code, assigned_reviewer",
          )
          .eq("id", data.recordId)
          .maybeSingle();
        if (reqError || !request) return { ok: false, notified: 0 };
        if (
          ![request.originating_department_code, request.receiving_department_code].includes(
            data.departmentCode,
          )
        )
          return { ok: false, notified: 0 };
        if (
          request.created_by_staff_id !== context.staff.staffId &&
          ![request.originating_department_code, request.receiving_department_code].includes(
            context.staff.departmentCode ?? "",
          )
        )
          return { ok: false, notified: 0 };

        if (data.departmentCode === request.originating_department_code) {
          if (request.created_by_staff_id) targetIds.add(request.created_by_staff_id);
        } else {
          const { data: activeStaff, error: staffError } = await supabaseAdmin
            .from("emis_staff")
            .select("staff_id")
            .eq("department_code", request.receiving_department_code)
            .eq("status", "active");
          if (staffError) return { ok: false, notified: 0 };
          const activeIds = new Set((activeStaff ?? []).map((r) => r.staff_id));
          if (request.assigned_reviewer && activeIds.has(request.assigned_reviewer)) {
            targetIds.add(request.assigned_reviewer);
          } else {
            const { data: leads, error: leadError } = await (supabaseAdmin as any)
              .from("emis_staff_role_assignments")
              .select("staff_id, role_code")
              .eq("is_active", true);
            if (leadError) return { ok: false, notified: 0 };
            const reviewerRoles = new Set([
              "team_lead",
              "department_lead",
              "coo",
              "lead_admin",
              "hr_lead",
              "hr_admin",
              "finance_lead",
              "finance_admin",
              "management_finance",
              "vlc_lead",
              "meal_lead",
              "executive_director",
              "executive_lead",
              "operations_lead",
              "operations_manager",
              "national_coordinator",
            ]);
            for (const lead of leads ?? []) {
              if (
                activeIds.has(lead.staff_id) &&
                reviewerRoles.has(String(lead.role_code).toLowerCase())
              ) {
                targetIds.add(lead.staff_id);
              }
            }
          }
        }
      } else {
        for (const id of data.recipients ?? []) {
          if (id && id !== context.staff.staffId) targetIds.add(id);
        }
        if (data.departmentCode) {
          const adminDb = await getAdminDbClient();
          const { data: deptStaff, error: deptError } = await adminDb
            .from("emis_staff")
            .select("staff_id")
            .eq("department_code", data.departmentCode)
            .eq("status", "active");
          if (deptError) return { ok: false, notified: 0 };
          for (const row of deptStaff ?? []) {
            const sid = typeof row["staff_id"] === "string" ? row["staff_id"] : null;
            if (sid && sid !== context.staff.staffId) targetIds.add(sid);
          }
        }
      }

      // Authenticated and verified departmental events reach BOTH parties
      // by in-app notification and email, including the initiating staff member.
      const dualChannel = new Set([
        "cross_dept_request",
        "cross_dept_update",
        "unified_workflow",
        "meeting_invitation",
      ]);
      if (dualChannel.has(data.type)) {
        const { notifyStaffMember } = await import("./notifications.server");
        targetIds.add(context.staff.staffId);
        const { data: profiles, error: profileError } = await supabaseAdmin
          .from("emis_staff")
          .select("staff_id, full_name, email")
          .eq("status", "active")
          .in("staff_id", [...targetIds]);
        if (profileError || (profiles ?? []).length !== targetIds.size) {
          return { ok: false, notified: 0, error: "All notification participants must be active." };
        }
        let savedInApp = 0;
        let providerAccepted = 0;
        let auditFailed = 0;
        for (const recipient of profiles ?? []) {
          const isSender = recipient.staff_id === context.staff.staffId;
          const content = isSender
            ? "Your action has been recorded. " + data.message
            : data.message;
          const result = await notifyStaffMember({
            staffId: recipient.staff_id,
            email: recipient.email,
            name: recipient.full_name ?? recipient.staff_id,
            type: data.type,
            message: content,
            recordId: data.recordId,
            recordType: validatedRecordType,
            actorStaffId: context.staff.staffId,
            adminClient: supabaseAdmin,
          });
          if (result.inApp?.success) savedInApp++;
          if (result.email?.success) providerAccepted++;
          const auditRows = [
            {
              event_type: data.type,
              record_id: data.recordId ?? null,
              actor_staff_id: context.staff.staffId,
              recipient_staff_id: recipient.staff_id,
              channel: "in_app",
              status: result.inApp?.success ? "saved" : "failed",
              failure_reason: result.inApp?.error ?? null,
            },
            {
              event_type: data.type,
              record_id: data.recordId ?? null,
              actor_staff_id: context.staff.staffId,
              recipient_staff_id: recipient.staff_id,
              channel: "email",
              status: result.email
                ? result.email.success
                  ? "accepted"
                  : "failed"
                : "missing_address",
              provider_message_id: result.email?.messageId ?? null,
              failure_reason: result.email?.error ?? null,
            },
          ];
          const { error: auditError } = await (supabaseAdmin as any)
            .from("emis_notification_delivery_attempts")
            .insert(auditRows);
          if (auditError) auditFailed++;
        }
        const expected = targetIds.size;
        return {
          ok: savedInApp === expected && providerAccepted === expected && auditFailed === 0,
          notified: savedInApp,
          emailAccepted: providerAccepted,
          auditFailed,
        };
      }

      let delivered = 0;
      for (const staffId of targetIds) {
        if (staffId === context.staff.staffId) continue;
        const result = await storeInAppNotification({
          staffId,
          type: data.type,
          message: data.message,
          recordId: data.recordId,
          recordType: validatedRecordType,
          actorStaffId: context.staff.staffId,
          adminClient: supabaseAdmin,
        });
        if (result.success) delivered++;
      }
      return { ok: delivered > 0, notified: delivered };
    } catch (err) {
      console.warn("[dispatchWorkflowNotificationFn] failed:", err);
      return { ok: false };
    }
  });
