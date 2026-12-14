import React, { useState, useCallback } from "react";
import { useIMS } from "../ims-context";
import type { HRForm, HRFormQuestion } from "../ims-types";
import {
  Plus,
  Text,
  List,
  CheckCircle2,
  Calendar,
  Upload,
  Trash2,
  Copy,
  Send,
  Settings,
  MessageCircle,
  Eye,
  ChevronUp,
  ChevronDown,
  FileText,
  Ban,
  Info,
  Download,
} from "lucide-react";
import {
  PageHeader,
  SectionCard,
  StatusBadge,
  EmptyState,
  InfoCallout,
  RefChip,
  Field,
  PrimaryButton,
  SecondaryButton,
  SubTabs,
} from "./ui-primitives";
import { toast } from "sonner";

type BuilderTab = "questions" | "responses" | "settings";

const QUESTION_TYPE_LABELS: Record<HRFormQuestion["type"], string> = {
  short_answer: "Short Answer",
  paragraph: "Paragraph",
  multiple_choice: "Multiple Choice",
  checkboxes: "Checkboxes",
  dropdown: "Dropdown",
  date: "Date",
  file_upload: "File Upload",
};

const QUESTION_TYPE_ICONS: Record<
  HRFormQuestion["type"],
  React.ComponentType<{ className?: string }>
> = {
  short_answer: Text,
  paragraph: List,
  multiple_choice: CheckCircle2,
  checkboxes: CheckCircle2,
  dropdown: ChevronDown,
  date: Calendar,
  file_upload: Upload,
};

const INPUT_TYPES: HRFormQuestion["type"][] = [
  "short_answer",
  "paragraph",
  "multiple_choice",
  "checkboxes",
  "dropdown",
  "date",
  "file_upload",
];

