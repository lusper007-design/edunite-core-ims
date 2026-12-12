import type { SuperAdminStaffItem, SuperAdminInvitationItem } from "./superadmin.functions";

type Invitation = {
  email: string;
  activation_status: SuperAdminInvitationItem["activationStatus"];
  accepted_at?: string | null;
  created_at: string;
  expires_at: string;
};

export function invitationState(
  inv?: Invitation,
  user?: { email?: string; last_sign_in_at?: string } | null,
  now = Date.now(),
) {
  if (!inv) return "none";
  if (inv.activation_status !== "pending") return inv.activation_status;
  // Provisioning confirms email and enables the binding before delivery. Neither proves use.
  const signedIn = Date.parse(user?.last_sign_in_at ?? "");
  if (
    inv.accepted_at ||
    (user?.email &&
      user.email.trim().toLowerCase() === inv.email.trim().toLowerCase() &&
      signedIn >= Date.parse(inv.created_at) &&
      signedIn <= now)
  )
    return "active";
  return Date.parse(inv.expires_at) <= now ? "expired" : "pending";
}

export function accountStatus(
  s: Pick<SuperAdminStaffItem, "status" | "authUserId" | "isActive" | "invitationStatus">,
) {
  if (s.status === "inactive") return "Inactive";
  if (s.authUserId && !s.isActive) return "Suspended";
  if (s.invitationStatus === "expired") return "Expired";
  if (s.invitationStatus === "revoked") return "Revoked";
  if (!s.authUserId || !["active", "accepted", "none"].includes(s.invitationStatus))
    return "Pending";
  return "Active";
}
