"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Car,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Play,
  SquareCheck,
  Star,
  Users,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { PinMap, type MapPinItem } from "@/components/locations/PinMap";
import { RequestSeatPanel } from "@/components/requests/RequestSeatPanel";
import {
  cancelRide,
  completeRide,
  getRideDetails,
  listRidePassengers,
  startRide,
  updateRide,
  type ConfirmedPassengerItem,
  type RideDetail,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  Scheduled: "border-[#2563a8]/30 bg-[#e5effa] text-[#2563a8]",
  InProgress: "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]",
  Completed: "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]",
  Cancelled: "border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]",
};

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function RideDetailPage() {
  const params = useParams<{ id: string }>();
  const rideId = Number(params.id);
  const { user } = useAuth();

  const [ride, setRide] = useState<RideDetail | null>(null);
  const [passengers, setPassengers] = useState<ConfirmedPassengerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Driver edit state
  const [editing, setEditing] = useState(false);
  const [editDeparture, setEditDeparture] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDetour, setEditDetour] = useState(3000);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!Number.isFinite(rideId) || rideId <= 0) {
        setError("Invalid ride ID.");
        setLoading(false);
        return;
      }
      try {
        const detail = await getRideDetails(rideId);
        if (!active) return;
        setRide(detail);
        setEditDeparture(toLocalInputValue(detail.departure_time));
        setEditPrice(String(detail.price_per_seat));
        setEditDetour(detail.max_detour_m);

        if (user && user.user_id === detail.driver_id) {
          const pax = await listRidePassengers(rideId).catch(() => []);
          if (active) setPassengers(pax);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load ride.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [rideId, user]);

  const mapData = useMemo(() => {
    if (!ride) return { pins: [] as MapPinItem[], routePoints: [] as Array<[number, number]> };
    const ordered = [
      ride.origin,
      ...ride.waypoints.map((w) => w.location),
      ride.destination,
    ];
    const pins: MapPinItem[] = ordered.map((pt) => ({
      id: pt.location_id,
      name: pt.name,
      lat: pt.latitude,
      lon: pt.longitude,
      isCampus: pt.is_campus,
    }));
    const routePoints: Array<[number, number]> = ordered.map((pt) => [
      pt.latitude,
      pt.longitude,
    ]);
    return { pins, routePoints };
  }, [ride]);

  if (!user) return null;

  const isDriver = ride ? user.user_id === ride.driver_id : false;

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!ride) return;
    setError(null);
    setActionMsg(null);
    setBusyAction(true);
    try {
      const updated = await updateRide(ride.ride_id, {
        departure_time: new Date(editDeparture).toISOString(),
        price_per_seat: Number(editPrice),
        max_detour_m: Number(editDetour),
      });
      setRide(updated);
      setEditing(false);
      setActionMsg("Ride details updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update ride.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLifecycle(action: "start" | "complete" | "cancel") {
    if (!ride) return;
    setError(null);
    setActionMsg(null);
    setBusyAction(true);
    try {
      const updated =
        action === "start"
          ? await startRide(ride.ride_id)
          : action === "complete"
            ? await completeRide(ride.ride_id)
            : await cancelRide(ride.ride_id);
      setRide(updated);
      setActionMsg(
        action === "start"
          ? "Ride is now In Progress."
          : action === "complete"
            ? "Ride marked as Completed."
            : "Ride cancelled."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lifecycle action failed.");
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/rides/mine"
        className="btn-press inline-flex items-center gap-2 text-sm font-semibold text-[#3c5072] hover:text-[#172a46]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to My Rides</span>
      </Link>

      {loading ? (
        <div className="h-72 animate-pulse rounded-2xl border-2 border-[#172a46] bg-[#f2f7fc]" />
      ) : error && !ride ? (
        <div className="rounded-2xl border-2 border-[#c2343f] bg-[#fce7e9] p-6 text-sm font-semibold text-[#c2343f]">
          {error}
        </div>
      ) : ride ? (
        <>
          {error && (
            <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
              {error}
            </div>
          )}
          {actionMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[#1d7a46]/30 bg-[#e1f3e8] px-4 py-3 text-sm font-semibold text-[#1d7a46]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionMsg}</span>
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
            {/* Left: Overview, Route Timeline & Passengers */}
            <div className="space-y-6">
              <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46] md:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#d6e8f5] pb-5">
                  <div>
                    <span
                      className={cn(
                        "inline-block rounded-full border px-3 py-0.5 text-xs font-bold",
                        STATUS_STYLES[ride.status] ||
                          "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]"
                      )}
                    >
                      {ride.status}
                    </span>
                    <h1 className="font-display mt-3 text-2xl font-bold text-[#172a46] sm:text-3xl">
                      {ride.origin.name} → {ride.destination.name}
                    </h1>
                    <p className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-[#3c5072]">
                      <CalendarClock className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                      <span>
                        {new Date(ride.departure_time).toLocaleString(undefined, {
                          weekday: "long",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] px-4 py-3 text-right">
                    <p className="font-display text-2xl font-bold text-[#172a46]">
                      PKR {ride.price_per_seat.toFixed(0)}
                    </p>
                    <p className="text-xs font-semibold text-[#5a6a84]">
                      per seat · {ride.available_seats}/{ride.total_seats} left
                    </p>
                  </div>
                </div>

                {/* Ordered Stop Timeline */}
                <div className="mt-6 space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                    Corridor Stops
                    {ride.route_distance_m
                      ? ` · ${(ride.route_distance_m / 1000).toFixed(1)} km route`
                      : ""}
                    {` · Max detour ${(ride.max_detour_m / 1000).toFixed(1)} km`}
                  </h2>

                  <ol className="space-y-2.5 border-l-2 border-[#b3cbe2] pl-4">
                    <li className="flex items-center gap-2 text-sm font-bold text-[#172a46]">
                      <MapPin className="h-4 w-4 shrink-0 text-[#2563a8]" aria-hidden="true" />
                      <span>{ride.origin.name}</span>
                      <span className="text-xs font-normal text-[#5a6a84]">(Origin)</span>
                    </li>
                    {ride.waypoints.map((wp) => (
                      <li
                        key={wp.waypoint_id}
                        className="flex items-center gap-2 text-sm font-medium text-[#3c5072]"
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#5a6a84]" aria-hidden="true" />
                        <span>{wp.location.name}</span>
                        {wp.eta_offset_min !== null && (
                          <span className="rounded bg-[#f2f7fc] px-1.5 py-0.5 text-[11px] font-semibold text-[#5a6a84]">
                            +{wp.eta_offset_min} min
                          </span>
                        )}
                      </li>
                    ))}
                    <li className="flex items-center gap-2 text-sm font-bold text-[#1d7a46]">
                      <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{ride.destination.name}</span>
                      <span className="text-xs font-normal text-[#5a6a84]">(Destination)</span>
                    </li>
                  </ol>
                </div>
              </section>

              {/* Driver Control Room or Passenger Request Panel */}
              {!isDriver && <RequestSeatPanel ride={ride} />}

              {isDriver && (
                <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-bold text-[#172a46]">
                      Driver Controls
                    </h2>

                    <div className="flex flex-wrap gap-2">
                      {ride.status === "Scheduled" && (
                        <>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => setEditing((prev) => !prev)}
                            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#b3cbe2] bg-white px-3 text-xs font-semibold text-[#172a46] hover:border-[#172a46]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{editing ? "Close Edit" : "Edit Ride"}</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleLifecycle("start")}
                            className="btn-press btn-hl-yellow inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#f7e64a] px-3.5 text-xs font-bold text-[#172a46]"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Start Ride</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleLifecycle("cancel")}
                            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9]/60 px-3 text-xs font-semibold text-[#c2343f] hover:bg-[#fce7e9]"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Cancel Ride</span>
                          </button>
                        </>
                      )}

                      {ride.status === "InProgress" && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleLifecycle("complete")}
                          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1d7a46] px-4 text-xs font-bold text-white"
                        >
                          <SquareCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Complete Ride</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {editing && ride.status === "Scheduled" && (
                    <form
                      onSubmit={handleSaveEdit}
                      className="mt-5 grid gap-4 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-4 sm:grid-cols-3"
                    >
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold uppercase text-[#3c5072]">
                          Departure
                        </span>
                        <input
                          type="datetime-local"
                          required
                          value={editDeparture}
                          onChange={(e) => setEditDeparture(e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#b3cbe2] bg-white px-2.5 text-xs font-semibold text-[#172a46]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold uppercase text-[#3c5072]">
                          Price (PKR)
                        </span>
                        <input
                          type="number"
                          min={0}
                          required
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#b3cbe2] bg-white px-2.5 text-xs font-semibold text-[#172a46]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold uppercase text-[#3c5072]">
                          Max Detour ({(editDetour / 1000).toFixed(1)} km)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={15000}
                          step={500}
                          value={editDetour}
                          onChange={(e) => setEditDetour(Number(e.target.value))}
                          className="mt-2 w-full accent-[#172a46]"
                        />
                      </label>
                      <div className="flex justify-end sm:col-span-3">
                        <button
                          type="submit"
                          disabled={busyAction}
                          className="btn-press btn-primary-navy h-9 rounded-lg bg-[#172a46] px-4 text-xs font-semibold text-white"
                        >
                          {busyAction ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Confirmed Passengers Manifest */}
                  <div className="mt-6 border-t border-[#d6e8f5] pt-5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[#172a46]">
                      <Users className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                      <span>Confirmed Passengers ({passengers.length})</span>
                    </h3>

                    {passengers.length === 0 ? (
                      <p className="mt-2 text-xs text-[#5a6a84]">
                        No confirmed passengers yet. Incoming seat requests appear in Requests.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2.5">
                        {passengers.map((p) => (
                          <li
                            key={p.ride_passenger_id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-3.5 text-sm"
                          >
                            <div>
                              <Link
                                href={`/users/${p.passenger_id}`}
                                className="font-display font-bold text-[#172a46] hover:underline"
                              >
                                {p.full_name}
                              </Link>
                              <p className="text-xs text-[#3c5072]">
                                {p.pickup.name} → {p.dropoff.name} · {p.seats_booked}{" "}
                                {p.seats_booked === 1 ? "seat" : "seats"} (PKR {p.fare_amount})
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {p.phone && (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-[#b3cbe2] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#172a46]">
                                  <Phone className="h-3 w-3" aria-hidden="true" />
                                  {p.phone}
                                </span>
                              )}
                              <Link
                                href={`/chat?recipientId=${p.passenger_id}&rideId=${ride.ride_id}&name=${encodeURIComponent(p.full_name)}`}
                                className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[#172a46] bg-[#f7e64a] px-2.5 py-1 text-xs font-bold text-[#172a46]"
                              >
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Message</span>
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Right: Map, Driver & Vehicle Info */}
            <aside className="space-y-6">
              <div className="rounded-2xl border border-[#d6e8f5] bg-white p-4">
                <h2 className="font-display mb-3 text-base font-bold text-[#172a46]">
                  Corridor Map
                </h2>
                <PinMap
                  center={[ride.origin.latitude, ride.origin.longitude]}
                  pins={mapData.pins}
                  routePoints={mapData.routePoints}
                  className="h-[260px] w-full"
                />
              </div>

              <div className="rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-5 space-y-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                    Driver
                  </span>
                  <div className="mt-1 flex items-center justify-between">
                    <Link
                      href={`/users/${ride.driver_id}`}
                      className="font-display text-lg font-bold text-[#172a46] hover:underline"
                    >
                      {ride.driver_name}
                    </Link>
                    {ride.driver_rating !== null && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#9a5b06]">
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        {ride.driver_rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  {!isDriver && (
                    <Link
                      href={`/chat?recipientId=${ride.driver_id}&rideId=${ride.ride_id}&name=${encodeURIComponent(ride.driver_name)}`}
                      className="btn-press btn-outline-paper mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#172a46] bg-white px-3 text-xs font-bold text-[#172a46]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Message Driver</span>
                    </Link>
                  )}
                </div>

                <div className="border-t border-[#d6e8f5] pt-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                    Vehicle
                  </span>
                  <div className="mt-1 flex items-center justify-between">
                    <p className="flex items-center gap-2 text-sm font-bold text-[#172a46]">
                      <Car className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                      <span>
                        {ride.vehicle_make_model}
                        {ride.vehicle_color ? ` (${ride.vehicle_color})` : ""}
                      </span>
                    </p>
                    <span className="rounded border border-[#b3cbe2] bg-white px-2 py-0.5 font-mono text-xs font-bold uppercase text-[#172a46]">
                      {ride.vehicle_plate_number}
                    </span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
