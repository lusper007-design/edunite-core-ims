/**
 * Operations Management — workspace loader, write helpers and document storage.
 * Reads are open to active staff; writes are limited to operations managers by RLS.
 */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { validateFile } from "../../file-utils";
import type {
  OpsAction,
  OpsAck,
  OpsAsset,
  OpsAssetEvent,
  OpsContract,
  OpsDoc,
  OpsDriver,
  OpsFinanceLink,
  OpsFuel,
  OpsHistoryEntry,
  OpsItem,
  OpsMaintenance,
  OpsMeeting,
  OpsMovement,
  OpsParticipant,
  OpsPolicy,
  OpsPolicyVersion,
  OpsProcurement,
  OpsStaffLite,
  OpsSupplier,
  OpsTrip,
  OpsVehicle,
} from "./opsTypes";

// Untyped access keeps this layer independent of type-generation timing.
export const db = supabase as any;

export const OPS_BUCKET = "emis-attachments";

export interface OpsWorkspace {
  me: {
    userId: string;
    staffId: string | null;
    name: string;
    isManager: boolean;
    canManageProcurement: boolean;
  };
  departments: { code: string; name: string }[];
  staff: OpsStaffLite[];
  finance: OpsFinanceLink[];
  approvedBudgets: {
    id: string;
    title: string;
    fiscal_year: string;
    department_code: string | null;
    approved_limit: number;
    currency: string;
  }[];
  confirmedPayments: {
    id: string;
    payment_ref: string;
    payment_reference: string;
    amount: number;
    currency: string;
    payment_date: string | null;
  }[];
  assets: OpsAsset[];
  assetEvents: OpsAssetEvent[];
  items: OpsItem[];
  movements: OpsMovement[];
  suppliers: OpsSupplier[];
  procurement: OpsProcurement[];
  drivers: OpsDriver[];
  vehicles: OpsVehicle[];
  trips: OpsTrip[];
  fuel: OpsFuel[];
  maintenance: OpsMaintenance[];
  meetings: OpsMeeting[];
  actions: OpsAction[];
  policies: OpsPolicy[];
  policyVersions: OpsPolicyVersion[];
  acknowledgements: OpsAck[];
  contracts: OpsContract[];
  warnings: string[];
}

// ---------- Small helpers
/** Do not authorize Operations management from job-title text.
 * The database RPC and RLS policies are the source of truth.
 */

export function errText(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) {
    const m = String((e as { message: unknown }).message ?? "");
    if (m) return m;
  }
  return "Something went wrong. Please try again.";
}

