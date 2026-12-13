import React, { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Mail,
  Send,
  RefreshCw,
  XCircle,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  X,
  Loader2,
} from "lucide-react";
import type { SuperAdminInvitationItem, SuperAdminStaffItem } from "@/lib/superadmin.functions";
import { validateStaffForInvitationFn } from "@/lib/superadmin-org.functions";

interface InvitationsTabProps {
  invitations: (SuperAdminInvitationItem & { canManage?: boolean })[];
  staffList?: SuperAdminStaffItem[];
  onRefresh: () => void;
  onRevoke: (invitationId: string) => Promise<any>;
  onResend: (invitationId: string) => Promise<any>;
  onSendInvitation?: (staffId: string, email: string) => Promise<any>;
}

export function InvitationsTab({
  invitations,
  staffList = [],
  onRefresh,
  onRevoke,
  onResend,
  onSendInvitation,
}: InvitationsTabProps) {
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Invitation creation modal state
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [inviteEmailInput, setInviteEmailInput] = useState("");
  const [confirmationSummary, setConfirmationSummary] = useState<{
    staffId: string;
    fullName: string;
    email: string;
    departmentName: string;
    roleName: string;
    dashboardName: string;
  } | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  const validateInvite = useServerFn(validateStaffForInvitationFn);

  // Pre-flight check when selecting staff
  const handleSelectStaff = async (staffId: string) => {
    setSelectedStaffId(staffId);
    if (!staffId) {
      setConfirmationSummary(null);
      return;
    }

    const staff = staffList.find((s) => s.staffId === staffId);
    if (staff?.email) {
      setInviteEmailInput(staff.email);
    }

    setIsValidating(true);
    try {
      const res = await validateInvite({ data: { staffId } });
      if (res.ok && res.canInvite && res.summary) {
        setConfirmationSummary({
          staffId: res.summary.staffId,
          fullName: res.summary.fullName,
          email: res.summary.email || staff?.email || inviteEmailInput,
          departmentName: res.summary.departmentName || "Unassigned",
          roleName: res.summary.roleName,
          dashboardName: res.summary.dashboardName || "None",
        });
      } else {
        setConfirmationSummary(null);
        toast.error(res.error || "This staff member is not ready for an invitation.");
      }
    } catch (e: any) {
      toast.error(e.message || "Validation failed.");
    } finally {
      setIsValidating(false);
    }
  };

  const handleConfirmSendInvite = async () => {
    if (!confirmationSummary || !onSendInvitation) return;
    const emailToSend = inviteEmailInput.trim() || confirmationSummary.email;
    if (!emailToSend) {
      toast.error("Please provide a valid email address.");
      return;
    }

    setIsProcessing("creating_invite");
    try {
      const res = await onSendInvitation(confirmationSummary.staffId, emailToSend);
      if (res?.success) {
        setFeedback({
          type: "success",
          text: `Invitation dispatched successfully to ${emailToSend}.`,
        });
        setShowInviteModal(false);
        setSelectedStaffId("");
        setInviteEmailInput("");
        setConfirmationSummary(null);
        onRefresh();
      } else {
        setFeedback({
          type: "error",
          text: res?.error || "Failed to dispatch invitation.",
        });
      }
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "An unexpected error occurred." });
    } finally {
      setIsProcessing(null);
    }
  };

  const handleRevoke = async (id: string) => {
    setIsProcessing(id);
    setFeedback(null);
    try {
      const res = await onRevoke(id);
      if (res?.success) {
        setFeedback({ type: "success", text: "Invitation successfully revoked." });
        onRefresh();
      } else {
        setFeedback({ type: "error", text: res?.error || "Failed to revoke invitation." });
      }
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "An unexpected error occurred." });
    } finally {
      setIsProcessing(null);
    }
  };

  const handleResend = async (id: string) => {
    setIsProcessing(id);
    setFeedback(null);
    try {
      const res = await onResend(id);
      if (res?.success) {
        setFeedback({ type: "success", text: "Invitation email queued for re-dispatch." });
        onRefresh();
      } else {
        setFeedback({ type: "error", text: res?.error || "Failed to resend invitation." });
      }
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "An unexpected error occurred." });
    } finally {
      setIsProcessing(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Information Header */}
      <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground text-lg">
                Staff Invitations &amp; Access
              </h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                Issue and track secure account activation invitations for enrolled staff members.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedStaffId("");
                setInviteEmailInput("");
                setConfirmationSummary(null);
                setShowInviteModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 shadow transition-colors"
            >
              <Plus className="w-4 h-4" />
              Invite Staff
            </button>
            <button
              onClick={onRefresh}
              title="Reload invitations"
              className="p-2 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sender details note per prompt */}
        <div className="p-3 rounded-lg bg-muted/40 border border-border/60 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <AlertCircle className="w-3.5 h-3.5 text-primary" />
            <span>Configured Invitation Sender:</span>
          </div>
          <p className="text-muted-foreground">
            Invitations are dispatched from <code>invitations@notify.edunite2serve.org</code> via
            verified domain delivery when Resend is configured, or via primary Hostinger SMTP
            fallback. Passwords are never sent over email.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg text-sm border flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200"
              : "bg-destructive/10 text-destructive border-destructive/20"
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-xs underline font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Invitations Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="py-3 px-4">Recipient Email</th>
                <th className="py-3 px-4">Staff ID</th>
                <th className="py-3 px-4">Role Assigned</th>
                <th className="py-3 px-4">Delivery Status</th>
                <th className="py-3 px-4">Activation Status</th>
                <th className="py-3 px-4">Expires At</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {invitations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground text-sm">
                    <Mail className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                    <p className="font-semibold text-foreground">No invitations dispatched yet</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Click &quot;Invite Staff&quot; above to issue an account setup invitation to
                      an enrolled staff member.
                    </p>
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-foreground">{inv.email}</td>
                    <td className="py-3 px-4 font-mono font-bold text-primary">
                      {inv.staffId || "Unlinked"}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">{inv.role}</td>
                    <td className="py-3 px-4">
                      {inv.deliveryStatus === "delivered" && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
                        </span>
                      )}
                      {inv.deliveryStatus === "pending" && (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                          title="The mail service accepted this invitation email. Delivery confirmation is pending."
                        >
                          <Clock className="w-3.5 h-3.5" /> Accepted
                        </span>
                      )}
                      {inv.deliveryStatus === "failed" && (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400"
                          title={inv.deliveryError || undefined}
                        >
                          <XCircle className="w-3.5 h-3.5" /> Failed
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {inv.activationStatus === "active" && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
                        </span>
                      )}
                      {inv.activationStatus === "accepted" && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
                        </span>
                      )}
                      {inv.activationStatus === "pending" && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                          Pending
                        </span>
                      )}
                      {inv.activationStatus === "revoked" && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300">
                          Revoked
                        </span>
                      )}
                      {inv.activationStatus === "expired" && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                          Expired
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {inv.activationStatus === "pending" && inv.canManage && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleResend(inv.id)}
                            disabled={isProcessing === inv.id}
                            className="pl-3.5 pr-3 py-1 text-xs rounded border border-border hover:bg-muted text-foreground inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 min-w-[80px]"
                            title="Resend invitation email"
                          >
                            <Send className="w-3 h-3 shrink-0" />{" "}
                            <span className="whitespace-nowrap">Resend</span>
                          </button>
                          <button
                            onClick={() => handleRevoke(inv.id)}
                            disabled={isProcessing === inv.id}
                            className="px-2 py-1 text-xs rounded border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Revoke invitation"
                          >
                            Revoke
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INVITE STAFF MODAL WITH PRE-FLIGHT CHECK */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[4px] flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" />
                <span>Invite Staff Member</span>
              </h3>
              <button
                onClick={() => setShowInviteModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Select Enrolled Staff Member
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => handleSelectStaff(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select staff member…</option>
                  {staffList
                    .filter((s) => !s.authUserId && s.status !== "inactive")
                    .map((s) => (
                      <option key={s.staffId} value={s.staffId}>
                        {s.fullName} ({s.staffId}) - {s.departmentName || "No Dept"}
                      </option>
                    ))}
                </select>
              </div>

              {isValidating && (
                <div className="p-4 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  Verifying staff configuration…
                </div>
              )}

              {/* Confirmation Summary per Step 6 */}
              {confirmationSummary && (
                <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-primary">
                    Pre-Flight Verification Confirmed
                  </div>

                  <div className="text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Staff Name:</span>
                      <span className="font-semibold text-foreground">
                        {confirmationSummary.fullName}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-muted-foreground mb-0.5">
                        Recipient Email Address:
                      </label>
                      <input
                        type="email"
                        required
                        value={inviteEmailInput}
                        onChange={(e) => setInviteEmailInput(e.target.value)}
                        placeholder="staff@edunite2serve.org"
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-border bg-background font-mono"
                      />
                    </div>

                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Department:</span>
                      <span className="font-semibold text-foreground">
                        {confirmationSummary.departmentName}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Staff Role:</span>
                      <span className="font-semibold text-foreground">
                        {confirmationSummary.roleName}
                      </span>
                    </div>

                    <div className="flex justify-between border-t border-border pt-1.5">
                      <span className="text-muted-foreground">Assigned Dashboard:</span>
                      <span className="font-semibold text-primary">
                        {confirmationSummary.dashboardName}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSendInvite}
                  disabled={
                    !confirmationSummary ||
                    !inviteEmailInput.trim() ||
                    isProcessing === "creating_invite"
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isProcessing === "creating_invite" ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Dispatching…
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Confirm &amp; Send Invitation
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
