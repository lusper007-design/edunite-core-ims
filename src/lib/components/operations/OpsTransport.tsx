import { HistoryView } from "@/lib/components/HistoryView";
/**
 * Vehicles & transport: fleet register, allocation, drivers, trip requests and schedule,
 * fuel and mileage, and maintenance. Conflict checks and odometer sync run in the database.
 * Forms live in OpsTransportForms.tsx.
 */
import { useMemo, useState } from "react";
import { Plus, Play, CheckCircle2, XCircle, Ban, Wrench, Fuel } from "lucide-react";
import type { OpsVehicle, OpsDriver, OpsTrip } from "./opsTypes";
import {
  DRIVER_STATUSES,
  MAINTENANCE_STATUSES,
  MAINTENANCE_TYPES,
  TRIP_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
} from "./opsTypes";
import {
  daysFromToday,
  db,
  dbWrite,
  formatDate,
  formatDateTime,
  isTripActiveNow,
  labelOf,
  money,
  type OpsWorkspace,
} from "./opsData";
import { btnPrimary, cardCls, Notice, OpsTable, useOpsAction } from "./opsUi";
import {
  AllocateForm,
  DriverForm,
  FuelForm,
  MaintenanceForm,
  TripCompleteForm,
  TripDecisionForm,
  TripRequestForm,
  VehicleForm,
} from "./OpsTransportForms";
import { StatusBadge } from "../ui-primitives";

type Tab = "fleet" | "trips" | "fuel" | "maintenance" | "drivers";
type TripFilter = "pending" | "schedule" | "history";

type ModalState =
  | { kind: "vehicle"; vehicle?: OpsVehicle }
  | { kind: "allocate"; vehicle: OpsVehicle }
  | { kind: "driver"; driver?: OpsDriver }
  | { kind: "trip" }
  | { kind: "decide"; trip: OpsTrip; mode: "approve" | "reject" }
  | { kind: "complete"; trip: OpsTrip }
  | { kind: "fuel" }
  | { kind: "maintenance" }
  | null;

const TABS: { id: Tab; label: string }[] = [
  { id: "fleet", label: "Fleet & availability" },
  { id: "trips", label: "Trip requests & schedule" },
  { id: "fuel", label: "Fuel & mileage" },
  { id: "maintenance", label: "Maintenance" },
  { id: "drivers", label: "Drivers" },
];

const linkBtn = "text-xs font-semibold text-primary hover:underline disabled:opacity-40";

