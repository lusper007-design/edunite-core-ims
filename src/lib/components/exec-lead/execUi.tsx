/**
 * Executive dashboard — small shared presentational components.
 */
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { fmtDate } from "./execShared";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    submitted: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    reviewed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    draft: "bg-muted text-muted-foreground",
    changes_requested: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    closed: "bg-muted text-muted-foreground",
  };
  const labels: Record<string, string> = {
    submitted: "Submitted",
    reviewed: "Reviewed",
    draft: "Draft",
    changes_requested: "Changes Requested",
    closed: "Closed",
  };
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${map[status] ?? "bg-muted text-muted-foreground"}`}
    >
      {labels[status] ?? status}
    </span>
  );
}

export const PROGRESSION_COLORS: Record<string, string> = {
  todo: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  in_progress: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  done: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
};

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="p-12 text-center border border-dashed border-border rounded-2xl bg-card space-y-2">
      <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
      <p className="text-sm font-semibold text-foreground">Nothing here yet</p>
      <p className="text-xs text-muted-foreground max-w-md mx-auto">{text}</p>
    </div>
  );
}

export function BackButton({ onBack }: { onBack?: (() => void) | undefined }) {
  return (
    <button
      onClick={onBack}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="w-4 h-4" /> Back
    </button>
  );
}

export function DetailField({
  label,
  value,
  multiline,
}: {
  label: string;
  value?: string | null | undefined;
  multiline?: boolean | undefined;
}) {
  if (!value) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={`text-sm text-foreground leading-relaxed ${multiline ? "whitespace-pre-wrap" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}

export function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-semibold uppercase text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

export function ReportTable({
  reports,
  onOpenReport,
  showPeriod,
}: {
  reports: any[];
  onOpenReport?: ((id: string) => void) | undefined;
  showPeriod?: boolean | undefined;
}) {
  return (
    <div className="border border-border rounded-2xl bg-card overflow-x-auto [overflow-wrap:anywhere]">
      <div className="divide-y divide-border md:hidden">
        {reports.map((r) => (
          <button
            type="button"
            key={r.id}
            onClick={() => onOpenReport?.(r.id)}
            className="grid w-full min-w-0 gap-1.5 p-4 text-left text-sm hover:bg-muted/50"
          >
            <span className="font-semibold text-base">{r.title}</span>
            <span>
              {r.author_name ?? r.author_email ?? "Unknown reporter"} · {r.department_code}
            </span>
            {showPeriod && r.period_label && <span>Period · {r.period_label}</span>}
            <span className="flex flex-wrap items-center gap-2 justify-between text-muted-foreground">
              {fmtDate(r.created_at)}
              <StatusBadge status={r.status} />
            </span>
          </button>
        ))}
      </div>
      <table className="hidden md:table w-full min-w-[48rem] table-fixed text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="text-left font-semibold px-4 py-3">Report</th>
            <th className="text-left font-semibold px-4 py-3">Department</th>
            <th className="text-left font-semibold px-4 py-3">Submitted</th>
            {showPeriod && <th className="text-left font-semibold px-4 py-3">Period</th>}
            <th className="text-left font-semibold px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {reports.map((r: any) => (
            <tr
              key={r.id}
              onClick={() => onOpenReport?.(r.id)}
              className="cursor-pointer hover:bg-muted/30"
            >
              <td className="px-4 py-3 font-medium text-foreground">{r.title}</td>
              <td className="px-4 py-3">{r.department_code}</td>
              <td className="px-4 py-3">
                <div className="font-medium text-foreground">
                  {r.author_name ?? r.author_email ?? "Unknown reporter"}
                </div>
                <div className="text-xs text-muted-foreground">{fmtDate(r.created_at)}</div>
              </td>
              {showPeriod && <td className="px-4 py-3 text-muted-foreground">{r.period_label}</td>}
              <td className="px-4 py-3">
                <StatusBadge status={r.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
