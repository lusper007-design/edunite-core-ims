import { HistoryView } from "@/lib/components/HistoryView";
/**
 * ExecutiveApprovalInbox — Executive approval inbox for HR-routed leave
 * requests (spec section 10A, deliverable D07).
 *
 * Workflow: Employee Submits Leave → HR Reviews → Authorized Executive
 * Approver Receives → Decision Recorded → Employee Notified.
 *
 * This component reuses the shared EMIS HR infrastructure (`emis_hr_workspace`
 * to load routed requests, `emis_hr_save` to record decisions). It only
 * displays requests formally routed for the Executive's decision
 * (`canDecide === true`) — it never grants the Executive blanket HR approval
 * authority, never allows self-approval (enforced server-side), and never
 * exposes confidential HR documents beyond the leave request itself.
 */
import { useState, useEffect, useCallback } from "react";
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  RefreshCw,
  CalendarClock,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PrimaryButton, SecondaryButton } from "../ui-primitives";
import { Badge, EmptyCard, errorMsg } from "./execHelpers";

interface RoutedLeave {
  leave_id: string;
  staff_id: string;
  name: string;
  department: string;
  category: string;
  start_date: string;
  end_date: string;
  status: string;
  employee_note: string;
  feedback: string;
  approver: string | null;
  canDecide: boolean | null;
  history: {
    event_id: number;
    actor: string;
    action: string;
    created_at: string;
    feedback: string;
  }[];
}

interface WorkspacePayload {
  actor: string;
  leaves: RoutedLeave[];
}

export function ExecutiveApprovalInbox() {
  const [leaves, setLeaves] = useState<RoutedLeave[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<{
    leaveId: string;
    mode: "approve" | "decline" | "return";
  } | null>(null);
  const [feedback, setFeedback] = useState("");

  const load = useCallback(async () => {
    try {
      setError(null);
      const { data, error: rpcError } = (await (supabase.rpc as any)("emis_hr_workspace")) as {
        data: WorkspacePayload | null;
        error: any;
      };
      if (rpcError) throw rpcError;
      // Only requests formally routed to this Executive for a decision.
      const routed = (data?.leaves ?? []).filter(
        (l) => l.canDecide === true && l.status === "submitted",
      );
      setLeaves(routed);
    } catch (err) {
      setError(errorMsg(err));
      setLeaves([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitDecision = async () => {
    if (!decision) return;
    if (decision.mode !== "approve" && !feedback.trim()) {
      alert("Please provide feedback to the employee before returning or declining.");
      return;
    }
    setBusy(true);
    try {
      const { error: err } = (await (supabase.rpc as any)("emis_hr_save", {
        p_action: decision.mode,
        p_data: { id: decision.leaveId, feedback: feedback.trim() },
      })) as { error: any };
      if (err) throw err;
      setDecision(null);
      setFeedback("");
      await load();
    } catch (e) {
      alert(errorMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center space-y-3">
          <RefreshCw className="w-5 h-5 text-muted-foreground animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Loading approval inbox…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-primary" />
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Executive Approval Inbox ({leaves.length})
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Leave requests formally routed by HR for your authorized decision. Self-approval is
              rejected; only requests assigned to you appear.
            </p>
          </div>
        </div>
        <SecondaryButton
          onClick={() => {
            setRefreshing(true);
            void load();
          }}
          disabled={refreshing}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </SecondaryButton>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!error && leaves.length === 0 && (
        <EmptyCard text="No leave requests are awaiting your executive decision. When HR routes a request to you as the authorized approver, it will appear here." />
      )}

      {leaves.length > 0 && (
        <div className="space-y-4">
          {leaves.map((l) => (
            <div
              key={l.leave_id}
              className="p-5 rounded-2xl border border-border bg-card shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CalendarClock className="w-4 h-4 text-primary" />
                    <h4 className="font-bold text-base text-foreground">
                      {l.category} Leave — {l.name}
                    </h4>
                    <Badge status={l.status} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {l.start_date} → {l.end_date} · Department: {l.department || "—"}
                  </p>
                </div>
              </div>

              {l.employee_note && (
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Employee Note
                  </p>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{l.employee_note}</p>
                </div>
              )}

              {l.history.length > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer font-semibold text-muted-foreground">
                    Request history ({l.history.length})
                  </summary>
                  <HistoryView
                    section="executive-leave"
                    rows={l.history}
                    entry={(r) => String(r.event_id)}
                  >
                    {(visible) => (
                      <ol className="space-y-1 p-2 mt-1">
                        {visible.map((h) => (
                          <li key={h.event_id} className="text-muted-foreground">
                            {new Date(h.created_at).toLocaleString()} · {h.action} · {h.actor}
                            {h.feedback && ` — ${h.feedback}`}
                          </li>
                        ))}
                      </ol>
                    )}
                  </HistoryView>
                </details>
              )}

              {decision?.leaveId === l.leave_id ? (
                <div className="border-t pt-3">
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-foreground">
                        {decision.mode === "approve"
                          ? "Approve Leave Request"
                          : decision.mode === "decline"
                            ? "Decline Leave Request"
                            : "Return Leave for Clarification"}
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        {decision.mode === "approve"
                          ? "Record your executive approval. Feedback is optional."
                          : "Provide feedback to the employee and HR. This is required."}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">
                        Decision Notes {decision.mode !== "approve" ? "(Required)" : "(Optional)"}
                      </label>
                      <textarea
                        rows={4}
                        className="w-full border border-input rounded-xl px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                        placeholder={
                          decision.mode === "approve"
                            ? "Optional note for the employee and HR…"
                            : "Explain what needs clarification or why this is declined…"
                        }
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 justify-end pt-2">
                      <SecondaryButton
                        onClick={() => {
                          setDecision(null);
                          setFeedback("");
                        }}
                        disabled={busy}
                      >
                        Cancel
                      </SecondaryButton>
                      <PrimaryButton onClick={submitDecision} disabled={busy}>
                        {decision.mode === "approve" ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            Approve
                          </>
                        ) : decision.mode === "decline" ? (
                          <>
                            <XCircle className="w-4 h-4" />
                            Decline
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-4 h-4" />
                            Send Back
                          </>
                        )}
                      </PrimaryButton>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pt-3 border-t border-border flex flex-wrap gap-2 justify-end">
                  <SecondaryButton
                    onClick={() => {
                      setDecision({ leaveId: l.leave_id, mode: "return" });
                      setFeedback("");
                    }}
                    disabled={busy}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Return for Clarification
                  </SecondaryButton>
                  <SecondaryButton
                    onClick={() => {
                      setDecision({ leaveId: l.leave_id, mode: "decline" });
                      setFeedback("");
                    }}
                    disabled={busy}
                  >
                    <XCircle className="w-4 h-4" />
                    Decline
                  </SecondaryButton>
                  <PrimaryButton
                    onClick={() => {
                      setDecision({ leaveId: l.leave_id, mode: "approve" });
                      setFeedback("");
                    }}
                    disabled={busy}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve
                  </PrimaryButton>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