export function OpsTransport({ ws, reload }: { ws: OpsWorkspace; reload: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>("fleet");
  const [tripFilter, setTripFilter] = useState<TripFilter>("pending");
  const [modal, setModal] = useState<ModalState>(null);
  const { busy, flash, run } = useOpsAction(reload);
  const manager = ws.me.isManager;

  const vehicleLabel = (id: string | null) => {
    const v = ws.vehicles.find((x) => x.id === id);
    return v ? `${v.registration_number} · ${v.make_model}` : "—";
  };
  const driverName = (id: string | null) => ws.drivers.find((d) => d.id === id)?.full_name ?? "—";
  const onTripNow = (vehicleId: string) =>
    ws.trips.some((t) => t.vehicle_id === vehicleId && isTripActiveNow(t));

  const serviceDue = (v: OpsVehicle) => {
    const days = daysFromToday(v.next_service_date);
    const byDate = days !== null && days <= 14;
    const byKm = v.next_service_km !== null && v.odometer_km >= v.next_service_km - 500;
    return byDate || byKm;
  };

  const stats = {
    available: ws.vehicles.filter((v) => v.status === "available" && !onTripNow(v.id)).length,
    pending: ws.trips.filter((t) => t.status === "requested").length,
    active: ws.trips.filter((t) => t.status === "in_progress" || isTripActiveNow(t)).length,
    serviceDue: ws.vehicles.filter(serviceDue).length,
    fuelCost: ws.fuel.reduce((s, f) => s + Number(f.cost ?? 0), 0),
  };

  const tripRows = useMemo(() => {
    if (tripFilter === "pending") return ws.trips.filter((t) => t.status === "requested");
    if (tripFilter === "schedule")
      return ws.trips
        .filter((t) => t.status === "approved" || t.status === "in_progress")
        .sort((a, b) => a.departure_at.localeCompare(b.departure_at));
    return ws.trips
      .filter((t) => ["completed", "rejected", "cancelled"].includes(t.status))
      .sort((a, b) => b.departure_at.localeCompare(a.departure_at));
  }, [ws.trips, tripFilter]);

  const quick = (table: string, id: string, patch: Record<string, unknown>, msg: string) =>
    run(async () => {
      const ok = await dbWrite(db.from(table).update(patch).eq("id", id));
      if (!ok) throw new Error("The change could not be saved.");
    }, msg);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Vehicles available now" value={stats.available} />
        <Stat label="Trips awaiting decision" value={stats.pending} />
        <Stat label="Trips active now" value={stats.active} />
        <Stat label="Vehicles due for service" value={stats.serviceDue} />
        <Stat label="Fuel spend (recorded)" value={money(stats.fuelCost)} />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {flash && <Notice tone={flash.tone} text={flash.text} />}

      {tab === "fleet" && (
        <div className={`${cardCls} p-4 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Availability reflects vehicle status and any trip running right now.
            </p>
            {manager && (
              <button
                type="button"
                className={btnPrimary}
                onClick={() => setModal({ kind: "vehicle" })}
              >
                <Plus className="h-4 w-4" /> Add vehicle
              </button>
            )}
          </div>
          <OpsTable
            empty="No vehicles registered yet."
            headers={[
              "Reference",
              "Vehicle",
              "Status",
              "Availability",
              "Allocated to",
              "Driver",
              "Odometer",
              "Service",
              "",
            ]}
            rows={ws.vehicles.map((v) => {
              const busyNow = onTripNow(v.id);
              const avail =
                v.status === "out_of_service" || v.status === "in_maintenance"
                  ? "Unavailable"
                  : busyNow
                    ? "On trip"
                    : v.status === "available"
                      ? "Available"
                      : "Allocated";
              return [
                <span key="r" className="font-mono text-xs">
                  {v.reference}
                </span>,
                <span key="v">
                  <span className="font-semibold">{v.make_model}</span>
                  <br />
                  <span className="text-xs text-muted-foreground">
                    {v.registration_number} · {labelOf(VEHICLE_TYPES, v.vehicle_type)}
                  </span>
                </span>,
                <StatusBadge key="s" status={labelOf(VEHICLE_STATUSES, v.status)} />,
                avail,
                [v.allocated_department, v.allocated_to_name].filter(Boolean).join(" · ") || "—",
                driverName(v.driver_id),
                `${Number(v.odometer_km).toLocaleString()} km`,
                <span key="sv" className={serviceDue(v) ? "font-semibold text-destructive" : ""}>
                  {v.next_service_date ? formatDate(v.next_service_date) : "—"}
                  {serviceDue(v) ? " · due" : ""}
                </span>,
                manager ? (
                  <span key="a" className="flex gap-3">
                    <button
                      type="button"
                      className={linkBtn}
                      onClick={() => setModal({ kind: "allocate", vehicle: v })}
                    >
                      Allocate
                    </button>
                    <button
                      type="button"
                      className={linkBtn}
                      onClick={() => setModal({ kind: "vehicle", vehicle: v })}
                    >
                      Edit
                    </button>
                  </span>
                ) : (
                  ""
                ),
              ];
            })}
          />
        </div>
      )}

      {tab === "trips" && (
        <div className={`${cardCls} p-4 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(
                [
                  { id: "pending", label: manager ? "Awaiting decision" : "My pending" },
                  { id: "schedule", label: "Schedule" },
                  { id: "history", label: "History" },
                ] as { id: TripFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTripFilter(f.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${tripFilter === f.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={btnPrimary}
              disabled={!ws.me.staffId}
              onClick={() => setModal({ kind: "trip" })}
            >
              <Plus className="h-4 w-4" /> Request trip
            </button>
          </div>
          <HistoryView
            section="transport"
            rows={tripRows}
            entry={(r) => String(r.id + "|" + r.status)}
            enabled={tripFilter === "history"}
          >
            {(visible) => (
              <OpsTable
                empty="No trips in this view."
                headers={[
                  "Reference",
                  "Purpose & destination",
                  "Requested by",
                  "Departure",
                  "Vehicle · driver",
                  "Status",
                  "Actions",
                ]}
                rows={visible.map((t) => {
                  const mine = t.requested_by_staff_id === ws.me.staffId;
                  return [
                    <span key="r" className="font-mono text-xs">
                      {t.reference}
                    </span>,
                    <span key="p">
                      <span className="font-semibold">{t.purpose}</span>
                      <br />
                      <span className="text-xs text-muted-foreground">
                        {t.destination} · {t.passengers} pax
                      </span>
                    </span>,
                    t.requested_by_name ?? "—",
                    formatDateTime(t.departure_at),
                    t.vehicle_id
                      ? `${vehicleLabel(t.vehicle_id)} · ${driverName(t.driver_id)}`
                      : "Not yet assigned",
                    <StatusBadge key="s" status={labelOf(TRIP_STATUSES, t.status)} />,
                    <span key="a" className="flex flex-wrap gap-3">
                      {manager && t.status === "requested" && (
                        <>
                          <button
                            type="button"
                            className={linkBtn}
                            onClick={() => setModal({ kind: "decide", trip: t, mode: "approve" })}
                          >
                            <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            className={linkBtn}
                            onClick={() => setModal({ kind: "decide", trip: t, mode: "reject" })}
                          >
                            <XCircle className="mr-1 inline h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      {manager && t.status === "approved" && (
                        <button
                          type="button"
                          className={linkBtn}
                          disabled={busy}
                          onClick={() =>
                            void quick(
                              "ops_trips",
                              t.id,
                              { status: "in_progress" },
                              "Trip started.",
                            )
                          }
                        >
                          <Play className="mr-1 inline h-3.5 w-3.5" />
                          Start
                        </button>
                      )}
                      {manager && t.status === "in_progress" && (
                        <button
                          type="button"
                          className={linkBtn}
                          onClick={() => setModal({ kind: "complete", trip: t })}
                        >
                          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                          Complete
                        </button>
                      )}
                      {mine && t.status === "requested" && (
                        <button
                          type="button"
                          className={linkBtn}
                          disabled={busy}
                          onClick={() =>
                            void quick(
                              "ops_trips",
                              t.id,
                              { status: "cancelled" },
                              "Trip request cancelled.",
                            )
                          }
                        >
                          <Ban className="mr-1 inline h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}
                      {t.decision_note && (
                        <span className="text-xs text-muted-foreground">{t.decision_note}</span>
                      )}
                    </span>,
                  ];
                })}
              />
            )}
          </HistoryView>
        </div>
      )}

      {tab === "fuel" && (
        <div className="space-y-4">
          <div className={`${cardCls} p-4 space-y-3`}>
            <h3 className="text-sm font-bold text-foreground">Mileage by vehicle</h3>
            <OpsTable
              empty="No vehicles registered yet."
              headers={[
                "Vehicle",
                "Odometer",
                "Km on completed trips",
                "Fuel (litres)",
                "Fuel cost",
                "Km per litre",
              ]}
              rows={ws.vehicles.map((v) => {
                const tripKm = ws.trips
                  .filter((t) => t.vehicle_id === v.id && t.status === "completed")
                  .reduce((s, t) => s + Number(t.distance_km ?? 0), 0);
                const fuel = ws.fuel.filter((f) => f.vehicle_id === v.id);
                const litres = fuel.reduce((s, f) => s + Number(f.litres ?? 0), 0);
                const cost = fuel.reduce((s, f) => s + Number(f.cost ?? 0), 0);
                return [
                  v.make_model,
                  `${Number(v.odometer_km).toLocaleString()} km`,
                  `${tripKm.toLocaleString()} km`,
                  litres ? litres.toFixed(1) : "—",
                  money(cost),
                  litres > 0 && tripKm > 0 ? (tripKm / litres).toFixed(2) : "—",
                ];
              })}
            />
          </div>
          <div className={`${cardCls} p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">Fuel records</h3>
              {manager && (
                <button
                  type="button"
                  className={btnPrimary}
                  onClick={() => setModal({ kind: "fuel" })}
                >
                  <Fuel className="h-4 w-4" /> Record fuel
                </button>
              )}
            </div>
            <OpsTable
              empty="No fuel recorded yet."
              headers={[
                "Date",
                "Vehicle",
                "Litres",
                "Cost",
                "Odometer",
                "Station",
                "Trip",
                "Recorded by",
              ]}
              rows={[...ws.fuel]
                .sort((a, b) => b.fuel_date.localeCompare(a.fuel_date))
                .map((f) => [
                  formatDate(f.fuel_date),
                  vehicleLabel(f.vehicle_id),
                  Number(f.litres).toFixed(1),
                  money(f.cost),
                  f.odometer_km != null ? `${Number(f.odometer_km).toLocaleString()} km` : "—",
                  f.station ?? "—",
                  ws.trips.find((t) => t.id === f.trip_id)?.reference ?? "—",
                  f.recorded_by_name ?? "—",
                ])}
            />
          </div>
        </div>
      )}

      {tab === "maintenance" && (
        <div className={`${cardCls} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Logging an open job marks the vehicle in maintenance; completing it returns the
              vehicle to service.
            </p>
            {manager && (
              <button
                type="button"
                className={btnPrimary}
                onClick={() => setModal({ kind: "maintenance" })}
              >
                <Wrench className="h-4 w-4" /> Log maintenance
              </button>
            )}
          </div>
          <OpsTable
            empty="No maintenance records yet."
            headers={[
              "Reference",
              "Date",
              "Vehicle",
              "Type",
              "Description",
              "Provider",
              "Cost",
              "Status",
              "",
            ]}
            rows={[...ws.maintenance]
              .sort((a, b) => b.service_date.localeCompare(a.service_date))
              .map((m) => [
                <span key="r" className="font-mono text-xs">
                  {m.reference}
                </span>,
                formatDate(m.service_date),
                vehicleLabel(m.vehicle_id),
                labelOf(MAINTENANCE_TYPES, m.maintenance_type),
                m.description ?? "—",
                m.provider ?? "—",
                money(m.cost),
                <StatusBadge key="s" status={labelOf(MAINTENANCE_STATUSES, m.status)} />,
                manager && m.status !== "completed" ? (
                  <button
                    key="a"
                    type="button"
                    className={linkBtn}
                    disabled={busy}
                    onClick={() =>
                      void quick(
                        "ops_vehicle_maintenance",
                        m.id,
                        { status: "completed" },
                        "Maintenance completed. Vehicle returned to service.",
                      )
                    }
                  >
                    Mark completed
                  </button>
                ) : (
                  ""
                ),
              ])}
          />
        </div>
      )}

      {tab === "drivers" && (
        <div className={`${cardCls} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Licence expiry is flagged within 30 days.
            </p>
            {manager && (
              <button
                type="button"
                className={btnPrimary}
                onClick={() => setModal({ kind: "driver" })}
              >
                <Plus className="h-4 w-4" /> Add driver
              </button>
            )}
          </div>
          <OpsTable
            empty="No drivers registered yet."
            headers={[
              "Reference",
              "Name",
              "Licence",
              "Class",
              "Licence expiry",
              "Phone",
              "Status",
              "Assigned vehicle",
              "",
            ]}
            rows={ws.drivers.map((d) => {
              const days = daysFromToday(d.license_expiry);
              const flag = days !== null && days <= 30;
              return [
                <span key="r" className="font-mono text-xs">
                  {d.reference}
                </span>,
                d.full_name,
                d.license_number,
                d.license_class ?? "—",
                <span key="e" className={flag ? "font-semibold text-destructive" : ""}>
                  {formatDate(d.license_expiry)}
                  {flag ? (days! < 0 ? " · expired" : " · expiring") : ""}
                </span>,
                d.phone ?? "—",
                <StatusBadge key="s" status={labelOf(DRIVER_STATUSES, d.status)} />,
                ws.vehicles.find((v) => v.driver_id === d.id)?.registration_number ?? "—",
                manager ? (
                  <button
                    key="a"
                    type="button"
                    className={linkBtn}
                    onClick={() => setModal({ kind: "driver", driver: d })}
                  >
                    Edit
                  </button>
                ) : (
                  ""
                ),
              ];
            })}
          />
        </div>
      )}

      {modal?.kind === "vehicle" && (
        <VehicleForm
          ws={ws}
          vehicle={modal.vehicle}
          onClose={() => setModal(null)}
          onSaved={reload}
        />
      )}
      {modal?.kind === "allocate" && (
        <AllocateForm
          ws={ws}
          vehicle={modal.vehicle}
          onClose={() => setModal(null)}
          onSaved={reload}
        />
      )}
      {modal?.kind === "driver" && (
        <DriverForm ws={ws} driver={modal.driver} onClose={() => setModal(null)} onSaved={reload} />
      )}
      {modal?.kind === "trip" && (
        <TripRequestForm ws={ws} onClose={() => setModal(null)} onSaved={reload} />
      )}
      {modal?.kind === "decide" && (
        <TripDecisionForm
          ws={ws}
          trip={modal.trip}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onSaved={reload}
        />
      )}
      {modal?.kind === "complete" && (
        <TripCompleteForm trip={modal.trip} onClose={() => setModal(null)} onSaved={reload} />
      )}
      {modal?.kind === "fuel" && (
        <FuelForm ws={ws} onClose={() => setModal(null)} onSaved={reload} />
      )}
      {modal?.kind === "maintenance" && (
        <MaintenanceForm ws={ws} onClose={() => setModal(null)} onSaved={reload} />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={`${cardCls} p-4`}>
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-bold text-foreground">{value}</div>
    </div>
  );
}
