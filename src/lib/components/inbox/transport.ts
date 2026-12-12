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
  chats: { person: string; latest: string; unread: number }[];
};
export type Attachment = { path: string; filename: string };
export type Entry = {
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
  r.reviewer === me ? pending(r) : r.author === me && r.state === "returned";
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
export const accept = Object.keys(mime)
  .map((k) => "." + k)
  .join(",");
const ext = (file: File) => file.name.split(".").pop()?.toLowerCase() || "";
export function validate(files: File[]) {
  if (files.length > 5) throw new Error("Choose up to five files.");
  for (const file of files) {
    if (
      !Object.hasOwn(mime, ext(file)) ||
      !file.size ||
      file.size > 15 * 1024 * 1024 ||
      file.name.length > 180
    )
      throw new Error(
        "Use PDF, Word, XLSX, JPG or PNG files up to 15 MB each. Shorten long file names.",
      );
  }
}
export async function upload(files: File[]) {
  validate(files);
  const result: Attachment[] = [];
  if (!files.length) return result;
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in again to upload files.");
  for (const f of files) {
    const path = data.user.id + "/" + crypto.randomUUID() + "." + ext(f);
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, f, { contentType: mime[ext(f)]!, upsert: false });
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
