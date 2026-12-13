import type {
  ReportingWorkspace,
  OperationalReport,
  ExecutiveReport,
} from "../../types/reporting-framework";
import { supabase } from "@/integrations/supabase/client";
export type Channel = "operational" | "hr" | "executive";
export const channels = { operational: "Department", hr: "HR", executive: "Executive" };
export const kinds = {
  operational: [
    "Weekly report",
    "Completed tasks",
    "Work plan",
    "Department report",
    "Field report",
    "MEAL data",
    "Meeting minutes",
    "Financial report",
    "Other report",
  ],
  hr: [
    "Attendance summary",
    "Scope of work",
    "HR report",
    "Leave report",
    "Work plan",
    "Meeting minutes",
  ],
  executive: [
    "Department report",
    "Consolidated report",
    "Executive briefing",
    "Financial report",
    "MEAL report",
    "Field report",
    "Meeting minutes",
    "HR report",
  ],
};
export type Person = {
  id: string;
  name: string;
  position: string | null;
  department: string | null;
  routes: Channel[];
};
export type Report = {
  archive?: OperationalReport | ExecutiveReport;
  id: string;
  included: number;
  copied: string | null;
  author: string;
  reviewer: string;
  state: string;
  title: string;
  kind: string;
  channel: Channel;
  from_date: string;
  to_date: string;
  updated: string;
};
export type Inbox = {
  me: string;
  people: Person[];
  reports: Report[];
  canDelete?: boolean;
  pins?: string[];
  activity?: { sent: number; received: number };
  chats: { preview?: string; mine?: boolean; person: string; latest: string; unread: number }[];
};
export type Attachment = { path: string; filename: string };
export type Quote = { id: string; actor: string; body: string };
export type Entry = {
  deleted?: boolean;
  quote?: Quote | null;
  id: string;
  actor: string;
  target?: string;
  action?: string;
  created: string;
  read_at?: string;
  body: string;
  files: Attachment[] | null;
};
export const pending = (r: Report) =>
  ["submitted", "resubmitted", "reviewing", "forwarded"].includes(r.state);
export const needsAction = (r: Report, me: string) =>
  r.archive ? false : r.reviewer === me ? pending(r) : r.author === me && r.state === "returned";
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to connect. Please retry.";
export async function request<T>(op: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (
    supabase.rpc as unknown as (
      fn: string,
      args: object,
    ) => Promise<{ data: T; error: { message: string; code: string } | null }>
  )("emis_inbox_action", { op, payload });
  if (error) {
    const problem = new Error(
      error.code === "PGRST202"
        ? "Inbox setup is pending. Contact your administrator."
        : error.message,
    );
    if (["42501", "PGRST301", "PGRST303"].includes(error.code)) problem.name = "AccessDenied";
    throw problem;
  }
  return data;
}
// Only the author's historical submissions are returned by this existing RPC.
// Keep their original review workflow and never copy private content to another table.
export async function loadInbox(): Promise<Inbox & { historyError?: boolean }> {
  const [box, history] = await Promise.all([
    request<Inbox>("list"),
    Promise.resolve(supabase.rpc("emis_reporting_workspace")).catch(() => null),
  ]);
  if (!history) return { ...box, historyError: true };
  const ws = history.data as unknown as ReportingWorkspace | null;
  if (history.error || !ws || ws.staffId !== box.me) return { ...box, historyError: true };
  const prior: Report[] = [...(ws.operationalReports ?? []), ...(ws.executiveReports ?? [])]
    .filter((r) => r.author_staff_id === box.me && r.status !== "draft")
    .map((r) => {
      const channel = "executive_summary" in r ? "executive" : "operational";
      return {
        archive: r,
        id: channel + "-" + r.id,
        channel,
        author: r.author_staff_id,
        reviewer: r.recipient_staff_id,
        state: r.status,
        title: r.title,
        kind: channels[channel] + " report",
        updated: r.updated_at || r.created_at,
        from_date: r.period_label,
        to_date: "",
        included: 0,
        copied: null,
      };
    });
  return {
    ...box,
    reports: [...box.reports, ...prior].sort(
      (a, b) => Date.parse(b.updated) - Date.parse(a.updated),
    ),
  };
}
const bucket = "emis-inbox";
const mime: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
export const voiceTypes: Record<string, string> = {
  webm: "audio/webm",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
};
export const isVoice = (path: string) => /\.(webm|m4a|ogg)$/.test(path);
export async function voiceBlob(path: string) {
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error || !data) throw new Error("Voice note unavailable. Check your connection and retry.");
  return data.slice(0, data.size, voiceTypes[path.split(".").pop()!]);
}
export const accept = Object.keys(mime)
  .map((k) => "." + k)
  .join(",");
const ext = (file: File) => file.name.split(".").pop()?.toLowerCase() || "";
export function validate(files: File[], voice = false) {
  if (files.length > 5) throw new Error("Choose up to five files.");
  for (const file of files) {
    if (
      (!Object.hasOwn(mime, ext(file)) &&
        !(voice && Object.hasOwn(voiceTypes, ext(file)) && voiceTypes[ext(file)] === file.type)) ||
      !file.size ||
      file.size > 15 * 1024 * 1024 ||
      file.name.length > 180
    )
      throw new Error(
        "Use PDF, Word, XLSX, JPG or PNG files up to 15 MB each. Shorten long file names.",
      );
  }
}
export async function upload(files: File[], voice = false) {
  validate(files, voice);
  const result: Attachment[] = [];
  if (!files.length) return result;
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in again to upload files.");
  for (const f of files) {
    const path = data.user.id + "/" + crypto.randomUUID() + "." + ext(f);
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, f, { contentType: mime[ext(f)] ?? voiceTypes[ext(f)]!, upsert: false });
    if (error) throw new Error("Upload failed. Your message has not been sent.");
    result.push({ path, filename: f.name });
  }
  return result;
}
export async function download(file: Attachment) {
  const { data, error } = await supabase.storage.from(bucket).download(file.path);
  if (error || !data) throw new Error("File unavailable. Check your connection and access.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = file.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
