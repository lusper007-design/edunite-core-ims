import { HistoryView } from "@/lib/components/HistoryView";
/**
 * StaffAttendanceTab — Digital attendance form with handwritten signature.
 *
 * Replaces the paper attendance register. Staff enter Time In / Time Out,
 * ping their GPS location, draw their signature, then submit to HR.
 * Submissions are only accepted when the GPS ping falls inside an approved
 * HR/SuperAdmin attendance location (server-verified geofence).
 *
 * Features:
 *  - Offline cache: failed/offline submissions are queued in localStorage and
 *    automatically retried when the connection restores.
 *  - Monthly calendar view: colour-coded days showing submitted/reviewed status.
 *  - Export: monthly summary as a signed PDF (print) or CSV download.
 *
 * Uses the existing emis_attendance_records table for persistence.
 */
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import {
  Clock,
  Send,
  Save,
  FileText,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Download,
  FileDown,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { useIMS } from "../../ims-context";
import { SignaturePad } from "./SignaturePad";
import { QrScannerModal } from "./QrScannerModal";
import { PageHeader, PrimaryButton, SecondaryButton } from "../ui-primitives";
import { AttendanceSessionPanel } from "./AttendanceSessionPanel";
import { notifyStaffSubmissionFn } from "@/lib/staff-submission-notifications.functions";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { GpsPingPanel, useGpsAttendance } from "./gps-attendance";
import {
  exportAttendanceCSV,
  exportAttendancePDF,
  type AttendanceExportRow,
} from "./attendance-exports";
import {
  enqueueOffline,
  flushOfflineQueue,
  getOfflineQueue,
  hydrateOfflineQueue,
  isOnline,
  type OfflineAttendanceItem,
} from "./attendance-offline";

interface AttendanceRecord {
  attendance_id: string;
  staff_id: string | null;
  attendance_date: string;
  record_type: string;
  source_note: string;
  time_in?: string | null;
  time_out?: string | null;
  status?: string;
  signature_data?: string | null;
  created_at: string;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

export function StaffAttendanceTab() {
  const { currentUser } = useIMS();

  // Resolve the real staff_id (text key like "D01", "STF-005") from the
  // emis_staff_auth_bindings table using the authenticated user's UUID.
  // currentUser.id is the auth UUID; the FK on emis_attendance_records.staff_id
  // references the text staff_id column in emis_staff — not the UUID.
  const [resolvedStaffId, setResolvedStaffId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: authData } = await supabase.auth.getUser();
      const authUid = authData.user?.id;
      if (!authUid || !active) return;
      const { data: binding } = await supabase
        .from("emis_staff_auth_bindings")
        .select("staff_id")
        .eq("auth_user_id", authUid)
        .eq("is_active", true)
        .maybeSingle();
      if (active && binding?.staff_id) {
        setResolvedStaffId(binding.staff_id as string);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const staffIdFromUser = resolvedStaffId || currentUser.employeeId || null;

  // Editable form fields: Full Name, Staff ID (optional), Department
  const [fullName, setFullName] = useState(currentUser.name || "");
  const [staffIdInput, setStaffIdInput] = useState(staffIdFromUser || "");
  const [departmentInput, setDepartmentInput] = useState(
    currentUser.departmentId || currentUser.position || "",
  );

  const [date, setDate] = useState(todayISO());
  const [timeIn, setTimeIn] = useState("");
  const [timeOut, setTimeOut] = useState("");
  const [remarks, setRemarks] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [existing, setExisting] = useState<AttendanceRecord | null>(null);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [showQrScanner, setShowQrScanner] = useState(false);

  // GPS location verification — submission requires a ping that falls inside
  // an approved HR/SuperAdmin attendance geofence (verified on the server).
  const { gpsCoords, gpsStatus, gpsMessage, pingGps, submitGpsAttendance } = useGpsAttendance();

  // Offline cache + online status
  const [offlineQueue, setOfflineQueue] = useState<OfflineAttendanceItem[]>([]);
  const [online, setOnline] = useState(isOnline());
  const [syncing, setSyncing] = useState(false);

  // Calendar month state (defaults to current month)
  const [calMonth, setCalMonth] = useState(todayISO().slice(0, 7));

  // Update defaults when resolvedStaffId / currentUser loads or changes
  useEffect(() => {
    if (currentUser.name && !fullName) {
      setFullName(currentUser.name);
    }
    if (staffIdFromUser && !staffIdInput) {
      setStaffIdInput(staffIdFromUser);
    }
    if ((currentUser.departmentId || currentUser.position) && !departmentInput) {
      setDepartmentInput(currentUser.departmentId || currentUser.position || "");
    }
  }, [currentUser, staffIdFromUser, fullName, staffIdInput, departmentInput]);

  const effectiveStaffId = staffIdInput.trim() || staffIdFromUser || null;

  const loadExisting = useCallback(async () => {
    if (!effectiveStaffId) return;
    const { data } = await supabase
      .from("emis_attendance_records")
      .select("*")
      .eq("staff_id", effectiveStaffId)
      .eq("attendance_date", date)
      .order("created_at", { ascending: false })
      .limit(1);
    if (data && data.length > 0) {
      const rec = data[0] as AttendanceRecord;
      setExisting(rec);
      setRemarks(rec.source_note || "");
      if (rec.time_in) setTimeIn(rec.time_in);
      if (rec.time_out) setTimeOut(rec.time_out);
    } else {
      setExisting(null);
      setTimeIn("");
      setTimeOut("");
      setRemarks("");
      setSignature(null);
    }
  }, [effectiveStaffId, date]);

  useEffect(() => {
    loadExisting();
  }, [loadExisting]);

  useEffect(() => {
    if (!effectiveStaffId) return;
    supabase
      .from("emis_attendance_records")
      .select("*")
      .eq("staff_id", effectiveStaffId)
      .order("attendance_date", { ascending: false })
      .limit(15)
      .then(({ data }) => {
        if (data) setHistory(data as AttendanceRecord[]);
      });
  }, [effectiveStaffId, success]);

  // --- Offline queue: load + listen for connectivity ---
  useEffect(() => {
    const refresh = () => setOfflineQueue(getOfflineQueue());
    refresh();

    const onOnline = () => {
      setOnline(true);
      void syncOffline();
    };
    const onOffline = () => setOnline(false);
    const onCache = () => refresh();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("emis-attendance-offline-change", onCache);

    // Restore queue from IndexedDB if localStorage mirror was evicted
    void hydrateOfflineQueue().then(() => setOfflineQueue(getOfflineQueue()));

    // Try an initial sync in case we came back online while tab was closed
    if (isOnline()) void syncOffline();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("emis-attendance-offline-change", onCache);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveStaffId]);

  async function syncOffline() {
    if (syncing || !effectiveStaffId) return;
    setSyncing(true);
    try {
      await flushOfflineQueue(async (item) => {
        const res =
          item.op === "update" && item.attendanceId
            ? await supabase
                .from("emis_attendance_records")
                .update(item.payload as TablesUpdate<"emis_attendance_records">)
                .eq("attendance_id", item.attendanceId)
                .select("attendance_id")
                .single()
            : await supabase
                .from("emis_attendance_records")
                .insert(item.payload as TablesInsert<"emis_attendance_records">)
                .select("attendance_id")
                .single();
        if (res.error) return { ok: false, error: res.error.message };
        // Notify on successful delayed sync
        void notifyStaffSubmissionFn({
          data: {
            staffId: effectiveStaffId ?? "",
            kind: "attendance",
            recordId: res.data?.attendance_id,
            recordType: "attendance",
            summary: `Offline attendance submission synced successfully.`,
          },
        });
        return { ok: true };
      });
      setOfflineQueue(getOfflineQueue());
      if (getOfflineQueue().length === 0) {
        setSuccess("All offline attendance submissions synced.");
        await loadExisting();
      }
    } finally {
      setSyncing(false);
    }
  }

  async function persistRecord(payload: Record<string, unknown>, status: "draft" | "submitted") {
    const op: "insert" | "update" = existing?.attendance_id ? "update" : "insert";

    // If we're offline, queue it for later and stop here.
    if (!isOnline()) {
      enqueueOffline(payload, op, existing?.attendance_id);
      setOfflineQueue(getOfflineQueue());
      setSuccess(
        status === "submitted"
          ? "You're offline. Your attendance has been saved locally and will submit automatically when you reconnect."
          : "You're offline. Draft saved locally and will sync when you reconnect.",
      );
      return true;
    }

    let result;
    if (op === "update" && existing?.attendance_id) {
      result = await supabase
        .from("emis_attendance_records")
        .update(payload as TablesUpdate<"emis_attendance_records">)
        .eq("attendance_id", existing.attendance_id);
    } else {
      result = await supabase
        .from("emis_attendance_records")
        .insert(payload as TablesInsert<"emis_attendance_records">);
    }
    if (result.error) {
      // Network blip even though navigator.onLine — cache for retry
      if (String(result.error.message).toLowerCase().includes("network")) {
        enqueueOffline(payload, op, existing?.attendance_id);
        setOfflineQueue(getOfflineQueue());
        setSuccess(
          "Network error. Your attendance was saved locally and will retry automatically.",
        );
        return true;
      }
      throw result.error;
    }
    return true;
  }

  async function handleSubmit() {
    setError("");
    setSuccess("");
    if (!fullName.trim()) {
      setError("Please enter your Full Name.");
      return;
    }
    if (!timeIn.trim()) {
      setError("Please enter your Time In.");
      return;
    }
    if (!signature) {
      setError("Your signature is required before submission.");
      return;
    }
    if (timeOut && timeOut < timeIn) {
      setError("Time Out cannot be earlier than Time In.");
      return;
    }
    if (!gpsCoords) {
      setError(
        "Please ping your GPS location first. Attendance cannot be recorded without location verification.",
      );
      return;
    }
    if (!isOnline()) {
      setError("GPS verification requires an internet connection. Please reconnect and try again.");
      return;
    }
    setBusy(true);
    try {
      const submitInput: {
        attendanceDate: string;
        timeIn: string;
        remarks: string;
        signature: string;
        staffId?: string;
        timeOut?: string;
        existingId?: string;
      } = {
        attendanceDate: date,
        timeIn,
        remarks:
          remarks ||
          `Name: ${fullName.trim()} | Dept: ${departmentInput.trim() || "—"} | Time In: ${timeIn}, Time Out: ${timeOut || "—"}`,
        signature,
      };
      if (effectiveStaffId) submitInput.staffId = effectiveStaffId;
      if (timeOut) submitInput.timeOut = timeOut;
      if (existing?.attendance_id) submitInput.existingId = existing.attendance_id;

      const res = await submitGpsAttendance(submitInput);
      setSuccess(
        `Attendance submitted & GPS-verified at ${res.matched_location_name} (${Math.round(res.distance_m)}m). Sent to HR for review.`,
      );
      await loadExisting();
      void notifyStaffSubmissionFn({
        data: {
          staffId: effectiveStaffId ?? "",
          kind: "attendance",
          recordId: res.attendance_id,
          recordType: "attendance",
          summary: `${fullName.trim()} submitted GPS-verified attendance for ${date} (Time In: ${timeIn}, Time Out: ${timeOut || "—"}).`,
        },
      });
    } catch (e: unknown) {
      const rawMsg =
        e && typeof e === "object" && "message" in e ? (e as { message: string }).message : "";
      setError(
        rawMsg
          ? `We couldn't save your attendance: ${rawMsg}`
          : "We couldn't save your attendance. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDraft() {
    setError("");
    setBusy(true);
    try {
      const payload = {
        staff_id: effectiveStaffId,
        attendance_date: date,
        record_type: "daily_signin",
        source_note: remarks || `Draft — Time In: ${timeIn}`,
        time_in: timeIn || null,
        time_out: timeOut || null,
        status: "draft",
        signature_data: signature,
        recorded_by_staff_id: effectiveStaffId,
      };
      await persistRecord(payload, "draft");
      if (isOnline()) {
        setSuccess("Draft saved. You can complete and submit it later.");
        await loadExisting();
      }
    } catch {
      setError("We couldn't save your draft. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // --- Export helpers ---
  const monthRows: AttendanceExportRow[] = history
    .filter((h) => h.attendance_date.slice(0, 7) === calMonth)
    .map((h) => ({
      attendance_date: h.attendance_date,
      record_type: h.record_type,
      time_in: h.time_in ?? null,
      time_out: h.time_out ?? null,
      status: h.status ?? null,
      source_note: h.source_note ?? null,
    }));

  const monthLabel = (() => {
    const [y, m] = calMonth.split("-");
    const names = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    return `${names[Number(m) - 1]} ${y}`;
  })();

  function handleExportCSV() {
    exportAttendanceCSV({
      staffName: fullName || currentUser.name || "Staff",
      staffId: effectiveStaffId,
      department: departmentInput || currentUser.departmentId || "",
      monthLabel,
      rows: monthRows,
    });
  }

  function handleExportPDF() {
    exportAttendancePDF({
      staffName: fullName || currentUser.name || "Staff",
      staffId: effectiveStaffId,
      department: departmentInput || currentUser.departmentId || "",
      monthLabel,
      rows: monthRows,
    });
  }

  const statusBadge = (s?: string) => {
    if (!s) return null;
    const colors: Record<string, string> = {
      draft: "bg-muted text-muted-foreground",
      submitted: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
      reviewed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
      returned: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    };
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
          colors[s] ?? colors["draft"]
        }`}
      >
        {s.charAt(0).toUpperCase() + s.slice(1)}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Daily Attendance"
        description="Sign in and submit your daily attendance form to HR."
        actions={
          <PrimaryButton
            icon={<QrCode className="w-4 h-4" />}
            onClick={() => setShowQrScanner(true)}
          >
            Scan Attendance QR
          </PrimaryButton>
        }
      />

      {showQrScanner && (
        <QrScannerModal
          onClose={() => setShowQrScanner(false)}
          onRegistered={() => {
            setSuccess("QR attendance registered successfully.");
            void loadExisting();
          }}
        />
      )}

      <AttendanceSessionPanel staffId={effectiveStaffId} />

      {success && (
        <div className="rounded-lg border border-brand-green/30 bg-brand-green/10 px-4 py-3 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-brand-green mt-0.5 shrink-0" />
          <p className="text-sm text-foreground">{success}</p>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {/* Offline / sync banner */}
      {(!online || offlineQueue.length > 0) && (
        <div className="rounded-lg border border-amber-300/50 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700/50 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm text-amber-800 dark:text-amber-300">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              {!online
                ? "You're offline. Submissions are saved locally."
                : `${offlineQueue.length} pending submission(s) waiting to sync.`}
            </span>
          </div>
          {online && offlineQueue.length > 0 && (
            <button
              type="button"
              onClick={() => void syncOffline()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync now"}
            </button>
          )}
        </div>
      )}

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <FileText className="w-4 h-4 text-brand" />
          Staff Daily Attendance Form
        </div>

        {/* Editable fields — pre-filled from profile, but staff can correct them */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Full Name *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">
              Staff ID (optional)
            </label>
            <input
              type="text"
              value={staffIdInput}
              onChange={(e) => setStaffIdInput(e.target.value)}
              placeholder="Auto-filled if left blank"
              className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Department</label>
            <input
              type="text"
              value={departmentInput}
              onChange={(e) => setDepartmentInput(e.target.value)}
              placeholder="Enter your department"
              className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Attendance Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSuccess("");
              }}
              className="w-full h-10 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Time In *</label>
            <div className="relative">
              <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                type="time"
                value={timeIn}
                onChange={(e) => setTimeIn(e.target.value)}
                className="w-full h-10 pl-9 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Time Out</label>
            <div className="relative">
              <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                type="time"
                value={timeOut}
                onChange={(e) => setTimeOut(e.target.value)}
                className="w-full h-10 pl-9 rounded-lg bg-background border border-input px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-foreground">Remarks (Optional)</label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Any notes about your work today..."
            className="w-full rounded-lg bg-background border border-input px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
          />
        </div>

        <GpsPingPanel gpsStatus={gpsStatus} gpsMessage={gpsMessage} onPing={pingGps} />

        <SignaturePad value={signature} onChange={setSignature} />

        <div className="flex gap-2 justify-end flex-wrap pt-2">
          <SecondaryButton onClick={handleSaveDraft} disabled={busy}>
            <Save className="w-4 h-4" /> Save Draft
          </SecondaryButton>
          <PrimaryButton onClick={handleSubmit} disabled={busy}>
            <Send className="w-4 h-4" /> Submit to HR
          </PrimaryButton>
        </div>
      </div>

      {/* Monthly calendar view */}
      <AttendanceCalendar rows={monthRows} month={calMonth} onMonthChange={setCalMonth} />

      {/* Export controls */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-semibold text-foreground">Export Monthly Summary</h3>
          <div className="flex gap-2 flex-wrap">
            <SecondaryButton onClick={handleExportPDF} disabled={monthRows.length === 0}>
              <FileDown className="w-4 h-4" /> Export PDF
            </SecondaryButton>
            <SecondaryButton onClick={handleExportCSV} disabled={monthRows.length === 0}>
              <Download className="w-4 h-4" /> Export CSV
            </SecondaryButton>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {monthRows.length > 0
            ? `Exporting ${monthRows.length} record(s) for ${monthLabel}. The PDF includes signature lines for staff and HR.`
            : `No attendance records found for ${monthLabel}. Submit attendance to enable export.`}
        </p>
      </div>

      {/* Attendance History */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Recent Attendance</h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No attendance records yet. Submit your first form above.
          </p>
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
                    <tr className="text-left text-xs text-muted-foreground border-b border-border">
                      <th className="pb-2 pr-4 font-medium">Date</th>
                      <th className="pb-2 pr-4 font-medium">Time In</th>
                      <th className="pb-2 pr-4 font-medium">Time Out</th>
                      <th className="pb-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((h) => (
                      <tr key={h.attendance_id} className="border-b border-border/50 last:border-0">
                        <td className="py-2 pr-4 text-foreground">
                          {new Date(h.attendance_date).toLocaleDateString("en-GB", {
                            timeZone: "Africa/Blantyre",
                          })}
                        </td>
                        <td className="py-2 pr-4 text-muted-foreground">{h.time_in || "—"}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{h.time_out || "—"}</td>
                        <td className="py-2">{statusBadge(h.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </HistoryView>
          </div>
        )}
      </div>
    </div>
  );
}
