/**
 * Submit real responses to approved MEAL forms. Files use private Supabase
 * Storage; the authoritative answers reside in meal_data_responses.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  Field,
  EmptyState,
} from "../../ui-primitives";
import {
  insertRow,
  todayISO,
  type MealProgrammeData,
  type MealDataForm,
} from "../MealProgrammeData";
import { inputCls, type AfterFn } from "../MealProgrammeShared";

interface EvidenceItem {
  name: string;
  storagePath: string;
  questionId: string;
}

export function MealDataCollectorForm({
  data,
  after,
}: {
  data: MealProgrammeData;
  after: AfterFn;
}) {
  const [staffId, setStaffId] = useState<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState<string | null>(null);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MealDataForm | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [collectionDate, setCollectionDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) throw new Error("Sign in to submit field data.");
      const { data: binding, error: bindingError } = await supabase
        .from("emis_staff_auth_bindings")
        .select("staff_id")
        .eq("auth_user_id", auth.user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (bindingError) throw bindingError;
      if (!binding?.staff_id) throw new Error("No active EMIS staff assignment was found.");
      const { data: staff, error: staffError } = await supabase
        .from("emis_staff")
        .select("full_name")
        .eq("staff_id", binding.staff_id)
        .eq("status", "active")
        .maybeSingle();
      if (staffError) throw staffError;
      if (!staff) throw new Error("Your EMIS staff account is not active.");
      if (alive) {
        setStaffId(binding.staff_id);
        setAuthUserId(auth.user.id);
        setStaffName(staff.full_name);
      }
    })().catch((err: unknown) => {
      if (alive)
        setIdentityError(err instanceof Error ? err.message : "Staff verification failed.");
    });
    return () => {
      alive = false;
    };
  }, []);

  const available = useMemo(
    () =>
      data.dataForms.filter(
        (form) =>
          form.status === "approved" &&
          !!staffId &&
          (!form.assigned_collector_ids?.length || form.assigned_collector_ids.includes(staffId)),
      ),
    [data.dataForms, staffId],
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !staffId || !authUserId || busy) return;
    for (const q of selected.questions) {
      const present = q.type === "file_upload" ? !!files[q.id] : !!answers[q.id]?.trim();
      if (q.required && !present) {
        toast.error("Required question: " + q.title);
        return;
      }
    }
    setBusy(true);
    try {
      const evidence: EvidenceItem[] = [];
      for (const q of selected.questions) {
        const file = files[q.id];
        if (q.type !== "file_upload" || !file) continue;
        if (file.size > 10 * 1024 * 1024) throw Error("Attachment must be 10 MB or smaller.");
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = authUserId + "/meal/field-responses/" + crypto.randomUUID() + "-" + safeName;
        const { error } = await supabase.storage.from("emis-attachments").upload(path, file, {
          contentType: file.type || "application/octet-stream",
          upsert: false,
        });
        if (error) throw error;
        evidence.push({ name: file.name, storagePath: path, questionId: q.id });
      }
      const result = await insertRow("meal_data_responses", {
        form_id: selected.id,
        form_reference: selected.reference,
        collector_staff_id: staffId,
        collector_name: staffName,
        collection_date: collectionDate,
        responses: answers,
        evidence,
        review_status: "submitted",
      });
      if (result.error) throw Error(result.error);
      setSelected(null);
      setAnswers({});
      setFiles({});
      await after({ error: null }, "Field response submitted for review.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to submit the field response.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard title="Complete a published data-collection form">
      {identityError && <p className="text-sm text-destructive">{identityError}</p>}
      {!staffId && !identityError && (
        <p className="text-sm text-muted-foreground">Verifying your staff assignment...</p>
      )}
      {!selected ? (
        available.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {available.map((form) => (
              <button
                key={form.id}
                type="button"
                onClick={() => setSelected(form)}
                className="text-left rounded-lg border border-border p-3 hover:border-primary"
              >
                <strong className="block text-sm">{form.title}</strong>
                <span className="text-xs text-muted-foreground">
                  {form.reference} · {form.questions.length} questions
                </span>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState message="No published forms are assigned to your account." />
        )
      ) : (
        <form
          onSubmit={(event) => {
            void submit(event);
          }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <strong>{selected.title}</strong>
            <SecondaryButton type="button" onClick={() => setSelected(null)}>
              Close form
            </SecondaryButton>
          </div>
          <Field label="Collection date" required>
            <input
              className={inputCls}
              type="date"
              value={collectionDate}
              required
              onChange={(e) => setCollectionDate(e.target.value)}
            />
          </Field>
          {selected.questions.map((q) => (
            <Field key={q.id} label={q.title + (q.required ? " *" : "")}>
              {q.type === "paragraph" ? (
                <textarea
                  className={inputCls}
                  rows={3}
                  required={q.required}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((v) => ({ ...v, [q.id]: e.target.value }))}
                />
              ) : q.type === "select" ? (
                <select
                  className={inputCls}
                  required={q.required}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((v) => ({ ...v, [q.id]: e.target.value }))}
                >
                  <option value="">Select an answer</option>
                  {(q.options ?? []).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : q.type === "file_upload" ? (
                <input
                  className={inputCls}
                  type="file"
                  required={q.required}
                  onChange={(e) =>
                    setFiles((v) => ({
                      ...v,
                      [q.id]: e.target.files?.[0] ?? null,
                    }))
                  }
                />
              ) : (
                <input
                  className={inputCls}
                  required={q.required}
                  type={q.type === "number" ? "number" : q.type === "date" ? "date" : "text"}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((v) => ({ ...v, [q.id]: e.target.value }))}
                />
              )}
            </Field>
          ))}
          <PrimaryButton type="submit" disabled={busy}>
            {busy ? "Submitting..." : "Submit response"}
          </PrimaryButton>
        </form>
      )}
    </SectionCard>
  );
}
