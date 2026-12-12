/**
 * MEAL Programme Management — data layer.
 *
 * Loads the nine MEAL capability tables (results framework, indicators, data
 * collection forms & responses, beneficiaries, field monitoring, evaluations,
 * accountability/feedback, lessons, programme reports) in parallel via the
 * browser Supabase client (RLS-scoped). Mutations are thin helpers the UI calls
 * directly so each capability stays self-contained.
 */
import { supabase } from "@/integrations/supabase/client";

export type MealResultsLevel = "goal" | "objective" | "outcome" | "output" | "activity";
export type MealVerificationStatus = "pending" | "verified" | "rejected";
export type MealReviewStatus = "draft" | "submitted" | "approved" | "returned" | "rejected";
export type MealEvaluationType = "baseline" | "midline" | "endline";
export type MealFeedbackStatus = "open" | "in_progress" | "resolved" | "closed" | "escalated";
export type MealLessonStatus = "draft" | "approved" | "implemented" | "closed";
export type MealReportStatus = "draft" | "submitted" | "approved" | "published";

export interface MealResultsItem {
  id: string;
  level: MealResultsLevel;
  code: string;
  title: string;
  description: string | null;
  parent_id: string | null;
  department_code: string | null;
  project_code: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface MealIndicator {
  id: string;
  code: string;
  name: string;
  description: string | null;
  results_item_id: string | null;
  project_code: string | null;
  department_code: string | null;
  responsible_department: string | null;
  baseline: number | null;
  target: number | null;
  actual: number | null;
  unit: string | null;
  reporting_period: string | null;
  data_source: string | null;
  measurement_method: string | null;
  reporting_frequency: string | null;
  verification_status: MealVerificationStatus;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface MealDataForm {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  questions: MealFormQuestion[];
  assigned_collector_ids?: string[] | null;
  status: MealReviewStatus;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface MealFormQuestion {
  id: string;
  type: "short_answer" | "paragraph" | "number" | "date" | "select" | "file_upload";
  title: string;
  required?: boolean;
  options?: string[];
}

export interface MealDataResponse {
  id: string;
  form_id: string;
  form_reference: string | null;
  collector_staff_id: string | null;
  collector_name: string | null;
  collection_date: string | null;
  responses: Record<string, string>;
  evidence: { name: string; url?: string; storagePath?: string; questionId?: string }[];
  review_status: MealReviewStatus;
  review_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface MealBeneficiary {
  id: string;
  reference: string;
  full_name: string;
  project_code: string | null;
  location: string | null;
  registration_date: string | null;
  participation_status: string;
  services_received: string | null;
  training_participation: string | null;
  follow_up_notes: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface MealFieldVisit {
  id: string;
  reference: string;
  activity: string;
  project_code: string | null;
  visit_date: string;
  observer_staff_id: string | null;
  observer_name: string | null;
  implementation_progress: string | null;
  observations: string | null;
  challenges: string | null;
  recommendations: string | null;
  corrective_actions: string | null;
  attachments: { name: string; url?: string }[];
  status: MealReviewStatus;
  created_at: string;
}

export interface MealEvaluation {
  id: string;
  reference: string;
  evaluation_type: MealEvaluationType;
  project_code: string | null;
  evaluation_date: string;
  methodology: string | null;
  target_summary: string | null;
  actual_summary: string | null;
  findings: string | null;
  recommendations: string | null;
  status: MealReviewStatus;
  evaluated_name: string | null;
  created_at: string;
}

export interface MealFeedback {
  id: string;
  reference: string;
  category: string;
  date_received: string;
  programme: string | null;
  department_code: string | null;
  assigned_officer: string | null;
  resolution_status: MealFeedbackStatus;
  resolution_notes: string | null;
  closure_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface MealLesson {
  id: string;
  reference: string;
  title: string;
  project_code: string | null;
  successful_approaches: string | null;
  implementation_challenges: string | null;
  lessons_learned: string | null;
  recommendations: string | null;
  replicable_practices: string | null;
  status: MealLessonStatus;
  recorded_name: string | null;
  created_at: string;
}

export interface MealProgrammeReport {
  id: string;
  reference: string;
  title: string;
  report_type: string;
  period_start: string | null;
  period_end: string | null;
  summary: string | null;
  data_sources: string[];
  status: MealReportStatus;
  generated_name: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_at: string | null;
  created_at: string;
}

export interface MealProgrammeData {
  resultsItems: MealResultsItem[];
  indicators: MealIndicator[];
  dataForms: MealDataForm[];
  dataResponses: MealDataResponse[];
  beneficiaries: MealBeneficiary[];
  fieldVisits: MealFieldVisit[];
  evaluations: MealEvaluation[];
  feedback: MealFeedback[];
  lessons: MealLesson[];
  reports: MealProgrammeReport[];
}

export interface MealProgrammeLoadError {
  error: string;
  partial?: Partial<MealProgrammeData>;
}

async function safeSelect<T>(
  table: string,
  columns = "*",
  order?: { column: string; ascending?: boolean },
): Promise<{ data: T[] | null; error: string | null }> {
  // The generated client is strictly typed per-table; a dynamic table name
  // must bypass that with an `any` cast so the helper stays generic.
  let q = (supabase as unknown as { from: (t: string) => any }).from(table).select(columns);
  if (order) q = q.order(order.column, { ascending: order.ascending ?? true });
  const { data, error } = await q;
  if (error) return { data: null, error: error.message };
  return { data: (data as T[]) ?? [], error: null };
}

/**
 * Load all nine MEAL capability collections in parallel. A failed query is
 * reported per-section so the UI can degrade gracefully instead of showing a
 * misleading zero.
 */
export async function loadMealProgramme(): Promise<MealProgrammeData> {
  const [
    resultsItems,
    indicators,
    dataForms,
    dataResponses,
    beneficiaries,
    fieldVisits,
    evaluations,
    feedback,
    lessons,
    reports,
  ] = await Promise.all([
    safeSelect<MealResultsItem>("meal_results_items", "*", {
      column: "created_at",
      ascending: false,
    }),
    safeSelect<MealIndicator>("meal_indicators", "*", { column: "created_at", ascending: false }),
    safeSelect<MealDataForm>("meal_data_forms", "*", { column: "created_at", ascending: false }),
    safeSelect<MealDataResponse>("meal_data_responses", "*", {
      column: "created_at",
      ascending: false,
    }),
    safeSelect<MealBeneficiary>("meal_beneficiaries", "*", {
      column: "created_at",
      ascending: false,
    }),
    safeSelect<MealFieldVisit>("meal_field_visits", "*", {
      column: "visit_date",
      ascending: false,
    }),
    safeSelect<MealEvaluation>("meal_evaluations", "*", {
      column: "evaluation_date",
      ascending: false,
    }),
    safeSelect<MealFeedback>("meal_feedback", "*", { column: "date_received", ascending: false }),
    safeSelect<MealLesson>("meal_lessons", "*", { column: "created_at", ascending: false }),
    safeSelect<MealProgrammeReport>("meal_programme_reports", "*", {
      column: "created_at",
      ascending: false,
    }),
  ]);

  const errors = [
    resultsItems.error,
    indicators.error,
    dataForms.error,
    dataResponses.error,
    beneficiaries.error,
    fieldVisits.error,
    evaluations.error,
    feedback.error,
    lessons.error,
    reports.error,
  ].filter(Boolean);
  if (errors.length > 0) {
    throw new Error(
      `MEAL source data could not be loaded (${errors.length} queries failed): ${errors[0]}`,
    );
  }

  return {
    resultsItems: resultsItems.data ?? [],
    indicators: indicators.data ?? [],
    dataForms: dataForms.data ?? [],
    dataResponses: dataResponses.data ?? [],
    beneficiaries: beneficiaries.data ?? [],
    fieldVisits: fieldVisits.data ?? [],
    evaluations: evaluations.data ?? [],
    feedback: feedback.data ?? [],
    lessons: lessons.data ?? [],
    reports: reports.data ?? [],
  };
}

/** Achievement percentage for an indicator (actual vs target), or null. */
export function indicatorAchievement(ind: MealIndicator): number | null {
  if (ind.target == null || ind.actual == null || ind.target === 0) return null;
  return Math.round((ind.actual / ind.target) * 1000) / 10;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function fmtDate(d: string | null): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return d;
  }
}

/** Insert a row, returning the error message (if any) for the UI to toast. */
export async function insertRow<T extends Record<string, unknown>>(
  table: string,
  row: T,
): Promise<{ error: string | null }> {
  const { error } = await (supabase as unknown as { from: (t: string) => any })
    .from(table)
    .insert(row);
  return { error: error ? error.message : null };
}

/** Update a row by id. */
export async function updateRow(
  table: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<{ error: string | null }> {
  const { error } = await (supabase as unknown as { from: (t: string) => any })
    .from(table)
    .update(patch)
    .eq("id", id);
  return { error: error ? error.message : null };
}

/** Delete a row by id. */
export async function deleteRow(table: string, id: string): Promise<{ error: string | null }> {
  const { error } = await (supabase as unknown as { from: (t: string) => any })
    .from(table)
    .delete()
    .eq("id", id);
  return { error: error ? error.message : null };
}
