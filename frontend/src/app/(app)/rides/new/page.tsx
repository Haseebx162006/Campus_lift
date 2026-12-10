"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Car,
  Plus,
  Route,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { LocationPicker } from "@/components/locations/LocationPicker";
import { PinMap, type MapPinItem } from "@/components/locations/PinMap";
import {
  createRide,
  listCampusLocations,
  listNearbyLocations,
  listVehicles,
  type LocationItem,
  type Vehicle,
} from "@/lib/api";

interface DraftWaypoint {
  key: string;
  location: LocationItem | null;
  etaOffsetMin: string;
}

function defaultDepartureLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function OfferRidePage() {
  const router = useRouter();
  const { user } = useAuth();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [vehicleId, setVehicleId] = useState<number | "">("");
  const [origin, setOrigin] = useState<LocationItem | null>(null);
  const [destination, setDestination] = useState<LocationItem | null>(null);
  const [waypoints, setWaypoints] = useState<DraftWaypoint[]>([]);
  const [departureLocal, setDepartureLocal] = useState(defaultDepartureLocal);
  const [totalSeats, setTotalSeats] = useState(3);
  const [pricePerSeat, setPricePerSeat] = useState("150");
  const [maxDetourM, setMaxDetourM] = useState(3000);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [vList, campuses, nearby] = await Promise.all([
          listVehicles(),
          listCampusLocations(),
          listNearbyLocations(31.4025, 74.2125, 50000),
        ]);
        if (!active) return;

        const activeVehicles = vList.filter((v) => v.is_active);
        setVehicles(activeVehicles);
        if (activeVehicles.length > 0) {
          setVehicleId(activeVehicles[0].vehicle_id);
          setTotalSeats(Math.min(3, activeVehicles[0].passenger_seats));
        }

        const merged = new Map<number, LocationItem>();
        for (const c of campuses) merged.set(c.location_id, c);
        for (const n of nearby) {
          if (!merged.has(n.location_id)) merged.set(n.location_id, n);
        }
        const allLocs = Array.from(merged.values());
        setLocations(allLocs);

        // Pre-select first campus gate as destination if available
        const firstCampus = campuses[0] ?? null;
        if (firstCampus) setDestination(firstCampus);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load vehicles or locations.");
        }
      } finally {
        if (active) setLoadingInit(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.vehicle_id === Number(vehicleId)) ?? null,
    [vehicles, vehicleId]
  );

  const maxVehicleSeats = selectedVehicle ? selectedVehicle.passenger_seats : 8;

  const routeMapData = useMemo(() => {
    const ordered: LocationItem[] = [];
    if (origin) ordered.push(origin);
    for (const wp of waypoints) {
      if (wp.location) ordered.push(wp.location);
    }
    if (destination) ordered.push(destination);

    const pins: MapPinItem[] = ordered.map((l) => ({
      id: l.location_id,
      name: l.name,
      lat: l.latitude,
      lon: l.longitude,
      isCampus: l.is_campus,
    }));
    const routePoints: Array<[number, number]> = ordered.map((l) => [
      l.latitude,
      l.longitude,
    ]);
    return { pins, routePoints };
  }, [origin, waypoints, destination]);

  function handleLocationCreated(loc: LocationItem) {
    setLocations((prev) => [loc, ...prev]);
  }

  function addWaypoint() {
    setWaypoints((prev) => [
      ...prev,
      { key: `${Date.now()}-${Math.random()}`, location: null, etaOffsetMin: "" },
    ]);
  }

  function removeWaypoint(key: string) {
    setWaypoints((prev) => prev.filter((w) => w.key !== key));
  }

  function moveWaypoint(index: number, delta: -1 | 1) {
    setWaypoints((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!vehicleId) {
      setError("Select an active vehicle.");
      return;
    }
    if (!origin || !destination) {
      setError("Select both an origin and a destination.");
      return;
    }
    if (origin.location_id === destination.location_id) {
      setError("Origin and destination must be different.");
      return;
    }

    const chosenWaypoints = waypoints.filter((w) => w.location !== null);
    const allIds = [
      origin.location_id,
      ...chosenWaypoints.map((w) => w.location!.location_id),
      destination.location_id,
    ];
    if (new Set(allIds).size !== allIds.length) {
      setError("Origin, waypoints, and destination cannot repeat the same location.");
      return;
    }

    const departureDate = new Date(departureLocal);
    if (Number.isNaN(departureDate.getTime())) {
      setError("Enter a valid departure date and time.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createRide({
        vehicle_id: Number(vehicleId),
        origin_location_id: origin.location_id,
        destination_location_id: destination.location_id,
        waypoints: chosenWaypoints.map((w) => ({
          location_id: w.location!.location_id,
          eta_offset_min: w.etaOffsetMin.trim() ? Number(w.etaOffsetMin) : null,
        })),
        departure_time: departureDate.toISOString(),
        total_seats: Math.min(Number(totalSeats), maxVehicleSeats),
        price_per_seat: Number(pricePerSeat),
        max_detour_m: Number(maxDetourM),
      });
      router.push(`/rides/${created.ride_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish ride.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) return null;

  if (!user.can_drive) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border-2 border-[#172a46] bg-white p-8 shadow-[4px_4px_0_#172a46]">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f7e64a] text-[#172a46]">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="font-display mt-4 text-2xl font-bold text-[#172a46]">
          Driver Mode Required
        </h1>
        <p className="mt-2 text-base text-[#3c5072]">
          To publish a corridor ride, first register an active vehicle in your garage and enable Driver Mode on your profile.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/vehicles"
            className="btn-press btn-hl-yellow inline-flex h-11 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
          >
            <Car className="h-4 w-4" aria-hidden="true" />
            <span>Go to Vehicles Garage</span>
          </Link>
          <Link
            href="/profile"
            className="btn-press btn-outline-paper inline-flex h-11 items-center gap-2 rounded-xl border border-[#b3cbe2] bg-white px-5 text-sm font-semibold text-[#172a46]"
          >
            <span>Profile Settings</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-[#d6e8f5] pb-6">
        <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
          Publish Corridor Ride
        </p>
        <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
          Offer a <span className="hl-mark">campus ride</span>
        </h1>
        <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
          Define your origin, optional stops, and campus gate destination. The backend computes your road polyline via OSRM so corridor passengers can match automatically.
        </p>
      </div>

      {loadingInit ? (
        <div className="h-64 animate-pulse rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]" />
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-8 text-center">
          <p className="font-display text-lg font-bold text-[#172a46]">
            No active vehicles available
          </p>
          <p className="mt-1 text-sm text-[#3c5072]">
            Activate or register a vehicle before publishing a ride.
          </p>
          <Link
            href="/vehicles"
            className="btn-press btn-hl-yellow mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
          >
            <span>Open Vehicles Garage</span>
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46] md:p-8"
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Vehicle *
                </span>
                <select
                  value={vehicleId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setVehicleId(id);
                    const found = vehicles.find((v) => v.vehicle_id === id);
                    if (found && totalSeats > found.passenger_seats) {
                      setTotalSeats(found.passenger_seats);
                    }
                  }}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-semibold text-[#172a46] outline-none focus:border-[#172a46]"
                >
                  {vehicles.map((v) => (
                    <option key={v.vehicle_id} value={v.vehicle_id}>
                      {v.make_model} ({v.plate_number}) — {v.passenger_seats} seats
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Departure Date &amp; Time *
                </span>
                <input
                  type="datetime-local"
                  required
                  value={departureLocal}
                  onChange={(e) => setDepartureLocal(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-semibold text-[#172a46] outline-none focus:border-[#172a46]"
                />
              </label>
            </div>

            <div className="space-y-4 rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]/60 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display flex items-center gap-2 text-base font-bold text-[#172a46]">
                  <Route className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                  <span>Route &amp; Ordered Waypoints</span>
                </h2>
                <button
                  type="button"
                  onClick={addWaypoint}
                  className="btn-press inline-flex items-center gap-1 rounded-lg border border-[#b3cbe2] bg-white px-2.5 py-1 text-xs font-bold text-[#172a46] hover:border-[#172a46]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Stop</span>
                </button>
              </div>

              <LocationPicker
                label="Origin *"
                value={origin}
                onChange={setOrigin}
                locations={locations}
                onLocationCreated={handleLocationCreated}
                excludeLocationId={destination?.location_id}
                placeholder="Select starting point..."
              />

              {waypoints.map((wp, idx) => (
                <div
                  key={wp.key}
                  className="space-y-3 rounded-xl border border-[#b3cbe2] bg-white p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                      Stop #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveWaypoint(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move stop up"
                        className="rounded p-1 text-[#5a6a84] hover:bg-[#f2f7fc] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveWaypoint(idx, 1)}
                        disabled={idx === waypoints.length - 1}
                        aria-label="Move stop down"
                        className="rounded p-1 text-[#5a6a84] hover:bg-[#f2f7fc] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeWaypoint(wp.key)}
                        aria-label="Remove stop"
                        className="rounded p-1 text-[#c2343f] hover:bg-[#fce7e9]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_130px]">
                    <LocationPicker
                      label="Stop Location"
                      value={wp.location}
                      onChange={(loc) =>
                        setWaypoints((prev) =>
                          prev.map((item) =>
                            item.key === wp.key ? { ...item, location: loc } : item
                          )
                        )
                      }
                      locations={locations}
                      onLocationCreated={handleLocationCreated}
                      placeholder="Choose intermediate stop..."
                    />
                    <label className="block space-y-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                        ETA (min)
                      </span>
                      <input
                        type="number"
                        min={0}
                        placeholder="e.g. 20"
                        value={wp.etaOffsetMin}
                        onChange={(e) =>
                          setWaypoints((prev) =>
                            prev.map((item) =>
                              item.key === wp.key
                                ? { ...item, etaOffsetMin: e.target.value }
                                : item
                            )
                          )
                        }
                        className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm font-medium text-[#172a46]"
                      />
                    </label>
                  </div>
                </div>
              ))}

              <LocationPicker
                label="Destination *"
                value={destination}
                onChange={setDestination}
                locations={locations}
                onLocationCreated={handleLocationCreated}
                excludeLocationId={origin?.location_id}
                placeholder="Select campus gate or destination..."
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Seats Offered (1–{maxVehicleSeats}) *
                </span>
                <input
                  type="number"
                  required
                  min={1}
                  max={maxVehicleSeats}
                  value={totalSeats}
                  onChange={(e) => setTotalSeats(Number(e.target.value))}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-semibold text-[#172a46]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Price / Seat (PKR) *
                </span>
                <input
                  type="number"
                  required
                  min={0}
                  step="10"
                  value={pricePerSeat}
                  onChange={(e) => setPricePerSeat(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-semibold text-[#172a46]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Max Detour: {(maxDetourM / 1000).toFixed(1)} km
                </span>
                <input
                  type="range"
                  min={0}
                  max={15000}
                  step={500}
                  value={maxDetourM}
                  onChange={(e) => setMaxDetourM(Number(e.target.value))}
                  className="mt-3 w-full accent-[#172a46]"
                />
              </label>
            </div>

            {error && (
              <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-press btn-hl-yellow inline-flex h-12 items-center gap-2 rounded-xl bg-[#f7e64a] px-6 text-sm font-bold text-[#172a46] disabled:opacity-50"
              >
                <span>{submitting ? "Publishing Ride..." : "Publish Corridor Ride"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-[#d6e8f5] bg-white p-4">
              <h2 className="font-display mb-3 text-base font-bold text-[#172a46]">
                Route Preview
              </h2>
              <PinMap
                center={[31.4025, 74.2125]}
                pins={routeMapData.pins}
                routePoints={routeMapData.routePoints}
                className="h-[320px] w-full"
              />
              <p className="mt-3 text-xs leading-relaxed text-[#5a6a84]">
                Dashed line shows stop order. Upon publishing, CampusLift builds your exact road polyline and indexes it for spatial matching.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
