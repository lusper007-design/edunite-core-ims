import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { GUEST_USER } from "./current-user";
import { supabase } from "@/integrations/supabase/client";
import { listEmisRecords, saveEmisRecord, type EMISRecordType } from "./emis-workflow.functions";
import { IMSState, getInitialState, saveState } from "./ims-store";
import {
  UserAccount,
  UserRole,
  LeaveRequest,
  FinancialRequest,
  ProcurementRequisition,
  GrievanceCase,
  EmployeeDocument,
  Department,
  FileAttachment,
  HRForm,
  HRFormResponse,
  MealPlan,
  MealPlanStatus,
  MealIndicator,
  MealMonitoringRecord,
  MealRecordStatus,
  MealEvaluationRecord,
  MealLearningRecord,
  MealReport,
} from "./ims-types";
import { toast } from "sonner";
import { handleProfileChangeSubmit, createAuditLog } from "./actions/profile-actions";
import { handleLeaveSubmit, handleLeaveReview } from "./actions/leave-actions";
import { buildFinancialSubmission, buildFinancialAdvance } from "./actions/finance-actions";
import { downloadAttachment as downloadAttachmentFile, downloadTextDocument } from "./file-utils";
import { printBrandedDocument } from "./branded-document";
import { useIMSOrgActions, type IMSOrgActions } from "./use-ims-org-actions";
import { useIMSAdminActions, type IMSAdminActions } from "./use-ims-admin-actions";
// re-export the action shapes so the context type surface stays internal to this module
export type { IMSOrgActions, IMSAdminActions };

export const BRAND_LOGO_URL =
  "https://vibe.filesafe.space/1794402760003288526/attachments/a1f900fe-a8bb-42ac-aafa-acc12aeb5213.png";

interface IMSContextType extends IMSOrgActions, IMSAdminActions {
  state: IMSState;
  currentUser: UserAccount;
  setSessionUser: (user: UserAccount | null) => void;
  submitProfileChange: (
    fieldName: string,
    oldValue: string,
    newValue: string,
    reason: string,
  ) => void;
  reviewProfileChange: (requestId: string, status: "Approved" | "Rejected", notes: string) => void;
  acknowledgePolicy: (policyId: string) => void;
  submitLeaveRequest: (
    data: Omit<LeaveRequest, "id" | "reference" | "status" | "approvalFlow" | "createdAt">,
  ) => void;
  reviewLeaveRequest: (
    requestId: string,
    action:
      "Supervisor Approved" | "HR Validated" | "Approved" | "Rejected" | "Returned for Correction",
    comments: string,
  ) => void;
  submitFinancialRequest: (data: {
    formCode: string;
    formName: string;
    amount: number;
    currency: "USD" | "KES" | "EUR" | "GBP" | "MWK";
    payee: string;
    purpose: string;
    budgetLine: string;
    projectOrGrantId?: string;
  }) => void;
  advanceFinancialRequest: (
    requestId: string,
    action:
      | "Staff Recommended"
      | "Admin Recommended"
      | "Management Recommended"
      | "ED Approved"
      | "Rejected"
      | "Returned",
    comments: string,
  ) => void;
  disbursePayment: (
    requestId: string,
    paymentMethod: "Bank Wire / EFT" | "Cheque" | "Mobile Money" | "Petty Cash",
    voucherNo: string,
    evidenceRef: string,
  ) => void;
  recordPaymentOutcome: (
    requestId: string,
    outcome: "confirmed" | "failed" | "investigating",
    confirmationRef?: string,
    notes?: string,
  ) => void;
  submitGrievance: (data: {
    category: GrievanceCase["category"];
    incidentDate: string;
    implicatedPerson?: string;
    summary: string;
    isConflictOfInterest: boolean;
  }) => void;
  submitProcurement: (data: {
    title: string;
    estimatedCost: number;
    currency: string;
    quotationsReceived: number;
    vendorSelected?: string;
  }) => void;
  uploadEmployeeDoc: (doc: Omit<EmployeeDocument, "id" | "uploadDate">) => void;
  markNotificationRead: (id: string) => void;
  addDepartment: (dept: Omit<Department, "id" | "budgetSpent" | "employeeCount">) => void;
  attachFile: (attachment: FileAttachment) => void;
  removeAttachment: (id: string) => void;
  attachmentsForCategory: (category: string) => FileAttachment[];
  downloadAttachment: (id: string) => void;
  downloadPolicy: (reference: string, title: string) => void;
  downloadEmployeeDocument: (doc: EmployeeDocument, employeeId: string) => void;
  createHRForm: (
    data: Omit<
      HRForm,
      "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "updatedAt" | "status"
    >,
  ) => void;
  updateHRForm: (
    formId: string,
    data: Partial<
      Omit<HRForm, "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "status">
    >,
  ) => void;
  publishHRForm: (formId: string) => void;
  closeHRForm: (formId: string) => void;
  deleteHRForm: (formId: string) => void;
  submitHRFormResponse: (formId: string, answers: Record<string, string | string[]>) => void;
  closeHRFormResponse: (responseId: string) => void;
  createMealPlan: (
    data: Omit<
      MealPlan,
      "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "updatedAt" | "status"
    >,
  ) => void;
  updateMealPlan: (
    planId: string,
    data: Partial<
      Omit<MealPlan, "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "status">
    >,
  ) => void;
  submitMealPlan: (planId: string) => void;
  reviewMealPlan: (planId: string, decision: "Approved" | "Returned", comments: string) => void;
  createMealMonitoringRecord: (
    data: Omit<
      MealMonitoringRecord,
      "id" | "reference" | "collectedBy" | "collectedByName" | "collectedAt" | "status"
    >,
  ) => void;
  submitMealMonitoringRecord: (recordId: string) => void;
  reviewMealMonitoringRecord: (
    recordId: string,
    decision: "Approved" | "Returned" | "Rejected",
    comments: string,
  ) => void;
  validateMealMonitoringRecord: (recordId: string) => void;
  createMealEvaluation: (
    data: Omit<
      MealEvaluationRecord,
      "id" | "reference" | "evaluatedBy" | "evaluatedByName" | "evaluatedAt" | "status"
    >,
  ) => void;
  reviewMealEvaluation: (
    evalId: string,
    decision: "Approved" | "Returned" | "Rejected",
    comments: string,
  ) => void;
  createMealLearning: (
    data: Omit<
      MealLearningRecord,
      "id" | "reference" | "recordedBy" | "recordedByName" | "recordedAt" | "status"
    >,
  ) => void;
  reviewMealLearning: (
    learningId: string,
    decision: "Approved" | "Returned",
    comments: string,
  ) => void;
  createMealReport: (
    data: Omit<
      MealReport,
      "id" | "reference" | "generatedBy" | "generatedByName" | "generatedAt" | "status"
    >,
  ) => void;
  submitMealReport: (id: string) => void;
  approveMealReport: (reportId: string) => void;
  publishMealReport: (reportId: string) => void;
}

const IMSContext = createContext<IMSContextType | undefined>(undefined);

