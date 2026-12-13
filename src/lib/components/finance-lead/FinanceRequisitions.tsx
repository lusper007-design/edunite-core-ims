import { toast } from "sonner";
import { RequestPreview, RequisitionReader } from "./RequisitionReader";
/**
 * FinanceRequisitions — the CFO Requisition Inbox.
 *
 * Departmental Leads submit financial requisitions as cross-department
 * requests routed to the FINANCE department (emis_cross_dept_requests,
 * receiving_department_code = 'FD'). The CFO receives them here and can:
 *  - Open the complete requisition + supporting attachments
 *  - Add review comments
 *  - Return incomplete requisitions for correction
 *  - Forward reviewed requisitions to the Executive Director
 *
 * Requisitions stay linked to their originating department/lead — no
 * duplicates are created. A failed query shows an error, never a zero.
 */
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SectionCard, PrimaryButton, SecondaryButton, EmptyState, Field } from "../ui-primitives";
import { Inbox, Send, RotateCcw, Search, RefreshCw } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { dispatchWorkflowNotificationFn } from "@/lib/staff-submission-notifications.functions";
import type { FinanceWorkspaceData, FinanceRequisition } from "./FinanceShared";
import type { FinanceViewId } from "../finance-apps";
import { inputCls } from "./FinanceShared";

