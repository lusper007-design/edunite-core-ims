import React, { useState } from "react";
import { useIMS } from "../ims-context";
import {
  Users,
  Clock,
  ShieldAlert,
  Upload,
  ShieldCheck,
  CalendarClock,
  FileText,
  Settings,
  Landmark,
  Target,
  BarChart3,
  Lightbulb,
  Send,
  PieChart,
} from "lucide-react";
import type {
  MealPlan,
  MealIndicator,
  MealMonitoringRecord,
  MealEvaluationRecord,
  MealLearningRecord,
  MealReport,
  UserAccount,
} from "../ims-types";
import { FileUploader } from "./FileUploader";
import { MEALCustomizer } from "./MEALCustomizer";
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
import { toast } from "sonner";

type MEALTab =
  "overview" | "planning" | "monitoring" | "evaluation" | "learning" | "reports" | "customization";

export function MEALModule() {
  const {
    currentUser,
    state,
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
  } = useIMS();

  const [activeTab, setActiveTab] = useState<MEALTab>("overview");

  const [editing, setEditing] = useState<MealPlan | null>(null);
  const [showReport, setShowReport] = useState(false);
  const plans = state.mealPlans.filter((p) => p.status === "Approved" || p.status === "Active");
  const openPlan = (plan: MealPlan | null) => {
    setEditing(plan);
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>("#meal-plan input")?.focus(),
    );
  };
  const isMEALLead =
    currentUser.role === "system_admin" ||
    (currentUser.role as string) === "meal_lead" ||
    currentUser.mealDesignation === "lead";
  const isMEALMonitor = currentUser.mealDesignation === "monitor" || isMEALLead;
  const isMEALCollector = currentUser.mealDesignation === "collector" || isMEALLead;
  const isMEALReviewer = currentUser.mealDesignation === "reviewer" || isMEALLead;

  const tabs: {
    id: MEALTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview", icon: Landmark },
    {
      id: "planning",
      label: "Planning",
      icon: Target,
      badge: state.mealPlans.filter((p) => p.status === "Draft").length,
    },
    {
      id: "monitoring",
      label: "Monitoring",
      icon: BarChart3,
      badge: state.mealMonitoringRecords.filter((r) => r.status === "Submitted").length,
    },
    { id: "evaluation", label: "Evaluation", icon: PieChart },
    {
      id: "learning",
      label: "Learning",
      icon: Lightbulb,
      badge: state.mealLearningRecords.filter((l) => l.status === "Draft").length,
    },
    {
      id: "reports",
      label: "Reports",
      icon: FileText,
      badge: state.mealReports.filter((r) => r.status === "Draft").length,
    },
    { id: "customization", label: "Customization", icon: Settings },
  ];

  const pendingPlans = state.mealPlans.filter((p) => p.status === "Submitted").length;
  const pendingMonitoring = state.mealMonitoringRecords.filter(
    (r) => r.status === "Submitted",
  ).length;
  const pendingEvaluations = state.mealEvaluationRecords.filter(
    (e) => e.status === "Draft" || e.status === "Submitted",
  ).length;
  const pendingLearning = state.mealLearningRecords.filter((l) => l.status === "Draft").length;
  const pendingReports = state.mealReports.filter((r) => r.status === "Draft").length;

  const inputCls =
    "w-full min-w-0 text-sm min-h-11 p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring focus:outline-none";

  /* ------------------------------------------------------------------ */
  /* Overview                                                           */
  /* ------------------------------------------------------------------ */
  const renderOverview = () => {
    const itemsToReview = [
      ...state.mealPlans
        .filter((p) => p.status === "Submitted")
        .map((p) => ({ type: "Plan", item: p })),
      ...state.mealMonitoringRecords
        .filter((r) => r.status === "Submitted")
        .map((r) => ({ type: "Monitoring", item: r })),
      ...state.mealEvaluationRecords
        .filter((e) => e.status === "Draft" || e.status === "Submitted")
        .map((e) => ({ type: "Evaluation", item: e })),
    ];

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard
            label="MEAL Plans"
            value={state.mealPlans.length}
            hint="Total plans"
            icon={Target}
            tone="neutral"
          />
          <StatCard
            label="Plans ready for monitoring"
            value={plans.length}
            hint="Approved and active"
            icon={Target}
            tone="positive"
          />
          <StatCard
            label="Pending Review"
            value={pendingPlans + pendingMonitoring + pendingEvaluations}
            hint="Awaiting MEAL review"
            icon={Clock}
            tone="pending"
          />
          <StatCard
            label="Monitoring Records"
            value={state.mealMonitoringRecords.length}
            hint="Data collected"
            icon={BarChart3}
            tone="info"
          />
          <StatCard
            label="Evaluations"
            value={state.mealEvaluationRecords.length}
            hint="Completed evaluations"
            icon={PieChart}
            tone="review"
          />
          <StatCard
            label="Learning Records"
            value={state.mealLearningRecords.length}
            hint="Lessons documented"
            icon={Lightbulb}
            tone="neutral"
          />
        </div>

        <SectionCard
          title="Pending Reviews"
          description="MEAL plans, monitoring records, and evaluations awaiting review or validation"
          icon={Clock}
          bodyClassName="space-y-3"
        >
          {itemsToReview.length === 0 ? (
            <EmptyState message="No items pending review." hint="All caught up." />
          ) : (
            itemsToReview.map(({ type, item }) => {
              const isPlan = type === "Plan";
              const ref = item.reference;
              const planItem = isPlan ? (item as MealPlan) : undefined;
              const monItem = type === "Monitoring" ? (item as MealMonitoringRecord) : undefined;
              const evalItem = type === "Evaluation" ? (item as MealEvaluationRecord) : undefined;
              const title =
                planItem?.title ??
                monItem?.activityName ??
                evalItem?.findings?.substring(0, 50) ??
                "MEAL Record";
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-border bg-card space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RefChip>{ref}</RefChip>
                      <span className="font-semibold text-foreground">{title}</span>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {planItem
                      ? `${planItem.periodStart} -> ${planItem.periodEnd} - ${planItem.indicators.length} indicators`
                      : `Collected by ${monItem?.collectedByName ?? evalItem?.evaluatedByName ?? "-"} - ${evalItem?.evaluatedAt ?? monItem?.collectedAt ?? "-"}`}
                  </div>
                  <div className="flex gap-2 pt-2 border-t border-border">
                    {type === "Plan" && isMEALReviewer && (
                      <div className="flex gap-1">
                        <PrimaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealPlan(item.id, "Approved", "Approved after MEAL review.")
                          }
                        >
                          Approve
                        </PrimaryButton>
                        <SecondaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealPlan(item.id, "Returned", "Returned for correction.")
                          }
                          className="text-destructive hover:bg-destructive/10"
                        >
                          Return
                        </SecondaryButton>
                      </div>
                    )}
                    {type === "Monitoring" && isMEALMonitor && (
                      <div className="flex gap-1">
                        <PrimaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealMonitoringRecord(
                              item.id,
                              "Approved",
                              "Monitoring data approved.",
                            )
                          }
                        >
                          Approve
                        </PrimaryButton>
                        <SecondaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealMonitoringRecord(
                              item.id,
                              "Returned",
                              "Returned for correction.",
                            )
                          }
                          className="text-destructive hover:bg-destructive/10"
                        >
                          Return
                        </SecondaryButton>
                        <SecondaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealMonitoringRecord(item.id, "Rejected", "Rejected.")
                          }
                          className="text-destructive hover:bg-destructive/10"
                        >
                          Reject
                        </SecondaryButton>
                      </div>
                    )}
                    {type === "Evaluation" && isMEALReviewer && (
                      <div className="flex gap-1">
                        <PrimaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealEvaluation(item.id, "Approved", "Evaluation approved.")
                          }
                        >
                          Approve
                        </PrimaryButton>
                        <SecondaryButton
                          size="sm"
                          onClick={() =>
                            reviewMealEvaluation(item.id, "Returned", "Returned for correction.")
                          }
                          className="text-destructive hover:bg-destructive/10"
                        >
                          Return
                        </SecondaryButton>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </SectionCard>

        <SectionCard
          title="MEAL Workflow Status"
          description="Planning → Monitoring → Evaluation → Learning → Reporting"
          icon={Send}
          bodyClassName="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {[
              { label: "Plans", count: state.mealPlans.length, color: "text-primary" },
              {
                label: "Monitoring",
                count: state.mealMonitoringRecords.length,
                color: "text-emerald-600",
              },
              {
                label: "Evaluations",
                count: state.mealEvaluationRecords.length,
                color: "text-amber-600",
              },
              {
                label: "Learning",
                count: state.mealLearningRecords.length,
                color: "text-purple-600",
              },
              { label: "Reports", count: state.mealReports.length, color: "text-blue-600" },
            ].map((section) => (
              <div
                key={section.label}
                className="p-3 rounded-lg border border-border bg-card text-center"
              >
                <div className={`text-[24px] font-bold ${section.color}`}>{section.count}</div>
                <div className="text-[11px] text-muted-foreground uppercase tracking-wide">
                  {section.label}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  };

  /* ------------------------------------------------------------------ */
  /* Planning                                                           */
  /* ------------------------------------------------------------------ */
  const renderPlanning = () => (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Planning"
        description="Create MEAL plans, define indicators, targets, and monitoring schedules."
        icon={Target}
        actions={
          isMEALLead && (
            <PrimaryButton
              onClick={() => {
                openPlan(null);
              }}
              icon={<Send className="w-3 h-3" />}
            >
              New Plan
            </PrimaryButton>
          )
        }
      />

      <SectionCard
        title="MEAL Plans"
        description={`Active and draft plans (${state.mealPlans.length})`}
        icon={Target}
        bodyClassName="space-y-3"
      >
        {state.mealPlans.length === 0 ? (
          <EmptyState
            message="No MEAL plans yet."
            hint="Create your first MEAL plan to get started."
          />
        ) : (
          state.mealPlans.map((plan) => {
            const canEdit = plan.status === "Draft" && isMEALLead;
            const canSubmit = plan.status === "Draft" && isMEALLead;
            return (
              <div
                key={plan.id}
                className="p-4 rounded-lg border border-border bg-card space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RefChip>{plan.reference}</RefChip>
                    <span className="font-semibold text-foreground">{plan.title}</span>
                  </div>
                  <StatusBadge status={plan.status} />
                </div>
                <div className="text-muted-foreground">{plan.description ?? "No description"}</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="block text-muted-foreground">Period</span>
                    <span className="text-foreground font-medium">
                      {plan.periodStart} → {plan.periodEnd}
                    </span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Department</span>
                    <span className="text-foreground font-medium">{plan.departmentId}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Indicators</span>
                    <span className="text-foreground font-medium">{plan.indicators.length}</span>
                  </div>
                </div>
                {plan.indicators.length > 0 && (
                  <div className="pt-2 border-t border-border">
                    <div className="text-xs font-medium text-foreground mb-2">
                      Indicators & Targets
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted text-muted-foreground uppercase text-[10px]">
                          <tr>
                            <th className="p-2">Code</th>
                            <th className="p-2">Indicator</th>
                            <th className="p-2">Target</th>
                            <th className="p-2">Frequency</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {plan.indicators.map((ind) => (
                            <tr key={ind.id}>
                              <td className="p-2 font-mono">{ind.code}</td>
                              <td className="p-2">{ind.title}</td>
                              <td className="p-2">{String(ind.targetValue)}</td>
                              <td className="p-2">{ind.frequency}</td>
                              <td className="p-2">
                                <StatusBadge status={ind.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <div className="flex gap-2 pt-2 border-t border-border">
                  {canEdit && (
                    <SecondaryButton size="sm" onClick={() => openPlan(plan)}>
                      Edit
                    </SecondaryButton>
                  )}
                  {canSubmit && (
                    <PrimaryButton size="sm" onClick={() => submitMealPlan(plan.id)}>
                      Submit for Review
                    </PrimaryButton>
                  )}
                  {isMEALReviewer && plan.status === "Submitted" && (
                    <div className="flex gap-1">
                      <PrimaryButton
                        size="sm"
                        onClick={() => reviewMealPlan(plan.id, "Approved", "Approved.")}
                      >
                        Approve
                      </PrimaryButton>
                      <SecondaryButton
                        size="sm"
                        onClick={() => reviewMealPlan(plan.id, "Returned", "Returned.")}
                        className="text-destructive hover:bg-destructive/10"
                      >
                        Return
                      </SecondaryButton>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </SectionCard>

      {isMEALLead && (
        <SectionCard
          title={editing ? "Edit MEAL Plan" : "Create MEAL Plan"}
          icon={Send}
          bodyClassName="space-y-4"
        >
          <form
            id="meal-plan"
            key={editing?.id ?? "new"}
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.target as HTMLFormElement);
              const title = formData.get("title") as string;
              const description = formData.get("description") as string;
              const departmentId = formData.get("departmentId") as string;
              const programOrGrantId = formData.get("programOrGrantId") as string;
              const periodStart = formData.get("periodStart") as string;
              const periodEnd = formData.get("periodEnd") as string;

              if (!title.trim() || !departmentId || !periodStart || !periodEnd) {
                toast.error("Please fill in all required fields.");
                return;
              }

              if (periodEnd < periodStart)
                return void toast.error("End date must follow the start date.");
              if (editing) {
                updateMealPlan(editing.id, {
                  title,
                  description,
                  departmentId,
                  programOrGrantId,
                  periodStart,
                  periodEnd,
                });
                setEditing(null);
                return;
              }
              createMealPlan({
                title,
                description,
                departmentId,
                ...(programOrGrantId ? { programOrGrantId } : {}),
                periodStart,
                periodEnd,
                indicators: [],
              });
              e.currentTarget.reset();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            <Field label="Plan Title" required>
              <input
                name="title"
                defaultValue={editing?.title ?? ""}
                type="text"
                className={inputCls}
                required
              />
            </Field>
            <Field label="Description">
              <input
                name="description"
                defaultValue={editing?.description ?? ""}
                type="text"
                className={inputCls}
              />
            </Field>
            <Field label="Department" required>
              <select
                name="departmentId"
                defaultValue={editing?.departmentId ?? ""}
                className={inputCls}
                required
              >
                {!state.departments.length && currentUser.departmentId && (
                  <option value={currentUser.departmentId}>{currentUser.departmentId}</option>
                )}
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Program / Grant ID (optional)">
              <input
                name="programOrGrantId"
                defaultValue={editing?.programOrGrantId ?? ""}
                type="text"
                className={inputCls}
                placeholder="e.g. GRT-2025-001"
              />
            </Field>
            <Field label="Period Start" required>
              <input
                name="periodStart"
                defaultValue={editing?.periodStart ?? ""}
                type="date"
                className={inputCls}
                required
              />
            </Field>
            <Field label="Period End" required>
              <input
                name="periodEnd"
                defaultValue={editing?.periodEnd ?? ""}
                type="date"
                className={inputCls}
                required
              />
            </Field>
            <div className="sm:col-span-3 lg:col-span-3">
              <PrimaryButton type="submit" className="w-full sm:w-auto">
                <Send className="w-3.5 h-3.5" /> {editing ? "Save changes" : "Create Plan"}
              </PrimaryButton>
            </div>
          </form>
        </SectionCard>
      )}
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Monitoring                                                         */
  /* ------------------------------------------------------------------ */
  const renderMonitoring = () => (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Monitoring"
        description="Collect activity data, track indicators, and validate submitted information."
        icon={BarChart3}
        actions={
          isMEALCollector &&
          plans.length > 0 && (
            <PrimaryButton
              onClick={() =>
                document.querySelector<HTMLSelectElement>('select[name="planId"]')?.focus()
              }
              icon={<Send className="w-3 h-3" />}
            >
              New Record
            </PrimaryButton>
          )
        }
      />

      <SectionCard
        title="Monitoring Records"
        description={`Collected activity data (${state.mealMonitoringRecords.length})`}
        icon={BarChart3}
        bodyClassName="space-y-3"
      >
        {state.mealMonitoringRecords.length === 0 ? (
          <EmptyState
            message="No monitoring records yet."
            hint="Submit your first monitoring record."
          />
        ) : (
          state.mealMonitoringRecords.map((record) => {
            const canSubmit = record.status === "Draft" && isMEALCollector;
            const canReview = record.status === "Submitted" && isMEALMonitor;
            const canValidate = record.status === "Approved" && isMEALMonitor;
            return (
              <div
                key={record.id}
                className="p-4 rounded-lg border border-border bg-card space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RefChip>{record.reference}</RefChip>
                    <span className="font-semibold text-foreground">{record.activityName}</span>
                  </div>
                  <StatusBadge status={record.status} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="block text-muted-foreground">Plan</span>
                    <span className="text-foreground font-medium">{record.planReference}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Activity Date</span>
                    <span className="text-foreground font-medium">{record.activityDate}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Value</span>
                    <span className="text-foreground font-medium">
                      {String(record.collectedValue)} {record.unit ?? ""}
                    </span>
                  </div>
                </div>
                {record.notes && (
                  <div className="text-[11px] text-muted-foreground italic">{record.notes}</div>
                )}
                <div className="flex gap-2 pt-2 border-t border-border">
                  {canSubmit && (
                    <PrimaryButton size="sm" onClick={() => submitMealMonitoringRecord(record.id)}>
                      Submit for Review
                    </PrimaryButton>
                  )}
                  {canReview && (
                    <div className="flex gap-1">
                      <PrimaryButton
                        size="sm"
                        onClick={() =>
                          reviewMealMonitoringRecord(record.id, "Approved", "Approved.")
                        }
                      >
                        Approve
                      </PrimaryButton>
                      <SecondaryButton
                        size="sm"
                        onClick={() =>
                          reviewMealMonitoringRecord(record.id, "Returned", "Returned.")
                        }
                        className="text-destructive hover:bg-destructive/10"
                      >
                        Return
                      </SecondaryButton>
                      <SecondaryButton
                        size="sm"
                        onClick={() =>
                          reviewMealMonitoringRecord(record.id, "Rejected", "Rejected.")
                        }
                        className="text-destructive hover:bg-destructive/10"
                      >
                        Reject
                      </SecondaryButton>
                    </div>
                  )}
                  {canValidate && (
                    <PrimaryButton
                      size="sm"
                      onClick={() => validateMealMonitoringRecord(record.id)}
                    >
                      Validate Data
                    </PrimaryButton>
                  )}
                </div>
              </div>
            );
          })
        )}
      </SectionCard>

      {isMEALCollector && plans.length === 0 && (
        <SectionCard title="No approved plans yet">
          <p className="mb-3 text-sm">
            Monitoring uses approved and active plans.{" "}
            {isMEALLead
              ? "Create, submit and approve a plan in Planning to start recording activities."
              : "Ask the MEAL lead to approve a plan."}
          </p>
          <SecondaryButton onClick={() => setActiveTab("planning")}>View planning</SecondaryButton>
        </SectionCard>
      )}
      {isMEALCollector && plans.length > 0 && (
        <SectionCard title="Create Monitoring Record" icon={Send} bodyClassName="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.target as HTMLFormElement);
              const planId = formData.get("planId") as string;
              const activityName = formData.get("activityName") as string;
              const activityDate = formData.get("activityDate") as string;
              const collectedValue = formData.get("collectedValue") as string;
              const targetValue = formData.get("targetValue") as string;
              const unit = formData.get("unit") as string;
              const dataSource = formData.get("dataSource") as string;
              const notes = formData.get("notes") as string;

              const plan = plans.find((p) => p.id === planId);
              if (!plan) {
                toast.error("Please select a valid MEAL plan.");
                return;
              }

              createMealMonitoringRecord({
                planId,
                planReference: plan.reference,
                indicatorCode: "",
                activityName,
                activityDate,
                collectedValue: collectedValue ? Number(collectedValue) : 0,
                ...(targetValue ? { targetValue: Number(targetValue) } : {}),
                ...(unit ? { unit } : {}),
                ...(dataSource ? { dataSource } : {}),
                ...(notes ? { notes } : {}),
              });
              toast.success(`Monitoring record "${activityName}" created.`);
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            <Field label="MEAL Plan" required>
              <select name="planId" className={inputCls} required>
                <option value="">Select a plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference} - {p.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Activity Name" required>
              <input name="activityName" type="text" className={inputCls} required />
            </Field>
            <Field label="Activity Date" required>
              <input name="activityDate" type="date" className={inputCls} required />
            </Field>
            <Field label="Collected Value">
              <input name="collectedValue" type="number" className={inputCls} />
            </Field>
            <Field label="Target Value">
              <input name="targetValue" type="number" className={inputCls} />
            </Field>
            <Field label="Unit">
              <input
                name="unit"
                type="text"
                className={inputCls}
                placeholder="e.g. count, percentage"
              />
            </Field>
            <Field label="Data Source">
              <input
                name="dataSource"
                type="text"
                className={inputCls}
                placeholder="e.g. field report, survey"
              />
            </Field>
            <Field label="Notes">
              <textarea name="notes" rows={2} className={inputCls} />
            </Field>
            <div className="sm:col-span-3 lg:col-span-3">
              <PrimaryButton type="submit" className="w-full sm:w-auto">
                <Send className="w-3.5 h-3.5" /> Create Record
              </PrimaryButton>
            </div>
          </form>
        </SectionCard>
      )}
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Evaluation                                                         */
  /* ------------------------------------------------------------------ */
  const renderEvaluation = () => (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Evaluation"
        description="Review programme results, assess progress, and document findings."
        icon={PieChart}
      />

      <SectionCard
        title="Evaluations"
        description={`Evaluation records (${state.mealEvaluationRecords.length})`}
        icon={PieChart}
        bodyClassName="space-y-3"
      >
        {state.mealEvaluationRecords.length === 0 ? (
          <EmptyState message="No evaluations yet." hint="Create your first evaluation." />
        ) : (
          state.mealEvaluationRecords.map((evaluation) => {
            const canReview = evaluation.status === "Draft" || evaluation.status === "Submitted";
            return (
              <div
                key={evaluation.id}
                className="p-4 rounded-lg border border-border bg-card space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RefChip>{evaluation.reference}</RefChip>
                    <span className="font-semibold text-foreground">
                      {evaluation.evaluationType}
                    </span>
                  </div>
                  <StatusBadge status={evaluation.status} />
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Evaluation Date: {evaluation.evaluationDate} • By: {evaluation.evaluatedByName}
                </div>
                <div className="text-[11px] text-muted-foreground">{evaluation.findings}</div>
                {evaluation.keyResults && (
                  <div className="text-[11px] text-foreground">
                    <strong>Key Results:</strong> {evaluation.keyResults}
                  </div>
                )}
                {evaluation.challenges && (
                  <div className="text-[11px] text-foreground">
                    <strong>Challenges:</strong> {evaluation.challenges}
                  </div>
                )}
                {evaluation.recommendations && (
                  <div className="text-[11px] text-foreground">
                    <strong>Recommendations:</strong> {evaluation.recommendations}
                  </div>
                )}
                <div className="flex gap-2 pt-2 border-t border-border">
                  {canReview && isMEALReviewer && (
                    <div className="flex gap-1">
                      <PrimaryButton
                        size="sm"
                        onClick={() => reviewMealEvaluation(evaluation.id, "Approved", "Approved.")}
                      >
                        Approve
                      </PrimaryButton>
                      <SecondaryButton
                        size="sm"
                        onClick={() => reviewMealEvaluation(evaluation.id, "Returned", "Returned.")}
                        className="text-destructive hover:bg-destructive/10"
                      >
                        Return
                      </SecondaryButton>
                      <SecondaryButton
                        size="sm"
                        onClick={() => reviewMealEvaluation(evaluation.id, "Rejected", "Rejected.")}
                        className="text-destructive hover:bg-destructive/10"
                      >
                        Reject
                      </SecondaryButton>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </SectionCard>
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Learning                                                           */
  /* ------------------------------------------------------------------ */
  const renderLearning = () => (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Learning"
        description="Record lessons learned, recommendations, and improvement actions."
        icon={Lightbulb}
      />

      <SectionCard
        title="Learning Records"
        description={`Lessons learned and recommendations (${state.mealLearningRecords.length})`}
        icon={Lightbulb}
        bodyClassName="space-y-3"
      >
        {state.mealLearningRecords.length === 0 ? (
          <EmptyState message="No learning records yet." hint="Record your first lesson learned." />
        ) : (
          state.mealLearningRecords.map((learning) => {
            return (
              <div
                key={learning.id}
                className="p-4 rounded-lg border border-border bg-card space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RefChip>{learning.reference}</RefChip>
                    <span className="font-semibold text-foreground">{learning.title}</span>
                  </div>
                  <StatusBadge status={learning.status} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="block text-muted-foreground">Category</span>
                    <span className="text-foreground font-medium">{learning.category}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Recorded by</span>
                    <span className="text-foreground font-medium">{learning.recordedByName}</span>
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground">{learning.description}</div>
                <div className="text-[11px] text-foreground">
                  <strong>Lesson:</strong> {learning.lessonLearned}
                </div>
                <div className="text-[11px] text-foreground">
                  <strong>Recommendation:</strong> {learning.recommendation}
                </div>
                {learning.improvementAction && (
                  <div className="text-[11px] text-foreground">
                    <strong>Action:</strong> {learning.improvementAction}
                  </div>
                )}
              </div>
            );
          })
        )}
      </SectionCard>
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Reports                                                            */
  /* ------------------------------------------------------------------ */
  const renderReports = () => (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Reports"
        description="Generate MEAL reports from verified information."
        icon={FileText}
        actions={
          isMEALLead && (
            <PrimaryButton onClick={() => setShowReport(true)} icon={<Send className="w-3 h-3" />}>
              New Report
            </PrimaryButton>
          )
        }
      />

      {showReport && isMEALLead && (
        <SectionCard title="Create report">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const field = (name: string) => String(fd.get(name) ?? "").trim();
              const title = field("reportTitle"),
                summary = field("summary"),
                periodStart = field("periodStart"),
                periodEnd = field("periodEnd");
              if (!title || !summary) return void toast.error("Enter a title and summary.");
              if (periodEnd < periodStart)
                return void toast.error("End date must follow the start date.");
              createMealReport({
                title,
                summary,
                periodStart,
                periodEnd,
                reportType: field("reportType") as MealReport["reportType"],
                dataSources: fd.getAll("sources").map(String),
              });
              setShowReport(false);
            }}
          >
            <Field label="Report title" required>
              <input autoFocus name="reportTitle" className={inputCls} required />
            </Field>
            <Field label="Report type">
              <select name="reportType" className={inputCls}>
                {["Activity", "Indicator", "Evaluation", "Learning", "Quarterly", "Annual"].map(
                  (t) => (
                    <option key={t}>{t}</option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Start date" required>
              <input type="date" name="periodStart" required className={inputCls} />
            </Field>
            <Field label="End date" required>
              <input type="date" name="periodEnd" required className={inputCls} />
            </Field>
            {plans.length > 0 && (
              <fieldset className="sm:col-span-2 space-y-2 text-sm">
                <legend>Related plans</legend>
                {plans.map((p) => (
                  <label key={p.id} className="block">
                    <input type="checkbox" name="sources" value={p.reference} /> {p.title}
                  </label>
                ))}
              </fieldset>
            )}
            <div className="sm:col-span-2">
              <Field label="Summary" required>
                <textarea className={inputCls} rows={5} required name="summary" />
              </Field>
            </div>
            <div className="flex gap-2 flex-wrap sm:col-span-2">
              <PrimaryButton type="submit">Save draft</PrimaryButton>
              <SecondaryButton type="button" onClick={() => setShowReport(false)}>
                Cancel
              </SecondaryButton>
            </div>
          </form>
        </SectionCard>
      )}
      <SectionCard
        title="MEAL Reports"
        description={`Reports generated from verified MEAL data (${state.mealReports.length})`}
        icon={FileText}
        bodyClassName="space-y-3"
      >
        {state.mealReports.length === 0 ? (
          <EmptyState message="No reports yet." hint="Create your first MEAL report." />
        ) : (
          state.mealReports.map((report) => {
            return (
              <div
                key={report.id}
                className="p-4 rounded-lg border border-border bg-card space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RefChip>{report.reference}</RefChip>
                    <span className="font-semibold text-foreground">{report.title}</span>
                  </div>
                  <StatusBadge status={report.status} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="block text-muted-foreground">Type</span>
                    <span className="text-foreground font-medium">{report.reportType}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Period</span>
                    <span className="text-foreground font-medium">
                      {report.periodStart} → {report.periodEnd}
                    </span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Data Sources</span>
                    <span className="text-foreground font-medium">{report.dataSources.length}</span>
                  </div>
                </div>
                <div className="text-sm whitespace-pre-wrap break-words">{report.summary}</div>
                <div className="flex gap-2 pt-2 border-t border-border">
                  {report.status === "Draft" && isMEALLead && (
                    <SecondaryButton size="sm" onClick={() => submitMealReport(report.id)}>
                      Submit
                    </SecondaryButton>
                  )}
                  {report.status === "Submitted" && isMEALLead && (
                    <PrimaryButton size="sm" onClick={() => approveMealReport(report.id)}>
                      Approve
                    </PrimaryButton>
                  )}
                  {report.status === "Approved" && isMEALLead && (
                    <PrimaryButton size="sm" onClick={() => publishMealReport(report.id)}>
                      Publish
                    </PrimaryButton>
                  )}
                </div>
              </div>
            );
          })
        )}
      </SectionCard>
    </div>
  );

  /* ------------------------------------------------------------------ */
  /* Customization                                                      */
  /* ------------------------------------------------------------------ */
  const renderCustomization = () => (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Customization"
        description="Create monitoring and evaluation forms, add custom fields, configure review workflows, and customize dashboard cards without code."
        icon={Settings}
      />
      <MEALCustomizer />
    </div>
  );

  return (
    <div className="meal-workspace text-foreground space-y-5">
      <PageHeader
        title="MEAL — Monitoring, Evaluation, Accountability & Learning"
        description="MEAL department dashboard: planning, monitoring, evaluation, learning, and reporting."
        icon={Target}
        actions={
          isMEALLead && (
            <SecondaryButton onClick={() => setActiveTab("customization")}>
              <Settings className="w-3.5 h-3.5" /> Customize Dashboard
            </SecondaryButton>
          )
        }
      />

      <SubTabs
        tabs={tabs}
        active={activeTab}
        onChange={(id: string) => setActiveTab(id as MEALTab)}
      />

      {activeTab === "overview" && renderOverview()}
      {activeTab === "planning" && renderPlanning()}
      {activeTab === "monitoring" && renderMonitoring()}
      {activeTab === "evaluation" && renderEvaluation()}
      {activeTab === "learning" && renderLearning()}
      {activeTab === "reports" && renderReports()}
      {activeTab === "customization" && renderCustomization()}
    </div>
  );
}

export default MEALModule;
