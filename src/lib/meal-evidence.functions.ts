/**
 * Private MEAL evidence access. Reviewers do not need bucket-wide read grants.
 * A short-lived signed URL is issued only after validating the actual field
 * response, its collector, and the stored evidence path.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireActiveStaffMiddleware } from "./server-guards";

const input = z.object({
  responseId: z.string().uuid(),
  questionId: z.string().min(1).max(120),
});

export const getMealEvidenceLinkFn = createServerFn({ method: "POST" })
  .middleware([requireActiveStaffMiddleware])
  .validator((data) => input.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: response, error } = await (supabaseAdmin as any)
      .from("meal_data_responses")
      .select("collector_staff_id,evidence")
      .eq("id", data.responseId)
      .maybeSingle();
    if (error || !response) return { ok: false, error: "Field response was not found." };

    const reviewers = new Set(["meal_lead", "meal_reviewer"]);
    const authorized =
      response.collector_staff_id === context.staff.staffId ||
      context.staff.roles.some((role) => reviewers.has(role));
    if (!authorized) return { ok: false, error: "MEAL evidence access is not authorized." };

    const file = (Array.isArray(response.evidence) ? response.evidence : []).find(
      (item: unknown) =>
        typeof item === "object" &&
        item !== null &&
        "questionId" in item &&
        (item as { questionId?: string }).questionId === data.questionId,
    );
    const path = file && typeof file.storagePath === "string" ? file.storagePath : null;
    if (!path) return { ok: false, error: "No evidence is linked to that question." };

    // Prevent a forged response evidence field from signing an unrelated file.
    const { data: binding, error: bindingError } = await supabaseAdmin
      .from("emis_staff_auth_bindings")
      .select("auth_user_id")
      .eq("staff_id", response.collector_staff_id)
      .maybeSingle();
    if (
      bindingError ||
      !binding?.auth_user_id ||
      !path.startsWith(binding.auth_user_id + "/meal/field-responses/")
    ) {
      return { ok: false, error: "The evidence owner could not be verified." };
    }

    const { data: signed, error: signError } = await supabaseAdmin.storage
      .from("emis-attachments")
      .createSignedUrl(path, 120);
    if (signError || !signed?.signedUrl) {
      return { ok: false, error: "The private evidence file is unavailable." };
    }
    return { ok: true, signedUrl: signed.signedUrl };
  });
