/**
 * Staff submission notifications: server-verified two-party in-app and email
 * dispatch, with durable delivery-attempt audit. Provider acceptance is not
 * proof of final mailbox delivery.
 */
import { sendMail } from "./mail.server";
import { notificationEmail } from "./mail-templates.server";
import type { SupabaseClient } from "@supabase/supabase-js";

export type StaffSubmissionKind =
  "attendance" | "leave" | "hr_request" | "hr_form" | "operational_report";
export type StaffCategory = "hr" | "operational" | "executive";

type StaffRow = {
  staff_id: string;
  full_name: string | null;
  email: string | null;
  department_name: string | null;
  status?: string | null;
};

export interface StaffNotificationOutcome {
  ok: boolean;
  recipientCount: number;
  inAppSaved: number;
  emailAccepted: number;
  emailFailed: number;
  issues: string[];
}

const CATEGORY_FOR_KIND: Record<StaffSubmissionKind, StaffCategory> = {
  attendance: "hr",
  leave: "hr",
  hr_request: "hr",
  hr_form: "hr",
  operational_report: "operational",
};
const KIND_LABEL: Record<StaffSubmissionKind, string> = {
  attendance: "Attendance Record",
  leave: "Leave Request",
  hr_request: "HR Request",
  hr_form: "HR Form Response",
  operational_report: "Operational Report",
};

export async function notifyStaffSubmission(opts: {
  adminClient: SupabaseClient;
  staffId: string;
  kind: StaffSubmissionKind;
  summary: string;
  category?: StaffCategory;
  recordId?: string;
  recordType?: string;
}): Promise<StaffNotificationOutcome> {
  const outcome: StaffNotificationOutcome = {
    ok: false,
    recipientCount: 0,
    inAppSaved: 0,
    emailAccepted: 0,
    emailFailed: 0,
    issues: [],
  };
  const category = opts.category ?? CATEGORY_FOR_KIND[opts.kind];
  const recordType = opts.recordType ?? opts.kind;
  const label = KIND_LABEL[opts.kind];
  const auditDb = opts.adminClient as any;

  const { data: sender, error: senderError } = await opts.adminClient
    .from("emis_staff")
    .select("staff_id, full_name, email, department_name, status")
    .eq("staff_id", opts.staffId)
    .maybeSingle();
  if (senderError || !sender || sender.status !== "active") {
    throw new Error("Active sender could not be resolved for this notification.");
  }

  const { data: relationships, error: routesError } = await opts.adminClient
    .from("emis_reporting_relationships")
    .select("recipient_staff_id")
    .eq("reporter_staff_id", opts.staffId)
    .eq("category", category)
    .eq("is_active", true);
  if (routesError) throw new Error("Configured reporting relationships could not be loaded.");

  const recipientIds = [
    ...new Set(
      (relationships ?? [])
        .map((r) => r.recipient_staff_id)
        .filter((id) => !!id && id !== opts.staffId),
    ),
  ];
  let recipients: StaffRow[] = [];
  if (recipientIds.length) {
    const { data: resolved, error: recipientError } = await opts.adminClient
      .from("emis_staff")
      .select("staff_id, full_name, email, department_name, status")
      .in("staff_id", recipientIds)
      .eq("status", "active");
    if (recipientError) throw new Error("Report recipients could not be verified.");
    recipients = (resolved ?? []) as StaffRow[];
  }
  outcome.recipientCount = recipients.length;
  if (!recipients.length) outcome.issues.push("No active reporting recipient is configured.");
  if (recipients.length !== recipientIds.length) {
    outcome.issues.push("One or more configured recipients are inactive.");
  }

  const loginUrl = process.env["APP_BASE_URL"] || "https://emis.edunite2serve.org";
  const senderName = sender.full_name || opts.staffId;
  const parties: Array<{ staff: StaffRow; isSender: boolean }> = [
    { staff: sender as StaffRow, isSender: true },
    ...recipients.map((staff) => ({ staff, isSender: false })),
  ];

  const recordAttempt = async (
    staffId: string,
    channel: "email" | "in_app",
    status: "accepted" | "saved" | "failed" | "missing_address",
    error?: string,
    providerMessageId?: string,
  ): Promise<void> => {
    const { error: auditError } = await auditDb.from("emis_notification_delivery_attempts").insert({
      event_type: opts.kind,
      record_id: opts.recordId ?? null,
      actor_staff_id: opts.staffId,
      recipient_staff_id: staffId,
      channel,
      status,
      failure_reason: error?.slice(0, 250) ?? null,
      provider_message_id: providerMessageId ?? null,
    });
    if (auditError) {
      outcome.issues.push("A delivery audit entry could not be persisted.");
      console.error("[EMIS notification audit] unable to record delivery attempt");
    }
  };

  for (const party of parties) {
    const { staff, isSender } = party;
    const message = isSender
      ? "Your " + label.toLowerCase() + " has been submitted successfully. " + opts.summary
      : senderName +
        " has submitted a " +
        label.toLowerCase() +
        " for your review. " +
        opts.summary;

    const notification: Record<string, unknown> = {
      recipient_staff_id: staff.staff_id,
      notification_type: opts.kind + "_" + (isSender ? "confirmation" : "submission"),
      message: message.slice(0, 500),
      record_type: recordType,
      actor_staff_id: opts.staffId,
    };
    if (opts.recordId) notification["record_id"] = opts.recordId;
    const { error: notificationError } = await opts.adminClient
      .from("emis_notifications")
      .insert(notification);
    await recordAttempt(
      staff.staff_id,
      "in_app",
      notificationError ? "failed" : "saved",
      notificationError?.message,
    );
    if (notificationError) {
      outcome.issues.push("A participant's in-app notification could not be stored.");
    } else {
      outcome.inAppSaved++;
    }

    if (!staff.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staff.email)) {
      outcome.emailFailed++;
      outcome.issues.push("A participant does not have a valid email address.");
      await recordAttempt(staff.staff_id, "email", "missing_address", "Missing or invalid address");
      continue;
    }

    const template = notificationEmail({
      name: staff.full_name || staff.staff_id,
      title: isSender ? label + " Submitted" : "New " + label + " from " + senderName,
      message,
      loginUrl,
    });
    try {
      const response = await sendMail({
        to: staff.email,
        subject: template.subject,
        html: template.html,
      });
      if (response.success) {
        outcome.emailAccepted++;
        await recordAttempt(staff.staff_id, "email", "accepted", undefined, response.messageId);
      } else {
        outcome.emailFailed++;
        outcome.issues.push("An email was rejected by the configured provider.");
        await recordAttempt(staff.staff_id, "email", "failed", response.error);
      }
    } catch (error) {
      outcome.emailFailed++;
      outcome.issues.push("An email dispatch attempt failed.");
      await recordAttempt(
        staff.staff_id,
        "email",
        "failed",
        error instanceof Error ? error.message : "Mail transport exception",
      );
    }
  }

  outcome.ok =
    outcome.recipientCount > 0 &&
    outcome.inAppSaved === parties.length &&
    outcome.emailAccepted === parties.length &&
    outcome.issues.length === 0;
  return outcome;
}