export function IMSProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<IMSState>(() => getInitialState());

  useEffect(() => {
    saveState(state);
  }, [state]);

  const [sessionUser, setSessionUser] = useState<UserAccount | null>(null);
  const currentUser = sessionUser ?? GUEST_USER;

  const pendingWrites = useRef(new Map<string, Promise<void>>());
  const hydratedForUserRef = useRef<string | null>(null);
  const dbIdByItemKeyRef = useRef<Map<string, string>>(new Map());
  const lastSyncedJsonRef = useRef<Map<string, string>>(new Map());

  // Hydrate shared financial requests (W05), MEAL records (W06), departments,
  // and staff directory from Postgres once a verified user session is active.
  useEffect(() => {
    const uid = sessionUser?.id;
    if (!uid || uid === GUEST_USER.id || hydratedForUserRef.current === uid) return;
    let active = true;

    (async () => {
      try {
        const [finRows, mealRows, deptRes, staffRes] = await Promise.all([
          listEmisRecords({ data: { recordType: "W05" } }).catch(() => []),
          listEmisRecords({ data: { recordType: "W06" } }).catch(() => []),
          (supabase as any)
            .from("emis_departments")
            .select("code, name, description")
            .order("name"),
          (supabase as any)
            .from("emis_staff")
            .select("staff_id, full_name, position, department_code, email, status")
            .eq("status", "active")
            .order("full_name"),
        ]);
        if (!active) return;

        const hydratedFin: FinancialRequest[] = [];
        for (const r of finRows as any[]) {
          const payload = (r.payload ?? {}) as Record<string, any>;
          const id = String(payload["id"] || r.id);
          const item: FinancialRequest = {
            ...(payload as any),
            id,
            reference: r.reference || payload["reference"],
            status: (r.status || payload["status"]) as FinancialRequest["status"],
          };
          dbIdByItemKeyRef.current.set(`W05:${id}`, r.id);
          lastSyncedJsonRef.current.set(`W05:${id}`, JSON.stringify(item));
          hydratedFin.push(item);
        }

        const plans: MealPlan[] = [];
        const monitoring: MealMonitoringRecord[] = [];
        const evaluations: MealEvaluationRecord[] = [];
        const learnings: MealLearningRecord[] = [];
        const reports: MealReport[] = [];
        const forms: HRForm[] = [];

        for (const r of mealRows as any[]) {
          const payload = (r.payload ?? {}) as Record<string, any>;
          const kind = payload["__mealKind"];
          const id = String(payload["id"] || r.id);
          const cleanPayload = { ...payload };
          delete cleanPayload["__mealKind"];
          const item = {
            ...cleanPayload,
            id,
            reference: r.reference || payload["reference"],
            status: r.status || payload["status"],
          };
          dbIdByItemKeyRef.current.set(`W06:${id}`, r.id);
          lastSyncedJsonRef.current.set(`W06:${id}`, JSON.stringify(item));
          if (kind === "form") forms.push({ ...item, module: "meal" } as HRForm);
          else if (kind === "plan") plans.push(item as MealPlan);
          else if (kind === "monitoring") monitoring.push(item as MealMonitoringRecord);
          else if (kind === "evaluation") evaluations.push(item as MealEvaluationRecord);
          else if (kind === "learning") learnings.push(item as MealLearningRecord);
          else if (kind === "report") reports.push(item as MealReport);
        }

        const dbDepts: Department[] = Array.isArray(deptRes?.data)
          ? deptRes.data.map((d: any) => ({
              id: d.code,
              code: d.code,
              name: d.name,
              description: d.description || "",
              headEmployeeId: "",
              headName: "",
              budgetAllocated: 0,
              currency: "USD",
              active: true,
            }))
          : [];

        const dbUsers: UserAccount[] = Array.isArray(staffRes?.data)
          ? staffRes.data.map((s: any) => ({
              id: s.staff_id,
              employeeId: s.staff_id,
              name: s.full_name,
              email: s.email || "",
              role: "employee" as UserRole,
              departmentId: s.department_code || "",
              jobTitle: s.position || "Staff",
              ...(s.position ? { position: s.position } : {}),
              employmentStatus: "Full-Time Active",
              contractStartDate: "",
              contractEndDate: "",
              leaveBalance: { annual: 0, sick: 0, compassionate: 0, maternityPaternity: 0 },
              acknowledgedPolicyIds: [],
            }))
          : [];

        hydratedForUserRef.current = uid;
        setState((prev) => ({
          ...prev,
          ...(hydratedFin.length > 0 ? { financialRequests: hydratedFin } : {}),
          hrForms: [...prev.hrForms.filter((f) => f.module !== "meal"), ...forms],
          mealPlans: plans,
          mealMonitoringRecords: monitoring,
          ...(evaluations.length > 0 ? { mealEvaluationRecords: evaluations } : {}),
          ...(learnings.length > 0 ? { mealLearningRecords: learnings } : {}),
          mealReports: reports,
          ...(dbDepts.length > 0 ? { departments: dbDepts } : {}),
          ...(dbUsers.length > 0 ? { users: dbUsers } : {}),
        }));
      } catch {
        hydratedForUserRef.current = uid;
      }
    })();

    return () => {
      active = false;
    };
  }, [sessionUser?.id]);

  // Persist changed Financial (W05) & MEAL (W06) workflow items to Postgres
  useEffect(() => {
    const uid = sessionUser?.id;
    if (!uid || uid === GUEST_USER.id || hydratedForUserRef.current !== uid) return;

    const syncBatch = (
      recordType: EMISRecordType,
      items: { id: string; reference: string; status: string }[],
      mealKind?: string,
    ) => {
      for (const item of items) {
        const key = `${recordType}:${item.id}`;
        const serialized = JSON.stringify(item);
        if (lastSyncedJsonRef.current.get(key) === serialized) continue;
        lastSyncedJsonRef.current.set(key, serialized);
        // Serialize successive saves so a quick submit updates the new draft.
        const write = async () => {
          if (hydratedForUserRef.current !== uid) return;
          const existingDbId = dbIdByItemKeyRef.current.get(key);
          const payload = mealKind ? { ...item, __mealKind: mealKind } : { ...item };
          await saveEmisRecord({
            data: {
              ...(existingDbId ? { id: existingDbId } : {}),
              recordType,
              reference: item.reference,
              status: item.status,
              payload: payload as any,
              ...(currentUser.employeeId ? { createdByStaffId: currentUser.employeeId } : {}),
              ...(currentUser.name ? { createdByName: currentUser.name } : {}),
            },
          })
            .then((saved: any) => {
              if (saved?.id) dbIdByItemKeyRef.current.set(key, saved.id);
            })
            .catch(() => {
              // Allow retry on next state update if transient network failure occurs
              if (lastSyncedJsonRef.current.get(key) === serialized) {
                lastSyncedJsonRef.current.delete(key);
                toast.error("Changes could not be saved. Check your connection and try again.");
              }
            });
        };
        const previous = pendingWrites.current.get(key);
        const next = previous ? previous.then(write) : write();
        pendingWrites.current.set(key, next);
        void next.finally(() => {
          if (pendingWrites.current.get(key) === next) pendingWrites.current.delete(key);
        });
      }
    };

    syncBatch("W05", state.financialRequests as any[]);
    syncBatch("W06", state.mealPlans as any[], "plan");
    syncBatch("W06", state.mealMonitoringRecords as any[], "monitoring");
    syncBatch("W06", state.mealEvaluationRecords as any[], "evaluation");
    syncBatch("W06", state.mealLearningRecords as any[], "learning");
    syncBatch(
      "W06",
      state.hrForms.filter((f) => f.module === "meal"),
      "form",
    );
    syncBatch("W06", state.mealReports as any[], "report");
  }, [
    sessionUser?.id,
    currentUser.employeeId,
    currentUser.name,
    state.financialRequests,
    state.mealPlans,
    state.mealMonitoringRecords,
    state.mealEvaluationRecords,
    state.mealLearningRecords,
    state.hrForms,
    state.mealReports,
  ]);

  // Governance / service-desk / supplier / milestone / maintenance actions
  const orgActions = useIMSOrgActions(state, currentUser, setState);
  // Superadmin Control Centre actions
  const adminActions = useIMSAdminActions(state, currentUser, setState);

  const submitProfileChange = (
    fieldName: string,
    oldValue: string,
    newValue: string,
    reason: string,
  ) => {
    const patch = handleProfileChangeSubmit(
      state,
      currentUser,
      fieldName,
      oldValue,
      newValue,
      reason,
    );
    setState((prev) => ({ ...prev, ...patch }));
    toast.success("Profile change request submitted to HR for validation.");
  };

  const reviewProfileChange = (
    requestId: string,
    status: "Approved" | "Rejected",
    notes: string,
  ) => {
    const req = state.profileChangeRequests.find((r) => r.id === requestId);
    if (!req) return;

    let updatedUsers = [...state.users];
    if (status === "Approved") {
      updatedUsers = updatedUsers.map((u) => {
        if (u.employeeId === req.employeeId) {
          if (req.fieldName.toLowerCase().includes("phone")) {
            return { ...u, phone: req.newValue };
          }
          if (req.fieldName.toLowerCase().includes("address")) {
            return { ...u, address: req.newValue };
          }
        }
        return u;
      });
    }

    const updatedRequests = state.profileChangeRequests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status,
            reviewedBy: currentUser.name,
            reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
            reviewNotes: notes,
          }
        : r,
    );

    const audit = createAuditLog(
      currentUser,
      `PROFILE_CHANGE_${status.toUpperCase()}`,
      "EMPLOYEE_PROFILE",
      req.employeeId,
      `HR ${status.toLowerCase()} update for ${req.fieldName}: ${notes}`,
    );

    setState((prev) => ({
      ...prev,
      users: updatedUsers,
      profileChangeRequests: updatedRequests,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Profile update request marked as ${status}.`);
  };

  const acknowledgePolicy = (policyId: string) => {
    if (currentUser.acknowledgedPolicyIds.includes(policyId)) return;

    const updatedUser = {
      ...currentUser,
      acknowledgedPolicyIds: [...currentUser.acknowledgedPolicyIds, policyId],
    };

    const audit = createAuditLog(
      currentUser,
      "POLICY_ACKNOWLEDGED",
      "ORGANIZATIONAL_POLICY",
      policyId,
      `Acknowledged receipt and compliance with policy by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === currentUser.id ? updatedUser : u)),
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success("Policy acknowledged and recorded in your employee audit trail.");
  };

  const submitLeaveRequest = (
    data: Omit<LeaveRequest, "id" | "reference" | "status" | "approvalFlow" | "createdAt">,
  ) => {
    const patch = handleLeaveSubmit(state, currentUser, data);
    setState((prev) => ({ ...prev, ...patch }));
    toast.success("Leave request submitted to supervisor.");
  };

  const reviewLeaveRequest = (
    requestId: string,
    action:
      "Supervisor Approved" | "HR Validated" | "Approved" | "Rejected" | "Returned for Correction",
    comments: string,
  ) => {
    const patch = handleLeaveReview(state, currentUser, requestId, action, comments);
    setState((prev) => ({ ...prev, ...patch }));
    toast.success(`Leave request updated: ${action}`);
  };

  const submitFinancialRequest = (data: {
    formCode: string;
    formName: string;
    amount: number;
    currency: "USD" | "KES" | "EUR" | "GBP" | "MWK";
    payee: string;
    purpose: string;
    budgetLine: string;
    projectOrGrantId?: string;
  }) => {
    const result = buildFinancialSubmission(state, currentUser, data);
    if (!result) return;
    setState((prev) => ({ ...prev, ...result.patch }));
    toast.success(`Financial Requisition ${result.ref} routed to Staff Finance.`);
    void import("./staff-submission-notifications.functions")
      .then(({ notifyFinanceUpdateFn }) =>
        notifyFinanceUpdateFn({
          data: {
            event: "submitted",
            reference: result.ref,
            title: data.formName,
            amountLabel: `${data.currency} ${data.amount.toLocaleString()}`,
          },
        }),
      )
      .catch(() => {});
  };

  const advanceFinancialRequest = (
    requestId: string,
    action:
      | "Staff Recommended"
      | "Admin Recommended"
      | "Management Recommended"
      | "ED Approved"
      | "Rejected"
      | "Returned",
    comments: string,
  ) => {
    const req = state.financialRequests.find((f) => f.id === requestId);
    if (!req) return;
    const patch = buildFinancialAdvance(state, currentUser, requestId, action, comments);
    if (!patch) return;
    setState((prev) => ({ ...prev, ...patch }));
    toast.success(`Financial Voucher ${req.reference}: ${action}`);
    void import("./staff-submission-notifications.functions")
      .then(({ notifyFinanceUpdateFn }) =>
        notifyFinanceUpdateFn({
          data: {
            event: action,
            reference: req.reference,
            title: req.formName,
            ...(req.requesterId ? { requesterStaffId: req.requesterId } : {}),
            ...(comments ? { comments } : {}),
          },
        }),
      )
      .catch(() => {});
  };

  const disbursePayment = (
    requestId: string,
    paymentMethod: "Bank Wire / EFT" | "Cheque" | "Mobile Money" | "Petty Cash",
    voucherNo: string,
    evidenceRef: string,
  ) => {
    const req = state.financialRequests.find((f) => f.id === requestId);
    if (!req) return;

    if (req.status !== "Approved by Executive Director") {
      toast.error(
        "Internal Control Error: Disbursement cannot occur before formal Executive Director approval!",
      );
      return;
    }

    // Prevent duplicate payment recording — same reference must not be paid twice
    if (req.paymentDetails) {
      toast.error(
        `Duplicate payment blocked: reference ${req.reference} already has payment recorded (voucher ${req.paymentDetails.voucherNo}, ${req.paymentDetails.processedDate}).`,
      );
      return;
    }

    const paymentDetails = {
      voucherNo,
      paymentMethod,
      processedBy: currentUser.name,
      processedDate: new Date().toISOString().replace("T", " ").substring(0, 16),
      paymentEvidenceRef: evidenceRef,
    };

    const historyEntry = {
      stepName: "Staff Finance Payment Disbursement",
      actorName: currentUser.name,
      role: currentUser.role,
      action: "Payment Disbursed" as const,
      date: new Date().toISOString().replace("T", " ").substring(0, 16),
      comments: `Payment released via ${paymentMethod} under voucher ${voucherNo}. Evidence receipt: ${evidenceRef}`,
    };

    const updated = state.financialRequests.map((f) =>
      f.id === requestId
        ? {
            ...f,
            status: "Paid & Reconciled" as const,
            paymentDetails,
            approvalHistory: [...f.approvalHistory, historyEntry],
          }
        : f,
    );

    const audit = createAuditLog(
      currentUser,
      "PAYMENT_DISBURSED_RECONCILED",
      "FINANCE_DISBURSEMENT",
      req.reference,
      `Disbursed ${req.currency} ${req.amount} via ${paymentMethod}. Voucher: ${voucherNo}, Evidence: ${evidenceRef}`,
    );

    setState((prev) => ({
      ...prev,
      financialRequests: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Payment disbursed and voucher ${voucherNo} reconciled.`);
  };

  const recordPaymentOutcome = (
    requestId: string,
    outcome: "confirmed" | "failed" | "investigating",
    confirmationRef?: string,
    notes?: string,
  ) => {
    const req = state.financialRequests.find((f) => f.id === requestId);
    if (!req) return;

    if (!req.paymentDetails) {
      toast.error(
        "Internal Control Error: No disbursement recorded for this request. Payment must be disbursed before outcome can be confirmed.",
      );
      return;
    }

    // Prevent duplicate payment confirmation
    const alreadyConfirmed = req.status === "Paid & Reconciled" || req.status === "Rejected";
    if (alreadyConfirmed) {
      toast.error(
        `Duplicate payment outcome blocked: reference ${req.reference} already has a recorded payment outcome (${req.status}).`,
      );
      return;
    }

    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    let newStatus: FinancialRequest["status"];
    let historyAction: FinancialRequest["approvalHistory"][number]["action"];
    let historyComment: string;

    if (outcome === "confirmed") {
      newStatus = "Paid & Reconciled";
      historyAction = "Payment Disbursed";
      historyComment = `Payment confirmed via ${req.paymentDetails.paymentMethod}. Confirmation reference: ${confirmationRef ?? "N/A"}. ${notes ?? ""}`;
    } else if (outcome === "failed") {
      newStatus = "Rejected";
      historyAction = "Rejected";
      historyComment = `Payment failed. Confirmation reference: ${confirmationRef ?? "N/A"}. ${notes ?? ""}`;
    } else {
      newStatus = "Returned for Correction";
      historyAction = "Returned";
      historyComment = `Payment under investigation. Confirmation reference: ${confirmationRef ?? "N/A"}. ${notes ?? ""}`;
    }

    const historyEntry = {
      stepName: "Payment Outcome Recorded",
      actorName: currentUser.name,
      role: currentUser.role,
      action: historyAction,
      date: now,
      comments: historyComment,
    };

    const paymentDetails = req.paymentDetails;
    const updated = state.financialRequests.map((f) =>
      f.id === requestId
        ? {
            ...f,
            status: newStatus,
            paymentDetails: {
              ...paymentDetails,
              paymentEvidenceRef: confirmationRef ?? paymentDetails.paymentEvidenceRef,
            },
            approvalHistory: [...f.approvalHistory, historyEntry],
          }
        : f,
    );

    const audit = createAuditLog(
      currentUser,
      `PAYMENT_OUTCOME_${outcome.toUpperCase()}`,
      "FINANCE_DISBURSEMENT",
      req.reference,
      `Payment outcome "${outcome}" recorded by ${currentUser.name} (${currentUser.role}) for reference ${req.reference}. ${notes ?? ""}`,
    );

    setState((prev) => ({
      ...prev,
      financialRequests: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Payment outcome "${outcome}" recorded for reference ${req.reference}.`);
  };

  const submitGrievance = (data: {
    category: GrievanceCase["category"];
    incidentDate: string;
    implicatedPerson?: string;
    summary: string;
    isConflictOfInterest: boolean;
  }) => {
    const ref = `E2S-HR-CONF-2025-${Math.floor(100 + Math.random() * 900)}`;
    const newCase: GrievanceCase = {
      id: `grv-${Date.now()}`,
      reference: ref,
      reportingEmployeeId: currentUser.employeeId,
      reportingEmployeeName: "Confidential Reporter",
      category: data.category,
      incidentDate: data.incidentDate,
      ...(data.implicatedPerson ? { implicatedPerson: data.implicatedPerson } : {}),
      assignedInvestigator: data.isConflictOfInterest ? "Executive Director Oversight" : "HR Lead",
      summary: data.summary,
      evidenceFilesCount: 1,
      status: "Confidential - Logged",
      isConflictOfInterestFlagged: data.isConflictOfInterest,
      alternativeRouteUsed: data.isConflictOfInterest,
      createdAt: new Date().toISOString().replace("T", " ").substring(0, 10),
    };

    const audit = createAuditLog(
      currentUser,
      "CONFIDENTIAL_GRIEVANCE_FILED",
      "HR_CASE_MANAGEMENT",
      ref,
      `Confidential incident registered under category: ${data.category}. Conflict check flag: ${data.isConflictOfInterest}`,
    );

    setState((prev) => ({
      ...prev,
      grievances: [newCase, ...prev.grievances],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Grievance record ${ref} securely created in confidential HR register.`);
  };

  const submitProcurement = (data: {
    title: string;
    estimatedCost: number;
    currency: string;
    quotationsReceived: number;
    vendorSelected?: string;
  }) => {
    const ref = `E2S-PRC-2025-${Math.floor(1000 + Math.random() * 9000)}`;
    const newPrc: ProcurementRequisition = {
      id: `prc-${Date.now()}`,
      reference: ref,
      title: data.title,
      requesterName: currentUser.name,
      department:
        state.departments.find((d) => d.id === currentUser.departmentId)?.name ||
        "General Department",
      estimatedCost: data.estimatedCost,
      currency: data.currency,
      ...(data.vendorSelected ? { vendorSelected: data.vendorSelected } : {}),
      quotationsReceived: data.quotationsReceived,
      status: "Budget Check",
      conflictOfInterestDeclared: true,
      createdAt: new Date().toISOString().replace("T", " ").substring(0, 10),
    };

    const audit = createAuditLog(
      currentUser,
      "PROCUREMENT_REQUISITION_CREATED",
      "PROCUREMENT",
      ref,
      `Requisition for ${data.title} (${data.currency} ${data.estimatedCost}) with ${data.quotationsReceived} quotations.`,
    );

    setState((prev) => ({
      ...prev,
      procurementRequisitions: [newPrc, ...prev.procurementRequisitions],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Procurement Requisition ${ref} created successfully.`);
  };

  const uploadEmployeeDoc = (doc: Omit<EmployeeDocument, "id" | "uploadDate">) => {
    const newDoc: EmployeeDocument = {
      ...doc,
      id: `edoc-${Date.now()}`,
      uploadDate: new Date().toISOString().replace("T", " ").substring(0, 10),
    };

    const audit = createAuditLog(
      currentUser,
      "EMPLOYEE_DOCUMENT_UPLOADED",
      "CONTRACTS_DOCUMENTS",
      doc.employeeId,
      `Uploaded ${doc.category}: ${doc.title} (${doc.version})`,
    );

    setState((prev) => ({
      ...prev,
      employeeDocs: [newDoc, ...prev.employeeDocs],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Document "${doc.title}" recorded for employee ${doc.employeeId}.`);
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const addDepartment = (dept: Omit<Department, "id" | "budgetSpent" | "employeeCount">) => {
    const newDept: Department = {
      ...dept,
      id: `dept-${Date.now()}`,
      budgetSpent: 0,
      employeeCount: 1,
    };

    const audit = createAuditLog(
      currentUser,
      "DEPARTMENT_CREATED",
      "ORGANIZATION_STRUCTURE",
      dept.code,
      `Created department ${dept.name} with head ${dept.headName}`,
    );

    setState((prev) => ({
      ...prev,
      departments: [...prev.departments, newDept],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Department ${dept.name} added to organization.`);
  };

  const attachFile = (attachment: FileAttachment) => {
    const audit = createAuditLog(
      currentUser,
      "FILE_ATTACHED",
      "DOCUMENT_MANAGEMENT",
      attachment.id,
      `Uploaded "${attachment.name}" (${attachment.category}, ${attachment.size} bytes) to secure store.`,
    );
    setState((prev) => ({
      ...prev,
      attachments: [attachment, ...prev.attachments],
      auditLogs: [audit, ...prev.auditLogs],
    }));
  };

  const removeAttachment = (id: string) => {
    const att = state.attachments.find((a) => a.id === id);
    const audit = createAuditLog(
      currentUser,
      "FILE_REMOVED",
      "DOCUMENT_MANAGEMENT",
      id,
      `Removed attachment "${att?.name ?? id}" from working set.`,
    );
    setState((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== id),
      auditLogs: [audit, ...prev.auditLogs],
    }));
  };

  /* ---------------------------------------------------------------- */
  /* HR Form Builder — no-code custom forms                           */
  /* ---------------------------------------------------------------- */

  const createHRForm = (
    data: Omit<
      HRForm,
      "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "updatedAt" | "status"
    >,
  ) => {
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-${data.module === "meal" ? "MEAL" : "HRF"}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newForm: HRForm = {
      ...data,
      id: `hrf-${Date.now()}`,
      reference: ref,
      createdBy: currentUser.employeeId,
      createdByName: currentUser.name,
      createdAt: now,
      updatedAt: now,
      status: "Draft",
    };

    const audit = createAuditLog(
      currentUser,
      "HR_FORM_CREATED",
      "HR_FORMS",
      ref,
      `Created HR form "${newForm.title}" (${ref}) as draft by ${currentUser.name} (${currentUser.role})`,
    );

    setState((prev) => ({
      ...prev,
      hrForms: [newForm, ...prev.hrForms],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`HR form "${newForm.title}" created as draft.`);
  };

  const updateHRForm = (
    formId: string,
    data: Partial<
      Omit<HRForm, "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "status">
    >,
  ) => {
    const form = state.hrForms.find((f) => f.id === formId);
    if (!form) return;

    // Only allow editing draft forms
    if (form.status !== "Draft") {
      toast.error(
        "Cannot edit a published or closed form. Close it first, then recreate if needed.",
      );
      return;
    }

    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: HRForm[] = state.hrForms.map((f) =>
      f.id === formId
        ? {
            ...f,
            ...data,
            updatedAt: now,
          }
        : f,
    );

    const audit = createAuditLog(
      currentUser,
      "HR_FORM_UPDATED",
      "HR_FORMS",
      form.reference,
      `Updated HR form "${form.title}" (${form.reference}) by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      hrForms: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`HR form "${form.title}" updated.`);
  };

  const publishHRForm = (formId: string) => {
    const form = state.hrForms.find((f) => f.id === formId);
    if (!form) return;

    if (form.status !== "Draft") {
      toast.error("Only draft forms can be published.");
      return;
    }

    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: HRForm[] = state.hrForms.map((f) =>
      f.id === formId
        ? { ...f, status: "Published" as const, updatedAt: now, publishedAt: now }
        : f,
    );

    const audit = createAuditLog(
      currentUser,
      "HR_FORM_PUBLISHED",
      "HR_FORMS",
      form.reference,
      `Published HR form "${form.title}" (${form.reference}) by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      hrForms: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`HR form "${form.title}" published.`);
  };

  const closeHRForm = (formId: string) => {
    const form = state.hrForms.find((f) => f.id === formId);
    if (!form) return;

    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: HRForm[] = state.hrForms.map((f) =>
      f.id === formId ? { ...f, status: "Closed" as const, updatedAt: now, closedAt: now } : f,
    );

    const audit = createAuditLog(
      currentUser,
      "HR_FORM_CLOSED",
      "HR_FORMS",
      form.reference,
      `Closed HR form "${form.title}" (${form.reference}) by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      hrForms: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`HR form "${form.title}" closed.`);
  };

  const closeHRFormResponse = (responseId: string) => {
    setState((prev) => ({
      ...prev,
      hrFormResponses: prev.hrFormResponses.map((r) =>
        r.id === responseId ? { ...r, status: "Closed" } : r,
      ),
    }));
  };

  const deleteHRForm = (formId: string) => {
    const form = state.hrForms.find((f) => f.id === formId);
    if (!form) return;

    // Only allow deleting draft forms to preserve submission history
    if (form.status !== "Draft") {
      toast.error("Cannot delete a published or closed form. Close it first.");
      return;
    }

    const updated = state.hrForms.filter((f) => f.id !== formId);

    const audit = createAuditLog(
      currentUser,
      "HR_FORM_DELETED",
      "HR_FORMS",
      form.reference,
      `Deleted draft HR form "${form.title}" (${form.reference}) by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      hrForms: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`HR form "${form.title}" deleted.`);
  };

  const submitHRFormResponse = (formId: string, answers: Record<string, string | string[]>) => {
    const form = state.hrForms.find((f) => f.id === formId);
    if (!form) return;

    if (form.status !== "Published") {
      toast.error("Cannot submit a response to a form that is not published.");
      return;
    }

    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-HRFR-2025-${Math.floor(1000 + Math.random() * 9000)}`;
    const newResponse: HRFormResponse = {
      id: `hrfr-${Date.now()}`,
      formId: form.id,
      formReference: form.reference,
      employeeId: currentUser.employeeId,
      employeeName: currentUser.name,
      submittedAt: now,
      answers,
    };

    const audit = createAuditLog(
      currentUser,
      "HR_FORM_RESPONSE_SUBMITTED",
      "HR_FORMS",
      ref,
      `Submitted response to HR form "${form.title}" (${form.reference}) by ${currentUser.name} (${currentUser.employeeId})`,
    );

    setState((prev) => ({
      ...prev,
      hrFormResponses: [newResponse, ...prev.hrFormResponses],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`Response submitted to "${form.title}".`);
  };

  /* ------------------------------------------------------------------ */
  /* MEAL — Monitoring, Evaluation, Accountability & Learning           */
  /* ------------------------------------------------------------------ */

  const createMealPlan = (
    data: Omit<
      MealPlan,
      "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "updatedAt" | "status"
    >,
  ) => {
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-MEAL-PLAN-${Math.floor(1000 + Math.random() * 9000)}`;
    const newPlan: MealPlan = {
      ...data,
      id: `meal-plan-${Date.now()}`,
      reference: ref,
      createdBy: currentUser.employeeId,
      createdByName: currentUser.name,
      createdAt: now,
      updatedAt: now,
      status: "Draft",
    };

    const audit = createAuditLog(
      currentUser,
      "MEAL_PLAN_CREATED",
      "MEAL_PLANS",
      ref,
      `Created MEAL plan "${newPlan.title}" (${ref}) as draft by ${currentUser.name} (${currentUser.role})`,
    );

    setState((prev) => ({
      ...prev,
      mealPlans: [newPlan, ...prev.mealPlans],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`MEAL plan "${newPlan.title}" created as draft.`);
  };

  const updateMealPlan = (
    planId: string,
    data: Partial<
      Omit<MealPlan, "id" | "reference" | "createdBy" | "createdByName" | "createdAt" | "status">
    >,
  ) => {
    const plan = state.mealPlans.find((p) => p.id === planId);
    if (!plan) return;
    if (plan.status !== "Draft") {
      toast.error("Cannot edit a submitted, approved, or closed plan.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealPlan[] = state.mealPlans.map((p) =>
      p.id === planId ? { ...p, ...data, updatedAt: now } : p,
    );
    const audit = createAuditLog(
      currentUser,
      "MEAL_PLAN_UPDATED",
      "MEAL_PLANS",
      plan.reference,
      `Updated MEAL plan "${plan.title}" (${plan.reference}) by ${currentUser.name}`,
    );
    setState((prev) => ({
      ...prev,
      mealPlans: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL plan "${plan.title}" updated.`);
  };

  const submitMealPlan = (planId: string) => {
    const plan = state.mealPlans.find((p) => p.id === planId);
    if (!plan) return;
    if (plan.status !== "Draft") {
      toast.error("Only draft plans can be submitted.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealPlan[] = state.mealPlans.map((p) =>
      p.id === planId
        ? { ...p, status: "Submitted" as const, updatedAt: now, submittedAt: now }
        : p,
    );
    const audit = createAuditLog(
      currentUser,
      "MEAL_PLAN_SUBMITTED",
      "MEAL_PLANS",
      plan.reference,
      `Submitted MEAL plan "${plan.title}" (${plan.reference}) for review by ${currentUser.name}`,
    );
    setState((prev) => ({
      ...prev,
      mealPlans: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL plan "${plan.title}" submitted for review.`);
  };

  const reviewMealPlan = (planId: string, decision: "Approved" | "Returned", comments: string) => {
    const plan = state.mealPlans.find((p) => p.id === planId);
    if (!plan) return;
    if (plan.status !== "Submitted") {
      toast.error("Only submitted plans can be reviewed.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealPlan[] = state.mealPlans.map((p) =>
      p.id === planId
        ? {
            ...p,
            status: (decision === "Approved" ? "Approved" : "Returned") as MealPlanStatus,
            updatedAt: now,
            reviewedBy: currentUser.employeeId,
            reviewedAt: now,
            reviewComments: comments,
            ...(decision === "Approved"
              ? { approvedBy: currentUser.employeeId, approvedAt: now }
              : {}),
          }
        : p,
    );
    const audit = createAuditLog(
      currentUser,
      `MEAL_PLAN_${decision.toUpperCase()}`,
      "MEAL_PLANS",
      plan.reference,
      `MEAL plan "${plan.title}" (${plan.reference}) ${decision.toLowerCase()} by ${currentUser.name}. ${comments}`,
    );
    setState((prev) => ({
      ...prev,
      mealPlans: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL plan "${plan.title}" ${decision.toLowerCase()}.`);
  };

  const createMealMonitoringRecord = (
    data: Omit<
      MealMonitoringRecord,
      "id" | "reference" | "collectedBy" | "collectedByName" | "collectedAt" | "status"
    >,
  ) => {
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-MEAL-MON-${Math.floor(1000 + Math.random() * 9000)}`;
    const newRecord: MealMonitoringRecord = {
      ...data,
      id: `meal-mon-${Date.now()}`,
      reference: ref,
      collectedBy: currentUser.employeeId,
      collectedByName: currentUser.name,
      collectedAt: now,
      status: "Draft",
    };

    const audit = createAuditLog(
      currentUser,
      "MEAL_MONITORING_RECORD_CREATED",
      "MEAL_MONITORING",
      ref,
      `Created MEAL monitoring record "${newRecord.activityName}" (${ref}) as draft by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      mealMonitoringRecords: [newRecord, ...prev.mealMonitoringRecords],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`MEAL monitoring record "${newRecord.activityName}" created as draft.`);
  };

  const submitMealMonitoringRecord = (recordId: string) => {
    const record = state.mealMonitoringRecords.find((r) => r.id === recordId);
    if (!record) return;
    if (record.status !== "Draft") {
      toast.error("Only draft monitoring records can be submitted.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealMonitoringRecord[] = state.mealMonitoringRecords.map((r) =>
      r.id === recordId ? { ...r, status: "Submitted" as const, submittedAt: now } : r,
    );
    const audit = createAuditLog(
      currentUser,
      "MEAL_MONITORING_RECORD_SUBMITTED",
      "MEAL_MONITORING",
      record.reference,
      `Submitted MEAL monitoring record "${record.activityName}" (${record.reference}) for review by ${currentUser.name}`,
    );
    setState((prev) => ({
      ...prev,
      mealMonitoringRecords: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL monitoring record "${record.activityName}" submitted for review.`);
  };

  const reviewMealMonitoringRecord = (
    recordId: string,
    decision: "Approved" | "Returned" | "Rejected",
    comments: string,
  ) => {
    const record = state.mealMonitoringRecords.find((r) => r.id === recordId);
    if (!record) return;
    if (record.status !== "Submitted") {
      toast.error("Only submitted monitoring records can be reviewed.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealMonitoringRecord[] = state.mealMonitoringRecords.map((r) =>
      r.id === recordId
        ? {
            ...r,
            status: (decision === "Approved"
              ? "Approved"
              : decision === "Returned"
                ? "Returned"
                : "Rejected") as MealRecordStatus,
            reviewedBy: currentUser.employeeId,
            reviewedAt: now,
            reviewDecision: decision,
            reviewComments: comments,
          }
        : r,
    );
    const audit = createAuditLog(
      currentUser,
      `MEAL_MONITORING_REVIEW_${decision.toUpperCase()}`,
      "MEAL_MONITORING",
      record.reference,
      `MEAL monitoring record "${record.activityName}" (${record.reference}) ${decision.toLowerCase()} by ${currentUser.name}. ${comments}`,
    );
    setState((prev) => ({
      ...prev,
      mealMonitoringRecords: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL monitoring record "${record.activityName}" ${decision.toLowerCase()}.`);
  };

  const validateMealMonitoringRecord = (recordId: string) => {
    const record = state.mealMonitoringRecords.find((r) => r.id === recordId);
    if (!record) return;
    if (record.status !== "Approved") {
      toast.error("Only approved monitoring records can be validated.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealMonitoringRecord[] = state.mealMonitoringRecords.map((r) =>
      r.id === recordId
        ? {
            ...r,
            status: "Validated" as const,
            validatedBy: currentUser.employeeId,
            validatedAt: now,
          }
        : r,
    );
    const audit = createAuditLog(
      currentUser,
      "MEAL_MONITORING_RECORD_VALIDATED",
      "MEAL_MONITORING",
      record.reference,
      `MEAL monitoring record "${record.activityName}" (${record.reference}) validated by ${currentUser.name}`,
    );
    setState((prev) => ({
      ...prev,
      mealMonitoringRecords: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL monitoring record "${record.activityName}" validated.`);
  };

  const createMealEvaluation = (
    data: Omit<
      MealEvaluationRecord,
      "id" | "reference" | "evaluatedBy" | "evaluatedByName" | "evaluatedAt" | "status"
    >,
  ) => {
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-MEAL-EVAL-${Math.floor(1000 + Math.random() * 9000)}`;
    const newEval: MealEvaluationRecord = {
      ...data,
      id: `meal-eval-${Date.now()}`,
      reference: ref,
      evaluatedBy: currentUser.employeeId,
      evaluatedByName: currentUser.name,
      evaluatedAt: now,
      status: "Draft",
    };

    const audit = createAuditLog(
      currentUser,
      "MEAL_EVALUATION_CREATED",
      "MEAL_EVALUATION",
      ref,
      `Created MEAL evaluation "${newEval.reference}" (${ref}) as draft by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      mealEvaluationRecords: [newEval, ...prev.mealEvaluationRecords],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`MEAL evaluation "${newEval.reference}" created as draft.`);
  };

  const reviewMealEvaluation = (
    evalId: string,
    decision: "Approved" | "Returned" | "Rejected",
    comments: string,
  ) => {
    const evaluation = state.mealEvaluationRecords.find((e) => e.id === evalId);
    if (!evaluation) return;
    if (evaluation.status !== "Draft" && evaluation.status !== "Submitted") {
      toast.error("Only draft or submitted evaluations can be reviewed.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealEvaluationRecord[] = state.mealEvaluationRecords.map((e) =>
      e.id === evalId
        ? {
            ...e,
            status: (decision === "Approved"
              ? "Approved"
              : decision === "Returned"
                ? "Returned"
                : "Rejected") as MealRecordStatus,
            reviewedBy: currentUser.employeeId,
            reviewedAt: now,
            reviewDecision: decision,
            reviewComments: comments,
          }
        : e,
    );
    const audit = createAuditLog(
      currentUser,
      `MEAL_EVALUATION_${decision.toUpperCase()}`,
      "MEAL_EVALUATION",
      evaluation.reference,
      `MEAL evaluation "${evaluation.reference}" ${decision.toLowerCase()} by ${currentUser.name}. ${comments}`,
    );
    setState((prev) => ({
      ...prev,
      mealEvaluationRecords: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL evaluation "${evaluation.reference}" ${decision.toLowerCase()}.`);
  };

  const createMealLearning = (
    data: Omit<
      MealLearningRecord,
      "id" | "reference" | "recordedBy" | "recordedByName" | "recordedAt" | "status"
    >,
  ) => {
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-MEAL-LEARN-${Math.floor(1000 + Math.random() * 9000)}`;
    const newLearning: MealLearningRecord = {
      ...data,
      id: `meal-learn-${Date.now()}`,
      reference: ref,
      recordedBy: currentUser.employeeId,
      recordedByName: currentUser.name,
      recordedAt: now,
      status: "Draft",
    };

    const audit = createAuditLog(
      currentUser,
      "MEAL_LEARNING_CREATED",
      "MEAL_LEARNING",
      ref,
      `Created MEAL learning record "${newLearning.title}" (${ref}) as draft by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      mealLearningRecords: [newLearning, ...prev.mealLearningRecords],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`MEAL learning record "${newLearning.title}" created as draft.`);
  };

  const reviewMealLearning = (
    learningId: string,
    decision: "Approved" | "Returned",
    comments: string,
  ) => {
    const learning = state.mealLearningRecords.find((l) => l.id === learningId);
    if (!learning) return;
    if (learning.status !== "Draft" && learning.status !== "Submitted") {
      toast.error("Only draft or submitted learning records can be reviewed.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealLearningRecord[] = state.mealLearningRecords.map((l) =>
      l.id === learningId
        ? {
            ...l,
            status: (decision === "Approved"
              ? "Approved"
              : "Returned") as MealLearningRecord["status"],
            reviewedBy: currentUser.employeeId,
            reviewedAt: now,
          }
        : l,
    );
    const audit = createAuditLog(
      currentUser,
      `MEAL_LEARNING_${decision.toUpperCase()}`,
      "MEAL_LEARNING",
      learning.reference,
      `MEAL learning record "${learning.title}" (${learning.reference}) ${decision.toLowerCase()} by ${currentUser.name}. ${comments}`,
    );
    setState((prev) => ({
      ...prev,
      mealLearningRecords: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL learning record "${learning.title}" ${decision.toLowerCase()}.`);
  };

  const createMealReport = (
    data: Omit<
      MealReport,
      "id" | "reference" | "generatedBy" | "generatedByName" | "generatedAt" | "status"
    >,
  ) => {
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const ref = `E2S-MEAL-RPT-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReport: MealReport = {
      ...data,
      id: `meal-rpt-${Date.now()}`,
      reference: ref,
      generatedBy: currentUser.employeeId,
      generatedByName: currentUser.name,
      generatedAt: now,
      status: "Draft",
    };

    const audit = createAuditLog(
      currentUser,
      "MEAL_REPORT_CREATED",
      "MEAL_REPORTS",
      ref,
      `Created MEAL report "${newReport.title}" (${ref}) as draft by ${currentUser.name}`,
    );

    setState((prev) => ({
      ...prev,
      mealReports: [newReport, ...prev.mealReports],
      auditLogs: [audit, ...prev.auditLogs],
    }));

    toast.success(`MEAL report "${newReport.title}" created as draft.`);
  };

  const submitMealReport = (id: string) => {
    const report = state.mealReports.find((r) => r.id === id && r.status === "Draft");
    if (!report) return;
    const audit = createAuditLog(
      currentUser,
      "MEAL_REPORT_SUBMITTED",
      "MEAL_REPORTS",
      report.reference,
      "Submitted " + report.title,
    );
    setState((prev) => ({
      ...prev,
      mealReports: prev.mealReports.map((r) =>
        r.id === id && r.status === "Draft" ? { ...r, status: "Submitted" as const } : r,
      ),
      auditLogs: [audit, ...prev.auditLogs],
    }));
  };
  const approveMealReport = (reportId: string) => {
    const report = state.mealReports.find((r) => r.id === reportId);
    if (!report) return;
    if (report.status !== "Submitted") {
      toast.error("Only submitted reports can be approved.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealReport[] = state.mealReports.map((r) =>
      r.id === reportId
        ? { ...r, status: "Approved" as const, approvedBy: currentUser.employeeId, approvedAt: now }
        : r,
    );
    const audit = createAuditLog(
      currentUser,
      "MEAL_REPORT_APPROVED",
      "MEAL_REPORTS",
      report.reference,
      `MEAL report "${report.title}" (${report.reference}) approved by ${currentUser.name}`,
    );
    setState((prev) => ({
      ...prev,
      mealReports: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL report "${report.title}" approved.`);
  };

  const publishMealReport = (reportId: string) => {
    const report = state.mealReports.find((r) => r.id === reportId);
    if (!report) return;
    if (report.status !== "Approved") {
      toast.error("Only approved reports can be published.");
      return;
    }
    const now = new Date().toISOString().replace("T", " ").substring(0, 16);
    const updated: MealReport[] = state.mealReports.map((r) =>
      r.id === reportId ? { ...r, status: "Published" as const, publishedAt: now } : r,
    );
    const audit = createAuditLog(
      currentUser,
      "MEAL_REPORT_PUBLISHED",
      "MEAL_REPORTS",
      report.reference,
      `MEAL report "${report.title}" (${report.reference}) published by ${currentUser.name}`,
    );
    setState((prev) => ({
      ...prev,
      mealReports: updated,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    toast.success(`MEAL report "${report.title}" published.`);
  };

  const attachmentsForCategory = (category: string) =>
    state.attachments.filter((a) => a.category === category);

  const downloadAttachment = (id: string) => {
    const att = state.attachments.find((a) => a.id === id);
    if (!att) {
      toast.error("Attachment not found in secure store.");
      return;
    }
    const audit = createAuditLog(
      currentUser,
      "FILE_DOWNLOADED",
      "DOCUMENT_MANAGEMENT",
      id,
      `Downloaded "${att.name}" (${att.category}).`,
    );
    setState((prev) => ({ ...prev, auditLogs: [audit, ...prev.auditLogs] }));
    downloadAttachmentFile(att);
    toast.success(`Downloading "${att.name}"…`);
  };

  const downloadPolicy = (reference: string, title: string) => {
    const audit = createAuditLog(
      currentUser,
      "POLICY_DOWNLOADED",
      "POLICIES_LIBRARY",
      reference,
      `Downloaded verified copy of policy "${title}".`,
    );
    setState((prev) => ({ ...prev, auditLogs: [audit, ...prev.auditLogs] }));
    printBrandedDocument({
      title: title,
      reference,
      subtitle:
        "Official read-only policy copy issued from the central Policies & Procedures Library",
      bodyHtml:
        "<p>This is a verified read-only copy generated from the central Policies &amp; Procedures Library. The authoritative version remains the approved document held in secure storage. Employees may read and acknowledge but must not edit, replace or overwrite official policy.</p>",
      hideSignOff: true,
    });
    toast.success(`Opening verified copy of "${title}".`);
  };

  const downloadEmployeeDocument = (doc: EmployeeDocument, employeeId: string) => {
    // Enforce access: employees may only download their own documents
    if (currentUser.role === "employee" && doc.employeeId !== currentUser.employeeId) {
      toast.error("Access denied: you may only download your own employment documents.");
      const audit = createAuditLog(
        currentUser,
        "ACCESS_DENIED_DOCUMENT",
        "CONTRACTS_DOCUMENTS",
        doc.id,
        `Attempted to download document ${doc.title} belonging to ${employeeId}.`,
      );
      setState((prev) => ({ ...prev, auditLogs: [audit, ...prev.auditLogs] }));
      return;
    }
    const audit = createAuditLog(
      currentUser,
      "EMPLOYEE_DOCUMENT_DOWNLOADED",
      "CONTRACTS_DOCUMENTS",
      doc.id,
      `Downloaded "${doc.title}" (${doc.category}) for employee ${employeeId}.`,
    );
    setState((prev) => ({ ...prev, auditLogs: [audit, ...prev.auditLogs] }));
    printBrandedDocument({
      title: doc.title,
      reference: `${employeeId} · ${doc.category}`,
      subtitle: "Verified copy from the secure employee document repository",
      fields: [
        { label: "Document", value: doc.title },
        { label: "Category", value: doc.category },
        { label: "Version", value: doc.version },
        { label: "Employee ID", value: employeeId },
        { label: "Upload Date", value: doc.uploadDate },
        { label: "Status", value: doc.status },
        { label: "Confidential", value: doc.confidential ? "Yes" : "No" },
      ],
      bodyHtml:
        "<p>This is a verified copy generated from the secure employee document repository. Signed contracts must not be altered.</p>",
    });
    toast.success(`Opening verified copy of "${doc.title}".`);
  };

  return (
    <IMSContext.Provider
      value={{
        ...orgActions,
        ...adminActions,
        state,
        currentUser,
        setSessionUser,
        submitProfileChange,
        reviewProfileChange,
        acknowledgePolicy,
        submitLeaveRequest,
        reviewLeaveRequest,
        submitFinancialRequest,
        advanceFinancialRequest,
        disbursePayment,
        submitGrievance,
        submitProcurement,
        uploadEmployeeDoc,
        markNotificationRead,
        addDepartment,
        attachFile,
        removeAttachment,
        attachmentsForCategory,
        downloadAttachment,
        downloadPolicy,
        downloadEmployeeDocument,
        createHRForm,
        updateHRForm,
        publishHRForm,
        closeHRForm,
        deleteHRForm,
        submitHRFormResponse,
        closeHRFormResponse,
        createMealPlan,
        updateMealPlan,
        submitMealPlan,
        reviewMealPlan,
        createMealMonitoringRecord,
        submitMealMonitoringRecord,
        reviewMealMonitoringRecord,
        validateMealMonitoringRecord,
        createMealEvaluation,
        reviewMealEvaluation,
        createMealLearning,
        reviewMealLearning,
        createMealReport,
        submitMealReport,
        approveMealReport,
        publishMealReport,
        recordPaymentOutcome,
      }}
    >
      {children}
    </IMSContext.Provider>
  );
}

export function useIMS() {
  const context = useContext(IMSContext);
  if (!context) {
    throw new Error("useIMS must be used within an IMSProvider");
  }
  return context;
}
