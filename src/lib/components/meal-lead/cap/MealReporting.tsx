import { Send, Plus, FileText, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  SectionCard,
  Field,
  PrimaryButton,
  SecondaryButton,
  RefChip,
  StatusBadge,
  InfoCallout,
} from "../../ui-primitives";
import { insertRow, updateRow, fmtDate, type MealProgrammeData } from "../MealProgrammeData";
import { inputCls, nextRef, DataTable, type AfterFn } from "../MealProgrammeShared";

function calculateMealSnapshot(
  data: MealProgrammeData,
  kind: string,
  from: string,
  through: string,
) {
  const inside = (date: string | null | undefined) =>
    !!date && (!from || date >= from) && (!through || date <= through);
  const visits = data.fieldVisits.filter((x) => inside(x.visit_date));
  const participants = data.beneficiaries.filter((x) => inside(x.registration_date));
  const evaluations = data.evaluations.filter((x) => inside(x.evaluation_date));
  const responses = data.dataResponses.filter(
    (x) => x.review_status === "approved" && inside(x.collection_date),
  );
  const verifiedIndicators = data.indicators.filter((x) => x.verification_status === "verified");
  const achieved = verifiedIndicators.filter(
    (x) =>
      x.target != null &&
      Number(x.target) > 0 &&
      x.actual != null &&
      Number(x.actual) >= Number(x.target),
  );
  const lines = [
    `Report type: ${kind}`,
    `Period: ${from || "No start specified"} to ${through || "No end specified"}`,
  ];
  const sources: Array<{ table: string; count: number; basis: string }> = [];
  const add = (table: string, count: number, basis: string, label: string) => {
    sources.push({ table, count, basis });
    lines.push(`${label}: ${count}.`);
  };
  if (["Programme performance", "Organisational impact", "Field monitoring"].includes(kind)) {
    add("meal_field_visits", visits.length, "visit_date", "Monitoring visits");
    add(
      "meal_data_responses",
      responses.length,
      "approved and collection_date",
      "Approved field responses",
    );
  }
  if (["Programme performance", "Organisational impact", "Beneficiary"].includes(kind)) {
    add("meal_beneficiaries", participants.length, "registration_date", "New beneficiary records");
  }
  if (["Programme performance", "Organisational impact", "Evaluation"].includes(kind)) {
    add("meal_evaluations", evaluations.length, "evaluation_date", "Evaluation records");
  }
  if (["Programme performance", "Organisational impact", "Indicator achievement"].includes(kind)) {
    lines.push(
      `Latest verified MEAL indicator targets reached: ${achieved.length} of ${verifiedIndicators.length}.`,
    );
    lines.push(
      "Indicator actual/target values are the latest verified snapshot, NOT date-scoped achievements.",
    );
    sources.push({
      table: "meal_indicators",
      count: verifiedIndicators.length,
      basis: "latest verified indicator snapshot, not period-filtered",
    });
  }
  return { summary: lines.join("\n"), sources };
}

export function MealReporting({ data, after }: { data: MealProgrammeData; after: AfterFn }) {
  return (
    <div className="space-y-5">
      <SectionCard title="Generate MEAL report" icon={Plus} bodyClassName="space-y-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target as HTMLFormElement);
            const title = fd.get("title") as string;
            const report_type = fd.get("report_type") as string;
            if (!title || !report_type) {
              toast.error("Title and report type are required.");
              return;
            }
            const start = (fd.get("period_start") as string) || "";
            const end = (fd.get("period_end") as string) || "";
            if (start && end && end < start) {
              toast.error("Report end date must be on or after the start date.");
              return;
            }
            const snapshot = calculateMealSnapshot(data, report_type, start, end);
            const notes = ((fd.get("summary") as string) || "").trim();
            await after(
              await insertRow("meal_programme_reports", {
                reference: nextRef("MEAL-RPT"),
                title,
                report_type,
                period_start: start || null,
                period_end: end || null,
                summary: [snapshot.summary, notes].filter(Boolean).join("\n\n"),
                data_sources: snapshot.sources,
                status: "draft",
              }),
              "MEAL evidence summary generated from current records.",
            );
            (e.target as HTMLFormElement).reset();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <Field label="Report title" required>
            <input name="title" className={inputCls} required />
          </Field>
          <Field label="Report type" required>
            <select name="report_type" className={inputCls} defaultValue="Programme performance">
              <option>Programme performance</option>
              <option>Indicator achievement</option>
              <option>Beneficiary</option>
              <option>Field monitoring</option>
              <option>Evaluation</option>
              <option>Organisational impact</option>
            </select>
          </Field>
          <Field label="Period start">
            <input name="period_start" type="date" className={inputCls} />
          </Field>
          <Field label="Period end">
            <input name="period_end" type="date" className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Summary">
              <textarea name="summary" rows={3} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <PrimaryButton type="submit">
              <Send className="w-4 h-4" /> Generate report
            </PrimaryButton>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="MEAL reports"
        description={`${data.reports.length} reports`}
        icon={FileText}
      >
        <DataTable
          empty="No reports generated yet."
          headers={["Reference", "Title", "Type", "Period", "Status", ""]}
          rows={data.reports.map((r) => [
            <RefChip>{r.reference}</RefChip>,
            <span className="font-medium text-foreground">{r.title}</span>,
            <span>{r.report_type}</span>,
            <span className="text-muted-foreground">
              {fmtDate(r.period_start)} → {fmtDate(r.period_end)}
            </span>,
            <StatusBadge status={r.status} />,
            <div className="flex gap-1">
              {r.status === "draft" && (
                <SecondaryButton
                  size="sm"
                  onClick={async () =>
                    after(
                      await updateRow("meal_programme_reports", r.id, { status: "submitted" }),
                      "Report submitted.",
                    )
                  }
                >
                  Submit
                </SecondaryButton>
              )}
              {r.status === "submitted" && (
                <SecondaryButton
                  size="sm"
                  onClick={async () =>
                    after(
                      await updateRow("meal_programme_reports", r.id, { status: "approved" }),
                      "Report approved.",
                    )
                  }
                >
                  Approve
                </SecondaryButton>
              )}
              {r.status === "approved" && (
                <SecondaryButton
                  size="sm"
                  onClick={async () =>
                    after(
                      await updateRow("meal_programme_reports", r.id, { status: "published" }),
                      "Report published.",
                    )
                  }
                >
                  Publish
                </SecondaryButton>
              )}
            </div>,
          ])}
        />
      </SectionCard>

      <InfoCallout tone="info" icon={CheckCircle2}>
        Consolidated MEAL reports can be submitted to the Executive Lead through the Executive
        Reports application, feeding Executive Management reporting.
      </InfoCallout>
    </div>
  );
}
