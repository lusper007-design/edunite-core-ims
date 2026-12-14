import { useTaskRecipients } from "../../useTaskRecipients";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Send, Plus, Trash2, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import {
  SectionCard,
  Field,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  RefChip,
  StatusBadge,
} from "../../ui-primitives";
import {
  insertRow,
  updateRow,
  fmtDate,
  type MealProgrammeData,
  type MealFormQuestion,
} from "../MealProgrammeData";
import { inputCls, nextRef, DataTable, type AfterFn } from "../MealProgrammeShared";
import { MealDataCollectorForm } from "./MealDataCollectorForm";
import { MealEvidenceActions } from "./MealEvidenceActions";

export function MealDataCollection({ data, after }: { data: MealProgrammeData; after: AfterFn }) {
  const [questions, setQuestions] = useState<MealFormQuestion[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [staffChoices, setStaffChoices] = useState<{ staff_id: string; full_name: string }[]>([]);
  const eligible = useTaskRecipients();
  const [assignedIds, setAssignedIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: staff, error } = await supabase
        .from("emis_staff")
        .select("staff_id,full_name,position")
        .eq("status", "active")
        .order("full_name");
      if (active && !error) setStaffChoices(staff ?? []);
    })();
    return () => {
      active = false;
    };
  }, []);

  const addQ = (type: MealFormQuestion["type"]) =>
    setQuestions((p) => [
      ...p,
      {
        id: `q-${Date.now()}`,
        type,
        title: "",
        required: false,
        ...(type === "select" ? { options: [] } : {}),
      },
    ]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Data collection forms"
        description={`${data.dataForms.length} forms · ${data.dataResponses.length} responses`}
        icon={ClipboardList}
        actions={
          <PrimaryButton size="sm" onClick={() => setShowForm((s) => !s)}>
            <Plus className="w-4 h-4" /> New form
          </PrimaryButton>
        }
      >
        {data.dataForms.length === 0 ? (
          <EmptyState message="No data collection forms yet." hint="Create a configurable form." />
        ) : (
          <DataTable
            empty="No forms."
            headers={["Reference", "Title", "Questions", "Status", "Responses"]}
            rows={data.dataForms.map((f) => [
              <RefChip>{f.reference}</RefChip>,
              <span className="font-medium text-foreground">{f.title}</span>,
              <span>{f.questions.length}</span>,
              <StatusBadge status={f.status} />,
              <span className="flex gap-2 items-center">
                {data.dataResponses.filter((r) => r.form_id === f.id).length}
                {f.status === "draft" && (
                  <SecondaryButton
                    size="sm"
                    onClick={async () =>
                      after(
                        await updateRow("meal_data_forms", f.id, { status: "approved" }),
                        "Form published.",
                      )
                    }
                  >
                    Publish
                  </SecondaryButton>
                )}
              </span>,
            ])}
          />
        )}
      </SectionCard>

      {showForm && (
        <SectionCard title="Create data collection form" icon={Plus} bodyClassName="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.target as HTMLFormElement);
              const title = fd.get("title") as string;
              if (
                !title ||
                questions.length === 0 ||
                questions.some(
                  (q) => !q.title.trim() || (q.type === "select" && !(q.options ?? []).length),
                )
              ) {
                toast.error("Complete the form title, questions and answer choices.");
                return;
              }
              if (assignedIds.some((id) => !eligible({ staff_id: id }))) {
                toast.error("Review the selected collectors before saving.");
                return;
              }
              const result = await insertRow("meal_data_forms", {
                reference: nextRef("MEAL-FORM"),
                title,
                description: (fd.get("description") as string) || null,
                questions: questions as unknown as Record<string, unknown>,
                assigned_collector_ids: assignedIds,
                status: "draft",
              });
              await after(result, "Data collection form created.");
              if (result.error) return;
              setAssignedIds([]);
              setQuestions([]);
              setShowForm(false);
              (e.target as HTMLFormElement).reset();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Form title" required>
                <input name="title" className={inputCls} required />
              </Field>
              <Field label="Description">
                <input name="description" className={inputCls} />
              </Field>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-sm font-semibold text-foreground">Questions</span>
                <div className="flex gap-1 flex-wrap">
                  {(
                    [
                      "short_answer",
                      "paragraph",
                      "number",
                      "date",
                      "select",
                      "file_upload",
                    ] as const
                  ).map((t) => (
                    <SecondaryButton
                      key={t}
                      type="button"
                      size="sm"
                      onClick={() => addQ(t)}
                      title={t}
                    >
                      <Plus className="w-3 h-3" /> {t.replace("_", " ")}
                    </SecondaryButton>
                  ))}
                </div>
              </div>
              {questions.length === 0 && (
                <p className="text-xs text-muted-foreground">Add at least one question.</p>
              )}
              {questions.map((q, i) => (
                <div
                  key={q.id}
                  className="border border-border rounded-lg p-3 space-y-2 bg-background"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase text-muted-foreground">
                      {i + 1}. {q.type.replace("_", " ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuestions((p) => p.filter((x) => x.id !== q.id))}
                      className="p-1 text-destructive hover:bg-destructive/10 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    value={q.title}
                    onChange={(e) =>
                      setQuestions((p) =>
                        p.map((x) => (x.id === q.id ? { ...x, title: e.target.value } : x)),
                      )
                    }
                    className={inputCls}
                    placeholder="Question text"
                  />
                  {q.type === "select" && (
                    <textarea
                      className={inputCls}
                      rows={2}
                      placeholder="One choice per line"
                      value={(q.options ?? []).join("\n")}
                      onChange={(e) =>
                        setQuestions((p) =>
                          p.map((item) =>
                            item.id === q.id
                              ? {
                                  ...item,
                                  options: e.target.value
                                    .split("\n")
                                    .map((x) => x.trim())
                                    .filter(Boolean),
                                }
                              : item,
                          ),
                        )
                      }
                    />
                  )}
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={!!q.required}
                      onChange={() =>
                        setQuestions((p) =>
                          p.map((x) => (x.id === q.id ? { ...x, required: !x.required } : x)),
                        )
                      }
                    />
                    Required
                  </label>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Assigned collectors (optional)</p>
              <p className="text-xs text-muted-foreground">
                Leave empty to permit authorized MEAL staff.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-40 overflow-y-auto">
                {staffChoices.filter(eligible).map((staff) => (
                  <label key={staff.staff_id} className="flex gap-2 text-xs items-center">
                    <input
                      type="checkbox"
                      checked={assignedIds.includes(staff.staff_id)}
                      onChange={() =>
                        setAssignedIds((ids) =>
                          ids.includes(staff.staff_id)
                            ? ids.filter((id) => id !== staff.staff_id)
                            : [...ids, staff.staff_id],
                        )
                      }
                    />
                    {staff.full_name}
                  </label>
                ))}
              </div>
            </div>
            <PrimaryButton type="submit">
              <Send className="w-4 h-4" /> Save form
            </PrimaryButton>
          </form>
        </SectionCard>
      )}

      <MealDataCollectorForm data={data} after={after} />

      <SectionCard title="Submitted field data" icon={ClipboardList}>
        {data.dataResponses.length === 0 ? (
          <EmptyState message="No submitted data yet." hint="Responses appear here for review." />
        ) : (
          <DataTable
            empty="No responses."
            headers={["Form", "Collector", "Collected", "Status", ""]}
            rows={data.dataResponses.map((r) => [
              <RefChip>{r.form_reference ?? "—"}</RefChip>,
              <details>
                <summary className="cursor-pointer">{r.collector_name ?? "—"}</summary>
                <pre className="text-xs whitespace-pre-wrap">
                  {JSON.stringify(r.responses, null, 2)}
                </pre>
                <MealEvidenceActions responseId={r.id} evidence={r.evidence ?? []} />
              </details>,
              <span className="text-muted-foreground">{fmtDate(r.collection_date)}</span>,
              <StatusBadge status={r.review_status} />,
              r.review_status === "submitted" ? (
                <SecondaryButton
                  size="sm"
                  onClick={async () =>
                    after(
                      await updateRow("meal_data_responses", r.id, { review_status: "approved" }),
                      "Response approved.",
                    )
                  }
                >
                  Approve
                </SecondaryButton>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
            ])}
          />
        )}
      </SectionCard>
    </div>
  );
}
