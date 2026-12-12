import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Record setup for the authenticated account only. Never change access on sign-in.
export const acceptMyInvitationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getSafeAdmin } = await import("@/lib/safe-admin.server");
    const admin = await getSafeAdmin();
    if (!admin) return { ok: false };
    const { data: binding, error } = await admin
      .from("emis_staff_auth_bindings")
      .select("staff_id")
      .eq("auth_user_id", context.userId)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !binding) return { ok: !error };
    const { data: inv, error: readError } = await admin
      .from("emis_invitations")
      .select("id,email,activation_status")
      .eq("staff_id", binding.staff_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (readError || inv?.activation_status !== "pending") return { ok: !readError };
    const [staff, auth] = await Promise.all([
      admin.from("emis_staff").select("status").eq("staff_id", binding.staff_id).single(),
      admin.auth.admin.getUserById(context.userId),
    ]);
    if (staff.error || auth.error) return { ok: false };
    if (
      staff.data?.status !== "active" ||
      auth.data.user.email?.trim().toLowerCase() !== inv.email.trim().toLowerCase()
    )
      return { ok: true };
    const now = new Date().toISOString();
    const { error: updateError } = await admin
      .from("emis_invitations")
      .update({ activation_status: "active", accepted_at: now, updated_at: now })
      .eq("id", inv.id)
      .eq("staff_id", binding.staff_id)
      .eq("email", inv.email)
      .eq("activation_status", "pending")
      .gt("expires_at", now);
    return { ok: !updateError };
  });