export function todayIso(): string {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

/** Whole days from today to a YYYY-MM-DD date (negative when past). */
export function daysFromToday(date: string | null | undefined): number | null {
  if (!date) return null;
  const target = new Date(`${date}T00:00:00`).getTime();
  const today = new Date(`${todayIso()}T00:00:00`).getTime();
  return Math.round((target - today) / 86_400_000);
}

export function money(n: number | null | undefined, currency = "USD"): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  return `${currency} ${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function nullIfEmpty(v: string): string | null {
  const t = v.trim();
  return t ? t : null;
}

export function numOrNull(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, {
    dateStyle: "medium",
  });
}

export function labelOf(
  list: { value: string; label: string }[],
  value: string | null | undefined,
) {
  if (!value) return "—";
  return list.find((o) => o.value === value)?.label ?? value;
}

export function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/** Generates a permanent, readable reference for new records client-side hints. */
export function previewRef(prefix: string): string {
  return `${prefix}-${new Date().getFullYear()}-NEW`;
}

/** Runs a write and surfaces the outcome as a toast. Returns true on success. */
export async function dbWrite(
  op: PromiseLike<{ error: unknown }>,
  okMessage?: string,
): Promise<boolean> {
  const { error } = await op;
  if (error) {
    toast.error(errText(error));
    return false;
  }
  if (okMessage) toast.success(okMessage);
  return true;
}

/** A trip occupies its vehicle from departure until return (or one day if open). */
export function isTripActiveNow(
  t: Pick<OpsTrip, "status" | "departure_at" | "return_at">,
): boolean {
  if (t.status !== "approved" && t.status !== "in_progress") return false;
  const now = Date.now();
  const start = new Date(t.departure_at).getTime();
  const end = t.return_at ? new Date(t.return_at).getTime() : start + 86_400_000;
  return start <= now && now <= end;
}

// ---------- Workspace loader
export async function loadOpsWorkspace(): Promise<OpsWorkspace> {
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr) throw authErr;
  const userId = authData.user?.id ?? null;
  if (!userId) throw new Error("You are not signed in.");

  const { data: binding, error: bindErr } = await db
    .from("emis_staff_auth_bindings")
    .select("staff_id")
    .eq("auth_user_id", userId)
    .eq("is_active", true)
    .maybeSingle();
  if (bindErr) throw bindErr;

  const recent = (table: string, col = "created_at") =>
    db.from(table).select("*").order(col, { ascending: false }).limit(1000);
  const [managerRes, procurementPermission] = await Promise.all([
    db.rpc("ops_is_manager"),
    db.rpc("ops_can_manage_procurement"),
  ]);
  if (managerRes.error) throw managerRes.error;
  if (procurementPermission.error) throw procurementPermission.error;

  const [
    staffRes,
    deptRes,
    finRes,
    assetRes,
    evRes,
    itemRes,
    mvRes,
    supRes,
    prcRes,
    drvRes,
    vehRes,
    tripRes,
    fuelRes,
    mntRes,
    mtgRes,
    actRes,
    polRes,
    verRes,
    ackRes,
    ctrRes,
  ] = await Promise.all([
    db
      .from("emis_staff")
      .select("staff_id, full_name, position, department_code")
      .eq("status", "active")
      .order("full_name"),
    db.from("emis_departments").select("code, name").eq("status", "active").order("name"),
    db
      .from("emis_cross_dept_requests")
      .select("reference, title, amount, currency, status")
      .order("created_at", { ascending: false })
      .limit(500),
    recent("ops_assets"),
    recent("ops_asset_events"),
    recent("ops_inventory_items"),
    recent("ops_inventory_movements"),
    recent("ops_suppliers"),
    recent("ops_procurement_requests"),
    recent("ops_drivers"),
    recent("ops_vehicles"),
    recent("ops_trips"),
    recent("ops_fuel_records"),
    recent("ops_vehicle_maintenance"),
    recent("ops_meetings"),
    recent("ops_meeting_actions"),
    recent("ops_policies"),
    recent("ops_policy_versions"),
    recent("ops_policy_acknowledgements", "acknowledged_at"),
    recent("ops_contracts"),
  ]);

  const required = [
    staffRes,
    deptRes,
    assetRes,
    evRes,
    itemRes,
    mvRes,
    supRes,
    prcRes,
    drvRes,
    vehRes,
    tripRes,
    fuelRes,
    mntRes,
    mtgRes,
    actRes,
    polRes,
    verRes,
    ackRes,
    ctrRes,
  ];
  for (const r of required) {
    if (r.error) throw r.error;
  }

  const [budgetChoices, paymentChoices] =
    procurementPermission.data === true
      ? await Promise.all([
          db.rpc("ops_approved_budget_choices"),
          db.rpc("ops_confirmed_payment_choices"),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];
  if (budgetChoices.error) throw budgetChoices.error;
  if (paymentChoices.error) throw paymentChoices.error;

  const staff = (staffRes.data ?? []) as OpsStaffLite[];
  const staffId = (binding?.staff_id as string | undefined) ?? null;
  const mine = staffId ? staff.find((s) => s.staff_id === staffId) : undefined;

  const warnings: string[] = [];
  let finance: OpsFinanceLink[] = [];
  if (finRes.error) {
    warnings.push(`Finance requisitions could not be loaded: ${errText(finRes.error)}`);
  } else {
    finance = (finRes.data ?? []) as OpsFinanceLink[];
  }

  return {
    me: {
      userId,
      staffId,
      name: mine?.full_name ?? "",
      isManager: managerRes.data === true,
      canManageProcurement: procurementPermission.data === true,
    },
    departments: (deptRes.data ?? []) as { code: string; name: string }[],
    staff,
    finance,
    approvedBudgets: budgetChoices.data ?? [],
    confirmedPayments: paymentChoices.data ?? [],
    assets: (assetRes.data ?? []) as OpsAsset[],
    assetEvents: ((evRes.data ?? []) as any[]).map((e) => ({
      ...e,
      document: asArray<OpsDoc>(e.document),
    })),
    items: (itemRes.data ?? []) as OpsItem[],
    movements: (mvRes.data ?? []) as OpsMovement[],
    suppliers: ((supRes.data ?? []) as any[]).map((s) => ({
      ...s,
      documents: asArray<OpsDoc>(s.documents),
    })),
    procurement: ((prcRes.data ?? []) as any[]).map((p) => ({
      ...p,
      documents: asArray<OpsDoc>(p.documents),
      history: asArray<OpsHistoryEntry>(p.history),
    })),
    drivers: (drvRes.data ?? []) as OpsDriver[],
    vehicles: (vehRes.data ?? []) as OpsVehicle[],
    trips: (tripRes.data ?? []) as OpsTrip[],
    fuel: (fuelRes.data ?? []) as OpsFuel[],
    maintenance: (mntRes.data ?? []) as OpsMaintenance[],
    meetings: ((mtgRes.data ?? []) as any[]).map((m) => ({
      ...m,
      participants: asArray<OpsParticipant>(m.participants),
    })),
    actions: (actRes.data ?? []) as OpsAction[],
    policies: (polRes.data ?? []) as OpsPolicy[],
    policyVersions: (verRes.data ?? []) as OpsPolicyVersion[],
    acknowledgements: (ackRes.data ?? []) as OpsAck[],
    contracts: ((ctrRes.data ?? []) as any[]).map((c) => ({
      ...c,
      parties: asArray<{ name: string; role: string }>(c.parties),
      documents: asArray<OpsDoc>(c.documents),
    })),
    warnings,
  };
}

/** Loads the operations workspace; `reload` refreshes after writes. */
export function useOpsWorkspace() {
  const [ws, setWs] = useState<OpsWorkspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      setWs(await loadOpsWorkspace());
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ws, error, loading, reload };
}

// ---------- Documents (private bucket, signed-in user's folder)
export async function uploadOpsDocument(file: File, folder: string): Promise<OpsDoc> {
  const check = validateFile(file);
  if (!check.ok) throw new Error(check.error ?? "This file cannot be uploaded.");
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr) throw authErr;
  const uid = authData.user?.id;
  if (!uid) throw new Error("You are not signed in.");

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const path = `${uid}/ops/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
  const { error } = await supabase.storage.from(OPS_BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || "application/octet-stream",
  });
  if (error) throw error;

  return {
    name: file.name,
    storagePath: path,
    size: file.size,
    mimeType: file.type || "application/octet-stream",
    uploadedAt: new Date().toISOString(),
  };
}

export async function openOpsDocument(doc: OpsDoc): Promise<void> {
  const { data, error } = await supabase.storage
    .from(OPS_BUCKET)
    .createSignedUrl(doc.storagePath, 300);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? "Could not open this file.");
  window.open(data.signedUrl, "_blank", "noopener");
}
