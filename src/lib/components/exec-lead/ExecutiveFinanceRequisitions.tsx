import { RequestPreview } from "../finance-lead/RequisitionReader";
/**
 * ExecutiveFinanceRequisitions — the Executive Director's authorized financial
 * requisition review surface.
 *
 * This is the minimum financial-requisition-specific functionality added to
 * the existing Executive review interface — no launcher tile, no dashboard
 * rebuild. It reuses the same emis_cross_dept_requests record the VLC Lead
 * submitted and the CFO forwarded, so one requisition reference connects
 * every stage.
 *
 * The ED can:
 *   - Open a forwarded requisition and see the original VLC request + CFO review.
 *   - Record an authorized decision: Approve / Reject / Return for Clarification.
 *   - Request an invoice from the CFO once a requisition is approved.
 *   - Open a submitted invoice, download it, acknowledge receipt, or send
 *     clarification/correction feedback to the CFO.
 *
 * Marking an ordinary departmental report "Reviewed" elsewhere does NOT
 * constitute financial approval — only the explicit decision recorded here
 * updates ed_decision / ed_decision_at on the requisition.
 *
 * RLS: the ED-department SELECT/UPDATE policies on emis_cross_dept_requests
 * (added in 20261207094243) scope access to rows where forwarded_to_ed_at IS
 * NOT NULL. The ED never clears forwarded_to_ed_at (the UPDATE WITH CHECK
 * forbids it), so every ED update keeps the row visible to the ED as history.
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SectionCard, SecondaryButton, EmptyState } from "../ui-primitives";
import { RefreshCw, Wallet } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { dispatchWorkflowNotificationFn } from "@/lib/staff-submission-notifications.functions";
import {
  FINANCE_DEPT,
  type FinanceRequisition,
  mapRequisitionRow,
  resolveStaffId,
} from "../finance-lead/FinanceShared";
import { ExecutiveRequest } from "./ExecutiveRequest";
import { documentFingerprint, signDocument } from "../signatures/DocumentSignature";

export function ExecutiveFinanceRequisitions() {
  const dispatch = useServerFn(dispatchWorkflowNotificationFn);
  const [edStaffId, setEdStaffId] = useState<string | null>(null);
  const [reqs, setReqs] = useState<FinanceRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openReq, setOpenReq] = useState<FinanceRequisition | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const id = await resolveStaffId();
      if (active) setEdStaffId(id);
    })();
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [deptRes, staffRes, reqRes] = await Promise.all([
        supabase.from("emis_departments").select("code, name").order("name"),
        supabase
          .from("emis_staff")
          .select("staff_id, full_name, position, department_name, department_code, status")
          .order("full_name"),
        (supabase as any)
          .from("emis_cross_dept_requests")
          .select("*")
          .not("forwarded_to_ed_at", "is", null)
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
      if (deptRes.error) throw deptRes.error;
      if (staffRes.error) throw staffRes.error;
      if (reqRes.error) throw reqRes.error;

      const deptNames = new Map(
        ((deptRes.data ?? []) as { code: string; name: string }[]).map((d) => [d.code, d.name]),
      );
      const staffRows = (staffRes.data ?? []) as {
        staff_id: string;
        full_name: string;
        position: string;
        department_name: string | null;
        department_code: string | null;
        status: string;
      }[];
      const staffById = new Map(staffRows.map((s) => [s.staff_id, s]));

      const mapped = ((reqRes.data ?? []) as any[]).map((r) =>
        mapRequisitionRow(r, deptNames, staffById),
      );
      setReqs(mapped);
    } catch (e: any) {
      setError(e?.message ?? "Could not load financial requisitions.");
      setReqs([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  const awaitingDecision = useMemo(
    () => reqs.filter((r) => r.status === "Forwarded to Executive Director"),
    [reqs],
  );
  const decided = useMemo(() => reqs.filter((r) => r.ed_decision), [reqs]);
  const invoiceStage = useMemo(
    () =>
      reqs.filter(
        (r) =>
          r.status === "Invoice Requested" ||
          r.status === "Invoice Submitted" ||
          r.status === "Invoice Received",
      ),
    [reqs],
  );

  const appendComment = (req: FinanceRequisition, comment: Record<string, unknown>) => {
    const existing = Array.isArray(req.comments) ? req.comments : [];
    return [...existing, comment];
  };

  const notifyCfoAndVlc = (req: FinanceRequisition, message: string) => {
    void dispatch({
      data: {
        departmentCode: FINANCE_DEPT,
        type: "cross_dept_update",
        recordId: req.id,
        recordType: "finance_requisition",
        message,
      },
    }).catch(() => {});
    if (req.created_by_staff_id) {
      void dispatch({
        data: {
          recipients: [req.created_by_staff_id],
          type: "cross_dept_update",
          recordId: req.id,
          recordType: "finance_requisition",
          message,
        },
      }).catch(() => {});
    }
  };

  const decide = async (
    req: FinanceRequisition,
    mode: "approve" | "reject" | "return",
    comment: string,
    signature?: { image: string; name: string; title: string },
  ): Promise<boolean> => {
    setErr(null);
    setMsg(null);
    if (mode !== "approve" && !comment.trim()) {
      setErr("Provide decision comments for a rejection or return.");
      return false;
    }
    if (mode === "approve" && !signature?.image) {
      setErr("Sign the document before approving it.");
      return false;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const decision =
        mode === "approve" ? "Approved" : mode === "reject" ? "Rejected" : "Returned";
      const status =
        mode === "approve"
          ? "Approved by Executive Director"
          : mode === "reject"
            ? "Rejected by Executive Director"
            : "Returned by Executive Director";
      // An approval is signed on the document itself. The signature is written
      // to the requisition and to the signature audit trail before the decision
      // is saved, so it stays attached as the document moves to Finance and the
      // requesting Lead. A rejection or return is never signed.
      if (mode === "approve" && signature?.image && !req.signed_at) {
        const hash = await documentFingerprint([
          req.reference,
          req.title,
          req.amount != null ? String(req.amount) : null,
          req.currency ?? null,
        ]);
        const signed = await signDocument({
          type: "finance_requisition",
          id: req.id,
          image: signature.image,
          name: signature.name,
          title: signature.title,
          hash,
          decision: "approved",
        });
        if (!signed.ok) {
          setErr(signed.error);
          return false;
        }
      }
      const patch: Record<string, unknown> = {
        status,
        ed_decision: decision,
        ed_decision_at: nowIso,
        ed_decided_by_staff_id: edStaffId,
        ed_feedback: comment.trim() || null,
        updated_at: nowIso,
        comments: appendComment(req, {
          author: "Executive Director",
          at: nowIso,
          action: `ed_${mode}`,
          message:
            comment.trim() || `Requisition ${decision.toLowerCase()} by the Executive Director.`,
        }),
      };
      const { error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .update(patch)
        .eq("id", req.id)
        .eq("status", req.status)
        .select("id")
        .single();
      if (error?.code === "PGRST116")
        throw new Error(
          "This request changed or is no longer available. Refresh the list and try again.",
        );
      if (error) throw error;

      notifyCfoAndVlc(
        req,
        `Executive Director ${decision.toLowerCase()} requisition ${req.reference}${
          comment.trim() ? ` — ${comment.trim().slice(0, 160)}` : ""
        }.`,
      );

      setMsg(
        mode === "approve"
          ? `Requisition ${req.reference} approved and signed.`
          : `Requisition ${req.reference} ${decision.toLowerCase()}.`,
      );
      setOpenReq(null);
      await load();
      return true;
    } catch (e: any) {
      setErr(e?.message ?? "Could not record the decision.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const requestInvoice = async (req: FinanceRequisition, instructions: string) => {
    setErr(null);
    setMsg(null);
    if (req.ed_decision !== "Approved") {
      setErr("An invoice can only be requested for an approved requisition.");
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = {
        status: "Invoice Requested",
        invoice_requested_at: nowIso,
        invoice_requested_by_staff_id: edStaffId,
        invoice_request_instructions: instructions.trim() || null,
        updated_at: nowIso,
        comments: appendComment(req, {
          author: "Executive Director",
          at: nowIso,
          action: "invoice_requested",
          message: `Invoice requested from the Finance Lead (CFO).${
            instructions.trim() ? ` ${instructions.trim().slice(0, 160)}` : ""
          }`,
        }),
      };
      const { error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .update(patch)
        .eq("id", req.id)
        .eq("status", req.status)
        .select("id")
        .single();
      if (error?.code === "PGRST116")
        throw new Error(
          "This request changed or is no longer available. Refresh the list and try again.",
        );
      if (error) throw error;

      void dispatch({
        data: {
          departmentCode: FINANCE_DEPT,
          type: "cross_dept_request",
          recordId: req.id,
          recordType: "finance_requisition",
          message: `Executive Director requested an invoice for approved requisition ${req.reference} ("${req.title.slice(0, 100)}").`,
        },
      }).catch(() => {});

      setMsg(`Invoice requested from the Finance Lead (CFO) for ${req.reference}.`);
      setOpenReq(null);
      await load();
    } catch (e: any) {
      setErr(e?.message ?? "Could not request the invoice.");
    } finally {
      setBusy(false);
    }
  };

  const sendMessageToCfo = async (req: FinanceRequisition, message: string) => {
    setErr(null);
    setMsg(null);
    if (!message.trim()) {
      setErr("Type a message to send to the Finance Lead (CFO).");
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = {
        updated_at: nowIso,
        comments: appendComment(req, {
          author: "Executive Director",
          at: nowIso,
          action: "ed_message_cfo",
          message: message.trim().slice(0, 1000),
        }),
      };
      const { error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .update(patch)
        .eq("id", req.id)
        .eq("status", req.status)
        .select("id")
        .single();
      if (error?.code === "PGRST116")
        throw new Error(
          "This request changed or is no longer available. Refresh the list and try again.",
        );
      if (error) throw error;

      // Notify the Finance Lead (CFO) department of the ED's message.
      void dispatch({
        data: {
          departmentCode: FINANCE_DEPT,
          type: "cross_dept_update",
          recordId: req.id,
          recordType: "finance_requisition",
          message: `Message from the Executive Director on requisition ${req.reference} ("${req.title.slice(0, 100)}"): ${message.trim().slice(0, 200)}`,
        },
      }).catch(() => {});

      setMsg(`Message sent to the Finance Lead (CFO) for ${req.reference}.`);
      await load();
      return true;
    } catch (e: any) {
      setErr(e?.message ?? "Could not send the message to the CFO.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendInvoiceFeedback = async (
    req: FinanceRequisition,
    feedback: string,
    acknowledge: boolean,
  ) => {
    setErr(null);
    setMsg(null);
    if (!feedback.trim() && !acknowledge) {
      setErr("Provide feedback or acknowledge receipt.");
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = {
        invoice_feedback: feedback.trim() || null,
        invoice_feedback_at: nowIso,
        updated_at: nowIso,
        comments: appendComment(req, {
          author: "Executive Director",
          at: nowIso,
          action: acknowledge ? "invoice_acknowledged" : "invoice_feedback",
          message: acknowledge
            ? `Invoice acknowledged by the Executive Director.${feedback.trim() ? ` ${feedback.trim().slice(0, 160)}` : ""}`
            : `Invoice feedback sent to the Finance Lead (CFO): ${feedback.trim().slice(0, 160)}`,
        }),
      };
      if (acknowledge) patch["status"] = "Invoice Received";
      const { error } = await (supabase as any)
        .from("emis_cross_dept_requests")
        .update(patch)
        .eq("id", req.id)
        .eq("status", req.status)
        .select("id")
        .single();
      if (error?.code === "PGRST116")
        throw new Error(
          "This request changed or is no longer available. Refresh the list and try again.",
        );
      if (error) throw error;

      void dispatch({
        data: {
          departmentCode: FINANCE_DEPT,
          type: "cross_dept_update",
          recordId: req.id,
          recordType: "finance_requisition",
          message: `Executive Director ${acknowledge ? "acknowledged" : "sent feedback on"} the invoice for requisition ${req.reference}${
            feedback.trim() ? ` — ${feedback.trim().slice(0, 160)}` : ""
          }.`,
        },
      }).catch(() => {});

      setMsg(
        acknowledge
          ? `Invoice for ${req.reference} acknowledged.`
          : `Feedback sent to the Finance Lead (CFO) for ${req.reference}.`,
      );
      setOpenReq(null);
      await load();
    } catch (e: any) {
      setErr(e?.message ?? "Could not send invoice feedback.");
    } finally {
      setBusy(false);
    }
  };

  if (openReq)
    return (
      <ExecutiveRequest
        req={reqs.find((r) => r.id === openReq.id) ?? openReq}
        onClose={() => setOpenReq(null)}
        actions={{
          onDecide: decide,
          onRequestInvoice: requestInvoice,
          onInvoiceFeedback: sendInvoiceFeedback,
          onMessageCfo: sendMessageToCfo,
        }}
        busy={busy}
        err={err}
        msg={msg}
      />
    );
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <RefreshCw className="w-5 h-5 text-muted-foreground animate-spin mx-auto" />
        <span className="ml-3 text-sm text-muted-foreground">Loading financial requisitions…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Financial Requisitions
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Requisitions forwarded by the Finance Lead (CFO) for your authorized decision, invoice
            requests, and submitted invoices
          </p>
        </div>
        <SecondaryButton onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </SecondaryButton>
      </div>

      {msg && (
        <p role="status" className="text-sm text-primary">
          {msg}
        </p>
      )}
      {error && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            Awaiting Your Decision
          </p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{awaitingDecision.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">
            Decisions Recorded
          </p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{decided.length}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-[13px] font-medium text-muted-foreground uppercase">Invoice Stage</p>
          <p className="text-2xl font-bold text-primary mt-1">{invoiceStage.length}</p>
        </div>
      </div>

      {reqs.length === 0 ? (
        <SectionCard title="Forwarded Financial Requisitions" icon={Wallet}>
          <EmptyState
            message="No financial requisitions forwarded yet"
            hint="When the Finance Lead (CFO) forwards a reviewed requisition, it appears here for your authorized decision."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="Forwarded Financial Requisitions"
          icon={Wallet}
          description={`${reqs.length} requisition(s)`}
        >
          <div className="grid gap-3 md:grid-cols-2">
            {reqs.map((r) => (
              <RequestPreview
                key={r.id}
                req={r}
                onOpen={() => {
                  setOpenReq(r);
                  setErr(null);
                  setMsg(null);
                }}
              />
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
