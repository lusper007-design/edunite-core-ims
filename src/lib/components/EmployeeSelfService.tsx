import { HistoryView } from "@/lib/components/HistoryView";
import React, { useState } from "react";
import { useIMS } from "../ims-context";
import {
  User,
  Calendar,
  Clock,
  ShieldCheck,
  Send,
  AlertTriangle,
  Lock,
  Download,
  FileText,
  Briefcase,
  FileCheck,
} from "lucide-react";
import {
  EmployeeDocument,
  LeaveRequest,
  ProfileChangeRequest,
  FinancialRequest,
} from "../ims-types";
import { FileUploader } from "./FileUploader";
import {
  PageHeader,
  SectionCard,
  SubTabs,
  StatCard,
  StatusBadge,
  Field,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  InfoCallout,
  RefChip,
} from "./ui-primitives";

export function EmployeeSelfService() {
  const {
    currentUser,
    state,
    submitProfileChange,
    submitLeaveRequest,
    submitGrievance,
    submitFinancialRequest,
    attachFile,
    removeAttachment,
    attachmentsForCategory,
    downloadEmployeeDocument,
  } = useIMS();
  const [activeSubTab, setActiveSubTab] = useState<
    "profile" | "leave" | "documents" | "forms" | "grievance"
  >("profile");

  const [editingField, setEditingField] = useState<"phone" | "address" | "emergency" | null>(null);
  const [newValue, setNewValue] = useState("");
  const [changeReason, setChangeReason] = useState("");

  const todayIso = new Date().toISOString().slice(0, 10);
  const [leaveType, setLeaveType] = useState<LeaveRequest["leaveType"]>("Annual Leave");
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [resumptionDate, setResumptionDate] = useState(todayIso);
  const [daysRequested, setDaysRequested] = useState(1);
  const [coveringColleague, setCoveringColleague] = useState("");
  const [handoverNotes, setHandoverNotes] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [sickLeaveHasMedical, setSickLeaveHasMedical] = useState(false);

  const [grvCategory, setGrvCategory] = useState<
    "Grievance" | "Misconduct Allegation" | "Workplace Harassment" | "Health & Safety"
  >("Grievance");
  const [grvDate, setGrvDate] = useState(todayIso);
  const [grvImplicated, setGrvImplicated] = useState("");
  const [grvSummary, setGrvSummary] = useState("");
  const [grvConflictCheck, setGrvConflictCheck] = useState(false);

  const [finFormCode, setFinFormCode] = useState("F04");
  const [finAmount, setFinAmount] = useState(150);
  const [finPayee, setFinPayee] = useState(currentUser.name);
  const [finPurpose, setFinPurpose] = useState("");
  const [finBudgetLine, setFinBudgetLine] = useState("");

  const myDept = state.departments.find((d) => d.id === currentUser.departmentId);
  const mySupervisor = state.users.find((u) => u.id === currentUser.supervisorId);
  const myDocuments = state.employeeDocs.filter(
    (d: EmployeeDocument) => d.employeeId === currentUser.employeeId,
  );
  const myLeaves = state.leaveRequests.filter(
    (l: LeaveRequest) => l.employeeId === currentUser.employeeId,
  );
  const myProfileRequests = state.profileChangeRequests.filter(
    (p: ProfileChangeRequest) => p.employeeId === currentUser.employeeId,
  );
  const myFinRequests = state.financialRequests.filter(
    (f: FinancialRequest) => f.requesterId === currentUser.employeeId,
  );

  const leaveAttachments = attachmentsForCategory(`leave:${currentUser.employeeId}`);
  const finAttachments = attachmentsForCategory(`fin:${currentUser.employeeId}`);
  const grvAttachments = attachmentsForCategory(`grievance:${currentUser.employeeId}`);

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingField || !newValue.trim() || !changeReason.trim()) return;
    const fieldTitle =
      editingField === "phone"
        ? "Official Mobile Phone"
        : editingField === "address"
          ? "Residential Address"
          : "Emergency Contact";
    const oldVal =
      editingField === "phone"
        ? (currentUser.phone ?? "None")
        : editingField === "address"
          ? (currentUser.address ?? "None")
          : (currentUser.emergencyContact?.phone ?? "None");
    submitProfileChange(fieldTitle, oldVal, newValue, changeReason);
    setEditingField(null);
    setNewValue("");
    setChangeReason("");
  };

  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!coveringColleague.trim() || !handoverNotes.trim()) return;
    submitLeaveRequest({
      employeeId: currentUser.employeeId,
      employeeName: currentUser.name,
      departmentId: currentUser.departmentId,
      leaveType,
      startDate,
      endDate,
      resumptionDate,
      daysRequested: Number(daysRequested),
      coveringColleague,
      handoverNotes,
      reason: leaveReason,
      ...(leaveType === "Sick Leave"
        ? { medicalDocAttached: leaveAttachments.length > 0 || sickLeaveHasMedical }
        : {}),
    });
    setCoveringColleague("");
    setHandoverNotes("");
    setLeaveReason("");
    setSickLeaveHasMedical(false);
  };

  const handleGrievanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grvSummary.trim()) return;
    submitGrievance({
      category: grvCategory,
      incidentDate: grvDate,
      ...(grvImplicated ? { implicatedPerson: grvImplicated } : {}),
      summary: grvSummary,
      isConflictOfInterest: grvConflictCheck,
    });
    setGrvSummary("");
    setGrvImplicated("");
    setGrvConflictCheck(false);
  };

  const handleFinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!finPurpose.trim() || finAmount <= 0) return;
    const formNames: Record<string, string> = {
      F04: "Staff Travel & Field Cash Advance",
      F05: "Staff Expense Reimbursement Claim",
      F01: "Direct Payment Requisition",
    };
    submitFinancialRequest({
      formCode: finFormCode,
      formName: formNames[finFormCode] ?? "Staff Financial Requisition",
      amount: Number(finAmount),
      currency: "USD",
      payee: finPayee,
      purpose: finPurpose,
      budgetLine: finBudgetLine,
    });
    setFinPurpose("");
  };

  const inputCls =
    "w-full text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring focus:outline-none";

  const tabs = [
    { id: "profile", label: "Personal Profile" },
    { id: "leave", label: "Leave Requests", badge: myLeaves.length || undefined },
    { id: "documents", label: "Contracts & Records", badge: myDocuments.length || undefined },
    { id: "forms", label: "Finance Requests" },
    { id: "grievance", label: "Grievance / Incident" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Self-Service"
        description="Your personal profile, employment records, leave and requests — governed by HR-controlled workflows."
        icon={User}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          label="Annual Leave Balance"
          value={currentUser.leaveBalance.annual}
          hint={`${currentUser.leaveBalance.sick} sick days`}
          icon={Calendar}
          tone="positive"
        />
        <StatCard
          label="My Leave Requests"
          value={myLeaves.length}
          hint="All-time"
          icon={Clock}
          tone="neutral"
        />
        <StatCard
          label="Claims & Advances"
          value={myFinRequests.length}
          hint="Finance submissions"
          icon={Briefcase}
          tone="neutral"
        />
      </div>

      <SubTabs
        tabs={tabs}
        active={activeSubTab}
        onChange={(t) => setActiveSubTab(t as typeof activeSubTab)}
      />

      {activeSubTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <SectionCard
              title="Employment Record"
              description="Controlled fields — changes require an authorised HR workflow"
              icon={ShieldCheck}
              bodyClassName="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FieldRow label="Full Name" value={currentUser.name} />
                <FieldRow label="Employee ID" value={currentUser.employeeId} mono />
                <FieldRow label="Job Title" value={currentUser.jobTitle} />
                <FieldRow label="Department" value={myDept?.name ?? "General"} />
                <FieldRow
                  label="Supervisor"
                  value={mySupervisor?.name ?? "Executive Directorate"}
                />
                <FieldRow label="Employment Status" value={currentUser.employmentStatus} />
                <FieldRow label="Contract Start" value={currentUser.contractStartDate} />
                <FieldRow label="Contract End" value={currentUser.contractEndDate} />
              </div>
              <InfoCallout tone="warning" icon={Lock}>
                <span className="font-semibold">Controlled fields:</span> Employee ID, salary, job
                title, department, supervisor and contract dates can only be changed through an
                authorised HR administrator workflow — not by the employee.
              </InfoCallout>
            </SectionCard>

            <SectionCard
              title="Editable Contact Fields"
              description="Submit updates for HR review and approval"
              icon={User}
              bodyClassName="space-y-3"
            >
              <EditableField
                label="Mobile Phone"
                value={currentUser.phone ?? "Not set"}
                onEdit={() => {
                  setEditingField("phone");
                  setNewValue(currentUser.phone ?? "");
                }}
              />
              <EditableField
                label="Residential Address"
                value={currentUser.address ?? "Not set"}
                onEdit={() => {
                  setEditingField("address");
                  setNewValue(currentUser.address ?? "");
                }}
              />
              <EditableField
                label="Emergency Contact"
                value={
                  currentUser.emergencyContact
                    ? `${currentUser.emergencyContact.name} (${currentUser.emergencyContact.relationship}) · ${currentUser.emergencyContact.phone}`
                    : "Not set"
                }
                onEdit={() => {
                  setEditingField("emergency");
                  setNewValue(currentUser.emergencyContact?.phone ?? "");
                }}
              />

              {editingField && (
                <form
                  onSubmit={handleProfileSubmit}
                  className="mt-2 p-4 border border-primary/30 rounded-lg bg-primary/5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary">
                      Proposed change · {editingField.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingField(null)}
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </div>
                  <Field label="New value" required>
                    <input
                      type="text"
                      value={newValue}
                      onChange={(e) => setNewValue(e.target.value)}
                      className={inputCls}
                      placeholder="Enter updated value"
                      required
                    />
                  </Field>
                  <Field label="Reason for change" required>
                    <input
                      type="text"
                      value={changeReason}
                      onChange={(e) => setChangeReason(e.target.value)}
                      className={inputCls}
                      placeholder="State reason for update"
                      required
                    />
                  </Field>
                  <PrimaryButton type="submit">
                    <Send className="w-3.5 h-3.5" /> Submit for HR Approval
                  </PrimaryButton>
                </form>
              )}
            </SectionCard>
          </div>

          <SectionCard
            title="Change History"
            description="Recorded profile update requests"
            icon={Clock}
            bodyClassName="space-y-2"
          >
            {myProfileRequests.length === 0 ? (
              <EmptyState message="No update requests yet." />
            ) : (
              <HistoryView
                section="profile"
                rows={myProfileRequests}
                entry={(r) => String(r.id + "|" + r.status)}
              >
                {(visible) =>
                  visible.map((req: ProfileChangeRequest) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-lg border border-border bg-card space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{req.fieldName}</span>
                        <StatusBadge status={req.status} />
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        <span className="line-through">{req.oldValue}</span> →{" "}
                        <span className="font-semibold text-foreground">{req.newValue}</span>
                      </div>
                      {req.reviewedBy && (
                        <div className="text-[10px] text-muted-foreground">
                          Reviewed by {req.reviewedBy} · {req.reviewedAt}
                        </div>
                      )}
                    </div>
                  ))
                }
              </HistoryView>
            )}
          </SectionCard>
        </div>
      )}

      {activeSubTab === "leave" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-1">
            <SectionCard
              title="Submit Leave Request"
              description="HR-09 · Employee → Supervisor → HR → ED"
              icon={Calendar}
              bodyClassName="space-y-3"
            >
              <form onSubmit={handleLeaveSubmit} className="space-y-3">
                <Field label="Leave Type" required>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveRequest["leaveType"])}
                    className={inputCls}
                  >
                    <option value="Annual Leave">
                      Annual Leave ({currentUser.leaveBalance.annual} days remaining)
                    </option>
                    <option value="Sick Leave">
                      Sick Leave ({currentUser.leaveBalance.sick} days)
                    </option>
                    <option value="Compassionate">Compassionate Leave</option>
                    <option value="Maternity/Paternity">Maternity/Paternity</option>
                    <option value="Study Leave">Study Leave</option>
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Start" required>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </Field>
                  <Field label="End" required>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Days" required>
                    <input
                      type="number"
                      min={1}
                      value={daysRequested}
                      onChange={(e) => setDaysRequested(Number(e.target.value))}
                      className={inputCls}
                      required
                    />
                  </Field>
                  <Field label="Return" required>
                    <input
                      type="date"
                      value={resumptionDate}
                      onChange={(e) => setResumptionDate(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </Field>
                </div>
                <Field label="Covering Colleague" required>
                  <input
                    type="text"
                    value={coveringColleague}
                    onChange={(e) => setCoveringColleague(e.target.value)}
                    className={inputCls}
                    placeholder="Name"
                    required
                  />
                </Field>
                <Field label="Handover Notes" required>
                  <textarea
                    rows={2}
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    className={inputCls}
                    placeholder="Task status & outstanding items"
                    required
                  />
                </Field>
                <Field label="Reason">
                  <textarea
                    rows={2}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    className={inputCls}
                    placeholder="Optional"
                  />
                </Field>
                {leaveType === "Sick Leave" && (
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={sickLeaveHasMedical}
                      onChange={(e) => setSickLeaveHasMedical(e.target.checked)}
                    />
                    Medical certificate submitted via restricted HR route
                  </label>
                )}
                <FileUploader
                  category={`leave:${currentUser.employeeId}`}
                  attachments={leaveAttachments}
                  onUploaded={attachFile}
                  onRemoved={removeAttachment}
                  label="Supporting document / medical certificate"
                />
                <PrimaryButton type="submit" className="w-full">
                  <Send className="w-3.5 h-3.5" /> Submit to Supervisor
                </PrimaryButton>
              </form>
            </SectionCard>
          </div>

          <div className="lg:col-span-2">
            <SectionCard
              title="Leave Tracking"
              description="Your submitted leave requests and approval stages"
              icon={FileCheck}
              bodyClassName="space-y-3"
            >
              {myLeaves.length === 0 ? (
                <EmptyState
                  message="No leave requests yet."
                  hint="Submit your first request using the form."
                />
              ) : (
                <HistoryView
                  section="employee-leave"
                  rows={myLeaves}
                  entry={(r) => String(r.id + "|" + r.status)}
                >
                  {(visible) =>
                    visible.map((lve: LeaveRequest) => (
                      <div
                        key={lve.id}
                        className="p-4 rounded-lg border border-border bg-card space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <RefChip>{lve.reference}</RefChip>
                          <StatusBadge status={lve.status} />
                        </div>
                        <div className="text-muted-foreground">
                          <span className="font-semibold text-foreground">{lve.leaveType}</span> ·{" "}
                          {lve.daysRequested} days · {lve.startDate} to {lve.endDate}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Covering: {lve.coveringColleague}
                        </div>
                        <div className="border-t border-border pt-2 text-[11px] text-muted-foreground">
                          Approval audit:{" "}
                          {lve.approvalFlow
                            .map((s) => `${s.stage}: ${s.comments ?? "In progress"}`)
                            .join(" → ")}
                        </div>
                      </div>
                    ))
                  }
                </HistoryView>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {activeSubTab === "documents" && (
        <SectionCard
          title="My Contracts & HR Records"
          description={`Access enforced — only documents belonging to ${currentUser.employeeId}`}
          icon={FileText}
          bodyClassName="space-y-3"
        >
          <InfoCallout tone="info" icon={Lock}>
            You may view and download only your own employment documents. Access to another
            employee's contract, salary or medical records is denied.
          </InfoCallout>
          {myDocuments.length === 0 ? (
            <EmptyState
              message="No documents on file."
              hint="Contact HR if you believe this is an error."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {myDocuments.map((doc: EmployeeDocument) => (
                <div
                  key={doc.id}
                  className="p-4 rounded-lg border border-border bg-card space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-wide">
                      {doc.category}
                    </span>
                    <StatusBadge status={doc.status} />
                  </div>
                  <h4 className="font-semibold text-foreground text-sm">{doc.title}</h4>
                  <div className="text-[11px] text-muted-foreground">
                    Uploaded {doc.uploadDate} · {doc.version} · {doc.fileSize}
                  </div>
                  {doc.confidential && (
                    <div className="text-[10px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Confidential — restricted access
                    </div>
                  )}
                  <SecondaryButton
                    onClick={() => downloadEmployeeDocument(doc, currentUser.employeeId)}
                    className="w-full"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </SecondaryButton>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {activeSubTab === "forms" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard
            title="Submit Financial Request"
            description="F01–F05 · routed to Staff Finance verification"
            icon={Briefcase}
            bodyClassName="space-y-3"
          >
            <form onSubmit={handleFinSubmit} className="space-y-3">
              <Field label="Form" required>
                <select
                  value={finFormCode}
                  onChange={(e) => setFinFormCode(e.target.value)}
                  className={inputCls}
                >
                  <option value="F04">F04 — Travel & Field Cash Advance</option>
                  <option value="F05">F05 — Expense Reimbursement Claim</option>
                  <option value="F01">F01 — Direct Payment Voucher</option>
                </select>
              </Field>
              <Field label="Amount (USD)" required>
                <input
                  type="number"
                  min={1}
                  value={finAmount}
                  onChange={(e) => setFinAmount(Number(e.target.value))}
                  className={inputCls}
                  required
                />
              </Field>
              <Field label="Payee" required>
                <input
                  type="text"
                  value={finPayee}
                  onChange={(e) => setFinPayee(e.target.value)}
                  className={inputCls}
                  required
                />
              </Field>
              <Field label="Purpose" required>
                <textarea
                  rows={3}
                  value={finPurpose}
                  onChange={(e) => setFinPurpose(e.target.value)}
                  className={inputCls}
                  placeholder="Business purpose & deliverables"
                  required
                />
              </Field>
              <Field label="Budget Line">
                <input
                  type="text"
                  value={finBudgetLine}
                  onChange={(e) => setFinBudgetLine(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <FileUploader
                category={`fin:${currentUser.employeeId}`}
                attachments={finAttachments}
                onUploaded={attachFile}
                onRemoved={removeAttachment}
                label="Receipts / supporting evidence"
              />
              <PrimaryButton type="submit" className="w-full">
                <Send className="w-3.5 h-3.5" /> Submit for Finance Verification
              </PrimaryButton>
            </form>
          </SectionCard>

          <SectionCard
            title="My Submitted Requests"
            description="Track status of your finance submissions"
            icon={FileText}
            bodyClassName="space-y-2"
          >
            {myFinRequests.length === 0 ? (
              <EmptyState message="No financial requests submitted yet." />
            ) : (
              <HistoryView
                section="employee-finance"
                rows={myFinRequests}
                entry={(r) => String(r.id + "|" + r.status)}
              >
                {(visible, remove) =>
                  visible.map((req: FinancialRequest) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-lg border border-border bg-card space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <RefChip>
                          {req.reference} ({req.formCode})
                        </RefChip>
                        <span className="font-bold text-foreground">
                          {req.currency} {req.amount.toLocaleString()}
                        </span>
                        {remove(req, req.reference)}
                      </div>
                      <div className="text-muted-foreground text-[11px]">{req.purpose}</div>
                      <StatusBadge status={req.status} />
                    </div>
                  ))
                }
              </HistoryView>
            )}
          </SectionCard>
        </div>
      )}

      {activeSubTab === "grievance" && (
        <div className="max-w-2xl mx-auto">
          <SectionCard
            title="Confidential Grievance & Misconduct Reporting"
            description="Restricted intake with conflict-of-interest bypass"
            icon={AlertTriangle}
            bodyClassName="space-y-3"
          >
            <InfoCallout tone="danger" icon={ShieldCheck}>
              Submissions are confidential. Flagging a conflict of interest routes the case directly
              to Executive Leadership, bypassing the implicated supervisor.
            </InfoCallout>
            <form onSubmit={handleGrievanceSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Incident Date" required>
                  <input
                    type="date"
                    value={grvDate}
                    onChange={(e) => setGrvDate(e.target.value)}
                    className={inputCls}
                    required
                  />
                </Field>
                <Field label="Category" required>
                  <select
                    value={grvCategory}
                    onChange={(e) => setGrvCategory(e.target.value as typeof grvCategory)}
                    className={inputCls}
                  >
                    <option value="Grievance">Grievance</option>
                    <option value="Misconduct Allegation">Misconduct Allegation</option>
                    <option value="Workplace Harassment">Workplace Harassment</option>
                    <option value="Health & Safety">Health & Safety</option>
                  </select>
                </Field>
              </div>
              <Field label="Implicated Person (optional)">
                <input
                  type="text"
                  value={grvImplicated}
                  onChange={(e) => setGrvImplicated(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="Factual Description" required>
                <textarea
                  rows={4}
                  value={grvSummary}
                  onChange={(e) => setGrvSummary(e.target.value)}
                  className={inputCls}
                  placeholder="Describe the incident factually"
                  required
                />
              </Field>
              <FileUploader
                category={`grievance:${currentUser.employeeId}`}
                attachments={grvAttachments}
                onUploaded={attachFile}
                onRemoved={removeAttachment}
                label="Evidence / supporting documents (restricted HR storage)"
              />
              <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={grvConflictCheck}
                  onChange={(e) => setGrvConflictCheck(e.target.checked)}
                />
                Flag conflict of interest — route directly to Executive Leadership
              </label>
              <PrimaryButton
                type="submit"
                className="w-full bg-destructive hover:bg-destructive/90"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Submit Secure Report
              </PrimaryButton>
            </form>
          </SectionCard>
        </div>
      )}
    </div>
  );
}

function FieldRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="p-3 bg-muted/40 rounded-lg space-y-1">
      <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
        {label}
      </div>
      <div
        className={`text-xs font-semibold text-foreground ${mono ? "font-mono text-primary" : ""}`}
      >
        {value}
      </div>
    </div>
  );
}

function EditableField({
  label,
  value,
  onEdit,
}: {
  label: string;
  value: string;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
      <div className="min-w-0">
        <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
          {label}
        </div>
        <div className="text-xs font-semibold text-foreground truncate">{value}</div>
      </div>
      <SecondaryButton onClick={onEdit}>Edit</SecondaryButton>
    </div>
  );
}