export function MEALCustomizer() {
  const {
    currentUser,
    state,
    createHRForm,
    updateHRForm,
    publishHRForm,
    closeHRForm,
    deleteHRForm,
    submitHRFormResponse,
  } = useIMS();

  const [activeTab, setActiveTab] = useState<BuilderTab>("questions");
  const [editMode, setEditMode] = useState<"new" | "edit" | null>(null);
  const [editFormId, setEditFormId] = useState<string | null>(null);
  const [viewFormId, setViewFormId] = useState<string | null>(null);
  const [viewResponseId, setViewResponseId] = useState<string | null>(null);

  const isMEALStaff =
    currentUser.role === "system_admin" ||
    currentUser.role === "coo" ||
    String(currentUser.role) === "meal_lead" ||
    currentUser.mealDesignation === "lead" ||
    currentUser.mealDesignation === "monitor" ||
    currentUser.mealDesignation === "collector" ||
    currentUser.mealDesignation === "reviewer";

  const mealForms = state.hrForms.filter((f) => f.module === "meal");
  const draftForms = mealForms.filter((f) => f.status === "Draft");
  const publishedForms = mealForms.filter((f) => f.status === "Published");
  const closedForms = mealForms.filter((f) => f.status === "Closed");

  const formEditorForm = useCallback(
    (form?: HRForm) => ({
      title: form?.title ?? "",
      description: form?.description ?? "",
      questions: form?.questions ?? [],
      confirmationMessage: form?.confirmationMessage ?? "Thank you for submitting this MEAL form.",
      allowMultipleResponses: form?.allowMultipleResponses ?? false,
    }),
    [],
  );

  const [editor, setEditor] = useState(formEditorForm());

  const addQuestion = (type: HRFormQuestion["type"]) => {
    const newQuestion: HRFormQuestion = {
      id: `q-${Date.now()}`,
      type,
      title: QUESTION_TYPE_LABELS[type],
      required: false,
      ...(type === "multiple_choice" || type === "checkboxes" || type === "dropdown"
        ? { options: ["Option 1", "Option 2"] }
        : {}),
    };
    setEditor((prev) => ({ ...prev, questions: [...prev.questions, newQuestion] }));
  };

  const updateQuestion = (qId: string, updates: Partial<HRFormQuestion>) => {
    setEditor((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === qId ? { ...q, ...updates } : q)),
    }));
  };

  const deleteQuestion = (qId: string) => {
    setEditor((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== qId),
    }));
  };

  const duplicateQuestion = (qId: string) => {
    setEditor((prev) => {
      const idx = prev.questions.findIndex((q) => q.id === qId);
      if (idx < 0) return prev;
      const original = prev.questions[idx];
      if (!original) return prev;
      const copy = {
        ...original,
        id: `q-${Date.now()}`,
        title: `${original.title} (Copy)`,
      };
      return {
        ...prev,
        questions: [...prev.questions.slice(0, idx + 1), copy, ...prev.questions.slice(idx + 1)],
      };
    });
  };

  const moveQuestion = (qId: string, direction: "up" | "down") => {
    setEditor((prev) => {
      const idx = prev.questions.findIndex((q) => q.id === qId);
      if (idx < 0) return prev;
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.questions.length) return prev;
      const arr = [...prev.questions];
      const current = arr[idx]!;
      const targetItem = arr[target]!;
      if (!current || !targetItem) return prev;
      arr[idx] = targetItem;
      arr[target] = current;
      return { ...prev, questions: arr };
    });
  };

  const addOption = (qId: string) => {
    setEditor((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === qId && q.options
          ? { ...q, options: [...q.options, `Option ${q.options.length + 1}`] }
          : q,
      ),
    }));
  };

  const removeOption = (qId: string, optIdx: number) => {
    setEditor((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === qId && q.options ? { ...q, options: q.options.filter((_, i) => i !== optIdx) } : q,
      ),
    }));
  };

  const saveDraft = () => {
    if (!editor.title.trim()) {
      document.getElementById("meal-form-title")?.focus();
      toast.error("Please give your form a title.");
      return;
    }
    if (editor.questions.length === 0) {
      toast.error("Please add at least one question.");
      return;
    }
    if (editMode === "new" || editMode === null) {
      createHRForm({
        module: "meal",
        title: editor.title,
        description: editor.description,
        questions: editor.questions,
        confirmationMessage: editor.confirmationMessage,
        allowMultipleResponses: editor.allowMultipleResponses,
      });
    } else if (editMode === "edit" && editFormId) {
      updateHRForm(editFormId, {
        title: editor.title,
        description: editor.description,
        questions: editor.questions,
        confirmationMessage: editor.confirmationMessage,
        allowMultipleResponses: editor.allowMultipleResponses,
      });
    }
    setEditMode(null);
    setEditFormId(null);
    setEditor(formEditorForm());
    toast.success("MEAL form saved.");
  };

  const startNewForm = () => {
    setEditMode("new");
    setEditFormId(null);
    setEditor(formEditorForm());
    setActiveTab("questions");
  };

  const startEditForm = (formId: string) => {
    const form = mealForms.find((f) => f.id === formId);
    if (!form || form.status !== "Draft") return;
    setEditMode("edit");
    setEditFormId(formId);
    setEditor(formEditorForm(form));
    setActiveTab("questions");
  };

  const responsesForForm = (formId: string) =>
    state.hrFormResponses
      .filter((r) => r.formId === formId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  /* ------------------------------------------------------------------ */
  /* Render: Form Editor                                                */
  /* ------------------------------------------------------------------ */

  if (editMode === "new" || editMode === "edit") {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <PageHeader
          title={editMode === "new" ? "Create MEAL Form" : "Edit MEAL Form"}
          description="Build a custom MEAL monitoring or evaluation form without code. Add questions, configure settings, then publish."
          icon={Send}
          actions={
            <div className="flex gap-2">
              <SecondaryButton onClick={() => setEditMode(null)}>Cancel</SecondaryButton>
              <PrimaryButton onClick={saveDraft}>
                {editMode === "edit" ? "Update Draft" : "Save Draft"}
              </PrimaryButton>
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Question builder */}
          <div className="lg:col-span-8 space-y-4">
            <SectionCard title="Form details" bodyClassName="space-y-3">
              <label className="block text-sm font-medium">
                Form title *
                <input
                  id="meal-form-title"
                  autoFocus
                  required
                  className="block w-full rounded-lg border bg-background p-3 mt-1"
                  value={editor.title}
                  onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                />
              </label>
              <label className="block text-sm font-medium">
                Description
                <textarea
                  className="block w-full rounded-lg border bg-background p-3 mt-1"
                  value={editor.description}
                  onChange={(e) => setEditor({ ...editor, description: e.target.value })}
                />
              </label>
            </SectionCard>
            <SectionCard
              title="Questions"
              description={`Add and arrange form questions (${editor.questions.length})`}
              icon={List}
              actions={
                <div className="flex flex-wrap gap-2">
                  {INPUT_TYPES.map((t) => {
                    const Icon = QUESTION_TYPE_ICONS[t];
                    return (
                      <SecondaryButton
                        key={t}
                        size="sm"
                        onClick={() => addQuestion(t)}
                        title={QUESTION_TYPE_LABELS[t]}
                      >
                        <Icon className="w-3 h-3" />
                      </SecondaryButton>
                    );
                  })}
                </div>
              }
              bodyClassName="space-y-3"
            >
              {editor.questions.length === 0 ? (
                <EmptyState
                  message="No questions yet."
                  hint="Click a question type above to add your first question."
                />
              ) : (
                editor.questions.map((q) => {
                  const QIcon = QUESTION_TYPE_ICONS[q.type];
                  return (
                    <div
                      key={q.id}
                      className="border border-border rounded-xl p-3 bg-card space-y-2 relative"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <QIcon className="w-4 h-4 text-muted-foreground" />
                          <span className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">
                            {QUESTION_TYPE_LABELS[q.type]}
                          </span>
                          {q.required && (
                            <span className="text-destructive text-[10px] font-bold">*</span>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => moveQuestion(q.id, "up")}
                            className="p-1 text-muted-foreground hover:text-foreground"
                            title="Move up"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => moveQuestion(q.id, "down")}
                            className="p-1 text-muted-foreground hover:text-foreground"
                            title="Move down"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => duplicateQuestion(q.id)}
                            className="p-1 text-muted-foreground hover:text-foreground"
                            title="Duplicate"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => deleteQuestion(q.id)}
                            className="p-1 text-destructive hover:bg-destructive/10"
                            title="Delete"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <Field label="Question Title" required>
                        <input
                          value={q.title}
                          onChange={(e) => updateQuestion(q.id, { title: e.target.value })}
                          className="w-full text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring"
                          placeholder="e.g. Indicator target value"
                        />
                      </Field>

                      {q.description && (
                        <Field label="Description (optional)">
                          <textarea
                            value={q.description}
                            onChange={(e) => updateQuestion(q.id, { description: e.target.value })}
                            rows={2}
                            className="w-full text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring"
                          />
                        </Field>
                      )}

                      <div className="flex items-center gap-3 pt-2 border-t border-border">
                        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={q.required}
                            onChange={() => updateQuestion(q.id, { required: !q.required })}
                            className="rounded border-input text-primary"
                          />
                          Required question
                        </label>
                      </div>

                      {(q.type === "multiple_choice" ||
                        q.type === "checkboxes" ||
                        q.type === "dropdown") &&
                        q.options && (
                          <div className="space-y-2 pt-2 border-t border-border">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-foreground">Options</span>
                              <SecondaryButton
                                size="sm"
                                onClick={() => addOption(q.id)}
                                className="text-[10px] px-2 py-1"
                              >
                                <Plus className="w-3 h-3" /> Add
                              </SecondaryButton>
                            </div>
                            {q.options.map((opt, i) => (
                              <div key={i} className="flex items-center gap-2">
                                <input
                                  value={opt}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      options: q.options!.map((o, idx) =>
                                        idx === i ? e.target.value : o,
                                      ),
                                    })
                                  }
                                  className="flex-1 text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring"
                                />
                                <button
                                  onClick={() => removeOption(q.id, i)}
                                  className="p-1 text-destructive hover:bg-destructive/10"
                                  disabled={(q.options?.length ?? 0) <= 1}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })
              )}
            </SectionCard>

            <InfoCallout tone="info" icon={Info}>
              Drag is not implemented — use the up/down arrows to reorder questions. Required
              questions are marked with an asterisk (*).
            </InfoCallout>
          </div>

          {/* Right: Live preview */}
          <div className="lg:col-span-4 space-y-4">
            <SectionCard title="Live Preview" icon={Eye} bodyClassName="space-y-4">
              <div className="border border-border rounded-xl p-4 bg-background/50 max-h-[60vh] overflow-y-auto space-y-4">
                <div className="font-bold text-lg text-foreground mb-2">{editor.title}</div>
                {editor.description && (
                  <div className="text-muted-foreground text-sm mb-4">{editor.description}</div>
                )}
                {editor.questions.map((q, i) => (
                  <div key={q.id} className="space-y-2">
                    <div className="flex items-start gap-2">
                      <span className="font-mono font-bold text-[12px] text-primary">{i + 1}.</span>
                      <div className="font-medium text-foreground">{q.title}</div>
                      {q.required && (
                        <span className="text-destructive text-[11px] font-bold ml-1">*</span>
                      )}
                    </div>
                    {q.description && (
                      <div className="text-xs text-muted-foreground">{q.description}</div>
                    )}
                    {(q.type === "multiple_choice" ||
                      q.type === "checkboxes" ||
                      q.type === "dropdown") &&
                      q.options && (
                        <div className="space-y-1 ml-6">
                          {q.options.map((opt, oi) => (
                            <div key={oi} className="flex items-center gap-2">
                              <input
                                type={q.type === "checkboxes" ? "checkbox" : "radio"}
                                className="rounded border-input text-primary"
                              />
                              <span className="text-sm text-foreground">{opt}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    {q.type === "short_answer" || q.type === "paragraph" ? (
                      <textarea
                        rows={q.type === "paragraph" ? 4 : 2}
                        className="w-full text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring"
                        placeholder="Type your answer..."
                        disabled
                      />
                    ) : q.type === "date" ? (
                      <input
                        type="date"
                        className="w-full text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring"
                        disabled
                      />
                    ) : q.type === "file_upload" ? (
                      <div className="border-2 border-dashed border-border rounded-lg p-4 flex items-center gap-2 text-center">
                        <Upload className="w-5 h-5 text-muted-foreground" />
                        <div className="text-xs text-muted-foreground">Upload a file</div>
                      </div>
                    ) : null}
                  </div>
                ))}
                <div className="pt-4 border-t border-border text-muted-foreground text-sm text-center">
                  {editor.confirmationMessage || "Thank you for submitting this MEAL form."}
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Form Status" icon={Settings} bodyClassName="space-y-3">
              <Field label="Confirmation Message">
                <textarea
                  value={editor.confirmationMessage}
                  onChange={(e) => setEditor({ ...editor, confirmationMessage: e.target.value })}
                  rows={3}
                  className="w-full text-xs p-2 rounded border border-input bg-background focus:ring-1 focus:ring-ring"
                  placeholder="Message shown after submission..."
                />
              </Field>
              <Field label="Allow Multiple Responses">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editor.allowMultipleResponses}
                    onChange={(e) =>
                      setEditor({ ...editor, allowMultipleResponses: e.target.checked })
                    }
                    className="rounded border-input text-primary"
                  />
                  <span className="text-[13px] text-foreground">
                    Allow staff to submit more than once
                  </span>
                </div>
              </Field>
            </SectionCard>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /* Render: Form Management Dashboard                                  */
  /* ------------------------------------------------------------------ */

  const allResponses = state.hrFormResponses
    .filter((r) => mealForms.some((f) => f.id === r.formId))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return (
    <div className="space-y-5">
      <PageHeader
        title="MEAL Form Builder"
        description="Create, customise, and publish MEAL monitoring and evaluation forms without code."
        icon={Send}
        actions={
          isMEALStaff ? (
            <PrimaryButton onClick={startNewForm} icon={<Plus className="w-4 h-4" />}>
              Create Form
            </PrimaryButton>
          ) : null
        }
      />

      {isMEALStaff ? (
        <SubTabs
          tabs={[
            { id: "questions", label: "Questions" },
            { id: "responses", label: "Responses" },
            { id: "settings", label: "Settings" },
          ]}
          active={activeTab}
          onChange={(id) => setActiveTab(id as BuilderTab)}
        />
      ) : null}

      {activeTab === "questions" && (
        <div className="space-y-5">
          {/* Draft forms */}
          <SectionCard
            title="Draft MEAL Forms"
            description={`${draftForms.length} form(s) ready to be edited or published`}
            icon={FileText}
          >
            {draftForms.length === 0 ? (
              <EmptyState
                message="No draft MEAL forms."
                hint="Create your first form to get started."
              />
            ) : (
              <div className="space-y-2">
                {draftForms.map((form) => (
                  <div
                    key={form.id}
                    className="p-3 rounded-lg border border-border bg-card hover:bg-muted/50 cursor-pointer group transition-colors"
                    onClick={() => startEditForm(form.id)}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <RefChip>{form.reference}</RefChip>
                        <StatusBadge status="Draft" />
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {form.questions.length} questions
                      </div>
                    </div>
                    <div className="font-semibold text-foreground text-sm">{form.title}</div>
                    {form.description && (
                      <div className="text-xs text-muted-foreground mt-1">{form.description}</div>
                    )}
                    <div className="flex items-center justify-between mt-2 text-[11px] text-muted-foreground">
                      <span>Created by {form.createdByName}</span>
                      <span className="flex items-center gap-1">
                        <span>Draft • </span>
                        <span className="font-medium">Edit & Publish</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Published forms */}
          <SectionCard
            title="Published MEAL Forms"
            description={`${publishedForms.length} form(s) open for staff submissions`}
            icon={CheckCircle2}
          >
            {publishedForms.length === 0 ? (
              <EmptyState
                message="No published MEAL forms."
                hint="Publish a draft form to collect responses."
              />
            ) : (
              <div className="space-y-2">
                {publishedForms.map((form) => {
                  const responses = responsesForForm(form.id);
                  return (
                    <div
                      key={form.id}
                      className="p-3 rounded-lg border border-border bg-card hover:bg-muted/50 cursor-pointer group transition-colors"
                      onClick={() => {
                        setViewFormId(form.id);
                        setActiveTab("responses");
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <RefChip>{form.reference}</RefChip>
                          <StatusBadge status="Published" />
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {responses.length} response(s)
                        </div>
                      </div>
                      <div className="font-semibold text-foreground text-sm">{form.title}</div>
                      {form.description && (
                        <div className="text-xs text-muted-foreground mt-1">{form.description}</div>
                      )}
                      <div className="flex items-center justify-between mt-2 text-[11px] text-muted-foreground">
                        <span>
                          Published{" "}
                          {new Date(form.publishedAt ?? form.createdAt).toLocaleDateString()}
                        </span>
                        <span className="flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 className="w-3 h-3" /> Open for submissions
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          {/* Closed forms */}
          <SectionCard
            title="Closed MEAL Forms"
            description={`${closedForms.length} form(s) no longer accepting submissions`}
            icon={Ban}
          >
            {closedForms.length === 0 ? (
              <EmptyState message="No closed forms." />
            ) : (
              <div className="space-y-2">
                {closedForms.map((form) => (
                  <div
                    key={form.id}
                    className="p-3 rounded-lg border border-border bg-muted/50 text-muted-foreground text-sm"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <RefChip>{form.reference}</RefChip>
                      <StatusBadge status="Closed" />
                    </div>
                    <div className="font-medium">{form.title}</div>
                    <div className="text-xs mt-1">
                      Closed {new Date(form.closedAt ?? form.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {activeTab === "responses" && (
        <div className="space-y-5">
          {viewFormId ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setViewFormId(null)}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <ChevronUp className="w-3 h-3" /> Back to forms
                </button>
                <div className="flex items-center gap-2">
                  <PrimaryButton
                    onClick={() => {
                      const form = mealForms.find((f) => f.id === viewFormId!);
                      if (form) {
                        const resp = responsesForForm(form.id);
                        const csv = [
                          [
                            "Employee ID",
                            "Employee Name",
                            "Submitted At",
                            ...form.questions.map((q) => q.title),
                          ],
                          ...resp.map((r) => [
                            r.employeeId,
                            r.employeeName,
                            r.submittedAt,
                            ...form.questions.map((q) => JSON.stringify(r.answers[q.id] ?? "")),
                          ]),
                        ]
                          .map((row) =>
                            row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","),
                          )
                          .join("\n");
                        const blob = new Blob([csv], { type: "text/csv" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `meal-form-${form.reference}-responses.csv`;
                        a.click();
                        URL.revokeObjectURL(url);
                        toast.success(`Exported ${resp.length} response(s) to CSV.`);
                      }
                    }}
                    icon={<Download className="w-3 h-3" />}
                  >
                    Export CSV
                  </PrimaryButton>
                </div>
              </div>

              <SectionCard title="Form Responses" icon={MessageCircle} bodyClassName="space-y-3">
                {(() => {
                  const form = mealForms.find((f) => f.id === viewFormId!);
                  const responses = responsesForForm(viewFormId);
                  if (!form) return <EmptyState message="Form not found." />;
                  if (responses.length === 0) {
                    return (
                      <EmptyState
                        message="No responses yet."
                        hint="Responses will appear here when staff submit this form."
                      />
                    );
                  }
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted text-muted-foreground uppercase text-[10px]">
                          <tr>
                            <th className="p-3">Employee</th>
                            <th className="p-3">Submitted</th>
                            {form.questions.map((q) => (
                              <th key={q.id} className="p-3 max-w-[120px] truncate">
                                {q.title}
                              </th>
                            ))}
                            <th className="p-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {responses.map((r) => (
                            <tr key={r.id} className="hover:bg-muted/30 group">
                              <td className="p-3">
                                <div className="font-semibold text-foreground">
                                  {r.employeeName}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {r.employeeId}
                                </div>
                              </td>
                              <td className="p-3 font-mono text-muted-foreground">
                                {r.submittedAt}
                              </td>
                              {form.questions.map((q) => (
                                <td key={q.id} className="p-3 max-w-[120px] truncate">
                                  <span className="text-foreground">
                                    {Array.isArray(r.answers[q.id])
                                      ? (r.answers[q.id] as string[]).join(", ")
                                      : (r.answers[q.id] ?? "—")}
                                  </span>
                                </td>
                              ))}
                              <td className="p-3 text-right">
                                <button
                                  onClick={() => {
                                    setViewResponseId(r.id);
                                  }}
                                  className="text-xs text-primary hover:underline"
                                  title="View details"
                                >
                                  <Eye className="w-3 h-3" /> View
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </SectionCard>

              {viewResponseId && (
                <SectionCard title="Response Details" icon={Eye} bodyClassName="space-y-4">
                  {(() => {
                    const response = state.hrFormResponses.find((r) => r.id === viewResponseId);
                    const formForResp = mealForms.find((f) => f.id === viewFormId!);
                    if (!response || !formForResp) return null;
                    return (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <RefChip>{formForResp.reference}</RefChip>
                            <span className="text-xs font-medium text-foreground">
                              {response.employeeName}
                            </span>
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">
                            {response.submittedAt}
                          </div>
                        </div>
                        <div className="space-y-2">
                          {formForResp.questions.map((q) => {
                            const QIcon = QUESTION_TYPE_ICONS[q.type];
                            return (
                              <div
                                key={q.id}
                                className="p-3 rounded-lg border border-border bg-card"
                              >
                                <div className="flex items-center gap-2 mb-1">
                                  <QIcon className="w-3 h-3 text-muted-foreground" />
                                  <span className="text-sm font-semibold text-foreground">
                                    {q.title}
                                  </span>
                                  {q.required && (
                                    <span className="text-destructive text-[10px] font-bold">
                                      *
                                    </span>
                                  )}
                                </div>
                                <div className="text-sm text-foreground">
                                  {Array.isArray(response.answers[q.id])
                                    ? (response.answers[q.id] as string[]).join(", ")
                                    : (response.answers[q.id] ?? "—")}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </SectionCard>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <SectionCard
                title="All Form Responses"
                description="Responses across all published MEAL forms"
                icon={MessageCircle}
              >
                {allResponses.length === 0 ? (
                  <EmptyState message="No responses across all forms." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted text-muted-foreground uppercase text-[10px]">
                        <tr>
                          <th className="p-3">Form</th>
                          <th className="p-3">Employee</th>
                          <th className="p-3">Submitted</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {allResponses.map((r) => {
                          const form = mealForms.find((f) => f.id === r.formId);
                          return (
                            <tr key={r.id} className="hover:bg-muted/30 group">
                              <td className="p-3">
                                <div className="font-semibold text-foreground">
                                  {form?.title ?? "Unknown Form"}
                                </div>
                                <div className="text-[10px] text-muted-foreground font-mono">
                                  {form?.reference ?? "—"}
                                </div>
                              </td>
                              <td className="p-3 font-medium">{r.employeeName}</td>
                              <td className="p-3 font-mono text-muted-foreground">
                                {r.submittedAt}
                              </td>
                              <td className="p-3 text-right">
                                <button
                                  onClick={() => {
                                    setViewFormId(r.formId);
                                    setViewResponseId(r.id);
                                  }}
                                  className="text-xs text-primary hover:underline"
                                  title="View details"
                                >
                                  <Eye className="w-3 h-3" /> View
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </div>
          )}
        </div>
      )}

      {activeTab === "settings" && (
        <div className="space-y-5">
          <SectionCard
            title="MEAL Form Builder Settings"
            description="Configure how MEAL forms appear and who can submit them"
            icon={Settings}
          >
            <div className="space-y-4">
              <div className="p-4 rounded-lg border border-border bg-muted/30">
                <h4 className="font-semibold text-foreground mb-3">Form Access & Routing</h4>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="allowAllStaff"
                      className="mt-1 rounded border-input text-primary"
                    />
                    <label
                      htmlFor="allowAllStaff"
                      className="text-sm text-foreground cursor-pointer"
                    >
                      All staff can respond to published MEAL forms
                    </label>
                  </div>
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="routeOnSubmit"
                      className="mt-1 rounded border-input text-primary"
                    />
                    <label
                      htmlFor="routeOnSubmit"
                      className="text-sm text-foreground cursor-pointer"
                    >
                      Auto-route submissions to configured MEAL reviewer
                    </label>
                  </div>
                  <Field label="Approver Role (when auto-routing)">
                    <select className="w-full text-xs p-2 rounded border border-input bg-background">
                      <option value="">None</option>
                      <option value="hr_admin">HR Administrator</option>
                      <option value="coo">COO</option>
                      <option value="executive_director">Executive Director</option>
                      <option value="system_admin">System Admin</option>
                    </select>
                  </Field>
                </div>
              </div>

              <InfoCallout tone="info" icon={Info}>
                Form customisation operates within existing EMIS permissions. Publishing a form does
                not grant new system permissions or bypass authorised approval processes. Only MEAL
                personnel with appropriate permissions may customise and publish MEAL forms.
              </InfoCallout>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}

export default MEALCustomizer;
