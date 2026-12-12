import { expect, test } from "bun:test";
import { accountStatus, invitationState } from "../src/lib/staff-account-status.ts";
const invite = {
  activation_status: "pending",
  email: "Test@example.invalid",
  created_at: "2026-12-01",
  expires_at: "2026-12-08",
};
const user = { email: "test@example.invalid", last_sign_in_at: "2026-12-03" };
const now = Date.parse("2026-12-04");
const staff = { authUserId: "qa", isActive: true, invitationStatus: "pending" };
test("Provisioning or confirmation alone cannot mark an invitation active", () => {
  expect(invitationState(invite, { email: user.email }, now)).toBe("pending");
  expect(accountStatus(staff)).toBe("Pending");
  expect(invitationState(invite, { ...user, email: "other@example.invalid" }, now)).toBe("pending");
  expect(invitationState(invite, { ...user, last_sign_in_at: "2026-11-01" }, now)).toBe("pending");
});
test("Existing sign-in resolves stale pending even after link expiry", () => {
  const later = Date.parse("2026-12-10");
  expect(invitationState(invite, null, later)).toBe("expired");
  expect(invitationState({ ...invite, accepted_at: "2026-12-03" }, null, later)).toBe("active");
  const invitationStatus = invitationState(invite, user, later);
  expect(accountStatus({ ...staff, invitationStatus })).toBe("Active");
  expect(accountStatus({ ...staff, invitationStatus: "accepted" })).toBe("Active");
});
test("Disabled staff and revoked invitations retain their restrictions", () => {
  expect(accountStatus({ ...staff, isActive: false })).toBe("Suspended");
  expect(accountStatus({ ...staff, invitationStatus: "active", isActive: false })).toBe(
    "Suspended",
  );
  expect(accountStatus({ ...staff, status: "inactive" })).toBe("Inactive");
  expect(invitationState({ ...invite, activation_status: "revoked" }, user, now)).toBe("revoked");
});
