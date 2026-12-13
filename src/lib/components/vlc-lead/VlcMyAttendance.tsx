import { HistoryView } from "@/lib/components/HistoryView";
/**
 * VlcMyAttendance — Personal QR-code attendance for the VLC Lead.
 *
 * The VLC Lead is an employee and records personal attendance directly from
 * this dashboard. Reuses the existing QR attendance functionality
 * (QrScannerModal + registerQrAttendanceFn) and the emis_attendance_records
 * table. Records flow to the HR Lead Dashboard through the existing HR
 * attendance workflow — no separate submission to the Executive.
 */
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  StatusBadge,
} from "../ui-primitives";
import { QrCode, RefreshCw, Calendar, Clock } from "lucide-react";
import { QrScannerModal } from "../staff/QrScannerModal";
import type { VlcViewId } from "../vlc-apps";
import { resolveStaffId, fmtDate, todayISO } from "./vlcShared";

interface AttRow {
  attendance_id: string;
  attendance_date: string;
  record_type: string;
  time_in: string | null;
  time_out: string | null;
  status: string;
  source_note: string;
  created_at: string;
}

export function VlcMyAttendance({
  onNavigate,
  onRefresh,
}: {
  onNavigate: (v: VlcViewId) => void;
  onRefresh: () => void;
}) {
  const [staffId, setStaffId] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [history, setHistory] = useState<AttRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const id = await resolveStaffId();
      if (active) setStaffId(id);
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    if (!staffId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from("emis_attendance_records")
        .select("*")
        .eq("staff_id", staffId)
        .order("attendance_date", { ascending: false })
        .limit(60);
      if (error) throw error;
      setHistory((data ?? []) as AttRow[]);
    } catch (e: any) {
      setError(e?.message ?? "Could not load attendance history.");
    } finally {
      setLoading(false);
    }
  }, [staffId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const today = todayISO();
  const todayRec = history.find((h) => h.attendance_date === today);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground tracking-tight">
            My Attendance
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Record your personal attendance — records are sent to HR
          </p>
        </div>
        <div className="grid w-full grid-cols-2 sm:flex sm:w-auto gap-2">
          <SecondaryButton onClick={() => void loadHistory()}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </SecondaryButton>
          <PrimaryButton
            aria-label="Scan QR code"
            icon={<QrCode className="w-4 h-4" />}
            onClick={() => setShowQr(true)}
          >
            Scan
          </PrimaryButton>
        </div>
      </div>

      {!staffId && (
        <SectionCard title="Staff identity">
          <EmptyState
            message="Staff identity not resolved"
            hint="Your EMIS staff record must be linked to your account. Contact the Super Admin."
          />
        </SectionCard>
      )}

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 text-sm">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-sm">
          {error}
        </div>
      )}

      {/* Today summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
            <Calendar className="w-3.5 h-3.5" /> Today
          </div>
          <p className="text-lg font-bold text-foreground mt-1">{fmtDate(today)}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
            <Clock className="w-3.5 h-3.5" /> Time In
          </div>
          <p className="text-lg font-bold text-foreground mt-1">{todayRec?.time_in ?? "—"}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
            <Clock className="w-3.5 h-3.5" /> Time Out
          </div>
          <p className="text-lg font-bold text-foreground mt-1">{todayRec?.time_out ?? "—"}</p>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold uppercase text-muted-foreground">Status</div>
          <div className="mt-1">
            {todayRec ? (
              <StatusBadge status={todayRec.status} className="text-xs" />
            ) : (
              <span className="text-sm text-muted-foreground">Not recorded</span>
            )}
          </div>
        </div>
      </div>

      {/* History */}
      <SectionCard title="Attendance History" icon={Calendar}>
        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-6">Loading…</p>
        ) : history.length === 0 ? (
          <EmptyState
            message="No attendance records yet"
            hint="Scan the office QR code to record your attendance."
          />
        ) : (
          <div className="overflow-x-auto">
            <HistoryView
              section="attendance"
              rows={history}
              entry={(r) => String([r.attendance_id, r.status, r.time_out].join("|"))}
            >
              {(visible) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 pr-3 font-semibold">Time In</th>
                      <th className="py-2 pr-3 font-semibold">Time Out</th>
                      <th className="py-2 pr-3 font-semibold">Method</th>
                      <th className="py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((h) => (
                      <tr key={h.attendance_id} className="border-b border-border/60">
                        <td className="py-2.5 pr-3 font-medium text-foreground">
                          {fmtDate(h.attendance_date)}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{h.time_in ?? "—"}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{h.time_out ?? "—"}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          {h.record_type === "qr_signin"
                            ? "QR Code"
                            : h.record_type === "daily_signin"
                              ? "Manual"
                              : h.record_type}
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={h.status} className="text-[11px] !px-2 !py-0.5" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </HistoryView>
          </div>
        )}
      </SectionCard>

      {showQr && (
        <QrScannerModal
          onClose={() => setShowQr(false)}
          onRegistered={() => {
            setMsg("QR attendance registered successfully. HR has received your record.");
            void loadHistory();
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
