/**
 * Executive — Department Lead Reports, Pending Reviews, Reviewed Reports.
 */
import type { ExecReport } from "./execShared";
import { EmptyState, ReportTable, StatusBadge } from "./execUi";
import { fmtDate } from "./execShared";

export function LeadReportsList({
  reports,
  onOpenReport,
}: {
  reports: ExecReport[];
  onOpenReport?: ((id: string) => void) | undefined;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold text-foreground">Department Lead Reports</h2>
      {reports.length === 0 ? (
        <EmptyState text="No departmental reports have been submitted yet." />
      ) : (
        <ReportTable reports={reports} onOpenReport={onOpenReport} showPeriod />
      )}
    </div>
  );
}

export function PendingReviews({
  reports,
  onOpenReport,
}: {
  reports: ExecReport[];
  onOpenReport?: ((id: string) => void) | undefined;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold text-foreground">Pending Review Reports</h2>
      <p className="text-sm text-muted-foreground">
        Reports awaiting your review. Open a report to read it and send feedback.
      </p>
      {reports.length === 0 ? (
        <EmptyState text="No reports are awaiting review." />
      ) : (
        <ReportTable reports={reports} onOpenReport={onOpenReport} showPeriod />
      )}
    </div>
  );
}

export function ReviewedReports({
  reports,
  onOpenReport,
}: {
  reports: ExecReport[];
  onOpenReport?: ((id: string) => void) | undefined;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold text-foreground">Reviewed Reports</h2>
      {reports.length === 0 ? (
        <EmptyState text="No reports have been reviewed yet." />
      ) : (
        <div className="border border-border rounded-2xl bg-card overflow-x-auto">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Report</th>
                <th className="text-left font-semibold px-4 py-3">Department</th>
                <th className="text-left font-semibold px-4 py-3">Lead</th>
                <th className="text-left font-semibold px-4 py-3">Review Date</th>
                <th className="text-left font-semibold px-4 py-3">Outcome</th>
                <th className="text-left font-semibold px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {reports.map((r) => {
                const isRefinements = r.feedback?.startsWith("[Refinements Needed]");
                return (
                  <tr
                    key={r.id}
                    onClick={() => onOpenReport?.(r.id)}
                    className="cursor-pointer hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 font-medium text-foreground">{r.title}</td>
                    <td className="px-4 py-3">{r.department_code}</td>
                    <td className="px-4 py-3">{r.author_name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{fmtDate(r.reviewed_at)}</td>
                    <td className="px-4 py-3">
                      {isRefinements ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          Refinements Needed
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
                          Correct
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