export function FinanceRequisitions({
  initialRequest,
  onBack,
  data,
  onNavigate,
  onRefresh,
  refreshing,
}: {
  initialRequest?: FinanceRequisition;
  onBack?: () => void;
  data: FinanceWorkspaceData;
  onNavigate: (v: FinanceViewId) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const dispatch = useServerFn(dispatchWorkflowNotificationFn);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [openReq, setOpenReq] = useState<FinanceRequisition | null>(initialRequest ?? null);
  const [reviewComment, setReviewComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const STATUS_FILTERS = [
    "all",
    "Submitted",
    "Resubmitted",
    "Under CFO Review",
    "Returned for Correction",
    "Forwarded to Executive Director",
  ];

  const filtered = useMemo(() => {
    return data.requisitions.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) {
        // group "Under CFO Review" loosely
        if (statusFilter === "Under CFO Review") return false;
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !r.title.toLowerCase().includes(q) &&
          !r.reference.toLowerCase().includes(q) &&
          !(r.description || "").toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [data.requisitions, statusFilter, search]);

  const appendComment = (req: FinanceRequisition, comment: Record<string, unknown>) => {
    const existing = Array.isArray(req.comments) ? req.comments : [];
    return [...existing, comment];
  };

  const actOn = async (
    req: FinanceRequisition,
    action: "review" | "return" | "forward" | "message",
    comment: string,
  ) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = { updated_at: nowIso };
      const newComment = {
        author: "Finance Lead (CFO)",
        at: nowIso,
        action,
        message: comment.trim() || "",
      };

      if (action === "review") {
        patch["status"] = "Under CFO Review";
      } else if (action === "return") {
        if (!comment.trim()) {
          setErr("Provide a comment for the correction request.");
          setBusy(false);
          return;
        }
        patch["status"] = "Returned for Correction";
      } else if (action === "message") {
        if (!comment.trim()) {
          setErr("Type a message to send to the requester.");
          setBusy(false);
          return;
        }
        // Informational update only — the requisition status is unchanged so
        // the workflow stage is not advanced or rolled back.
      } else if (action === "forward") {
        patch["status"] = "Forwarded to Executive Director";
        patch["forwarded_to_ed_at"] = nowIso;
        if (comment.trim()) patch["cfo_comments"] = comment.trim();
      }
      patch["comments"] = appendComment(req, newComment);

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

      // Notify the requesting lead (and ED on forward)
      const recipients: string[] = [];
      if (req.created_by_staff_id) recipients.push(req.created_by_staff_id);
      if (action === "forward") {
        // notify ED via role/department dispatch
        void dispatch({
          data: {
            departmentCode: "ED",
            type: "cross_dept_request",
            recordId: req.id,
            recordType: "finance_requisition",
            message: `Financial requisition ${req.reference} ("${req.title.slice(0, 120)}") forwarded by the CFO for your authorized decision.`,
          },
        }).catch(() => {});
      }
      if (recipients.length > 0) {
        void dispatch({
          data: {
            recipients,
            type: "cross_dept_update",
            recordId: req.id,
            recordType: "finance_requisition",
            message:
              action === "forward"
                ? `Your requisition ${req.reference} was forwarded by the CFO to the Executive Director.`
                : action === "return"
                  ? `Your requisition ${req.reference} was returned for correction by the CFO. ${comment.trim().slice(0, 160)}`
                  : action === "message"
                    ? `Update from the CFO on requisition ${req.reference}: ${comment.trim().slice(0, 200)}`
                    : `Your requisition ${req.reference} is under CFO review.`,
          },
        }).catch(() => {});
      }

      setMsg(
        action === "forward"
          ? `Requisition ${req.reference} forwarded to the Executive Director.`
          : action === "return"
            ? `Requisition ${req.reference} returned for correction.`
            : action === "message"
              ? `Update sent to ${req.created_by_name ?? "the requester"}.`
              : `Requisition ${req.reference} marked under review.`,
      );
      if (onBack) {
        toast.success(
          action === "message"
            ? "Update sent"
            : action === "return"
              ? "Request returned"
              : "Request forwarded",
        );
        onBack();
      }
      setOpenReq(null);
      setReviewComment("");
      setMessage("");
      onRefresh();
    } catch (e: any) {
      setErr(e?.message ?? "Could not update the requisition.");
    } finally {
      setBusy(false);
    }
  };

  if (openReq) {
    const current = data.requisitions.find((r) => r.id === openReq.id) ?? openReq;
    return (
      <RequisitionDetail
        req={current}
        error={err}
        comment={reviewComment}
        setComment={setReviewComment}
        message={message}
        setMessage={setMessage}
        onMessage={() => actOn(current, "message", message)}
        onClose={() => {
          setErr(null);
          onBack?.();
          setOpenReq(null);
          setReviewComment("");
          setMessage("");
        }}
        onAct={(action) => actOn(current, action, reviewComment)}
        busy={busy}
        onNavigate={onNavigate}
      />
    );
  }
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            Requisitions
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Financial requisitions received from Departmental Leads
          </p>
        </div>
        <SecondaryButton onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </SecondaryButton>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {err}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search requisitions…"
            className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="max-w-full min-h-11 px-3 py-2 text-sm rounded-lg border border-input bg-background text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All statuses" : s}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <SectionCard title="CFO Requisition Inbox" icon={Inbox}>
          <EmptyState
            message="No requisitions match your filters"
            hint="Financial requisitions submitted by Departmental Leads to the Finance department appear here."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="CFO Requisition Inbox"
          icon={Inbox}
          description={`${filtered.length} requisition(s)`}
        >
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.map((r) => (
              <RequestPreview
                key={r.id}
                req={r}
                onOpen={() => {
                  setErr(null);
                  setMsg(null);
                  setOpenReq(r);
                }}
              />
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function RequisitionDetail({
  error,
  req,
  comment,
  setComment,
  message,
  setMessage,
  onMessage,
  onClose,
  onAct,
  busy,
  onNavigate,
}: {
  error: string | null;
  req: FinanceRequisition;
  comment: string;
  setComment: (v: string) => void;
  message: string;
  setMessage: (v: string) => void;
  onMessage: () => void;
  onClose: () => void;
  onAct: (action: "review" | "return" | "forward" | "message") => void;
  busy: boolean;
  onNavigate: (v: FinanceViewId) => void;
}) {
  const canForward = ["Submitted", "Resubmitted", "Under CFO Review"].includes(req.status);
  return (
    <RequisitionReader req={req} onClose={onClose}>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {canForward && (
        <section className="space-y-3">
          <Field label="Review notes" hint="Add a reason to return this request.">
            <textarea
              className={inputCls}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Notes for the requester and Executive Director"
            />
          </Field>
          <div className="flex flex-wrap gap-2 [&>button]:flex-auto [&>button]:!px-2 [&>button]:!text-sm [&>button]:whitespace-nowrap">
            <SecondaryButton
              disabled={busy || !comment.trim()}
              onClick={() => onAct("return")}
              icon={<RotateCcw className="size-4" />}
            >
              Return
            </SecondaryButton>
            <PrimaryButton
              disabled={busy}
              onClick={() => onAct("forward")}
              icon={<Send className="size-4" />}
            >
              Forward to ED
            </PrimaryButton>
          </div>
        </section>
      )}
      {req.status === "Forwarded to Executive Director" && (
        <SecondaryButton onClick={() => onNavigate("exec-submissions")}>
          Track decision
        </SecondaryButton>
      )}
      <details open={!canForward}>
        <summary className="cursor-pointer py-3 text-sm font-semibold text-primary">
          Message requester
        </summary>
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Message requester"
            className={inputCls + " min-w-0 flex-1"}
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write an update…"
          />
          <PrimaryButton
            onClick={onMessage}
            disabled={busy || !message.trim()}
            aria-label="Send update"
            title="Send update"
            className="!w-11 !px-0 shrink-0"
          >
            <Send className="size-4" />
          </PrimaryButton>
        </div>
      </details>
    </RequisitionReader>
  );
}
