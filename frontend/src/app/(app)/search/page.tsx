"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Compass,
  Filter,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { LocationPicker } from "@/components/locations/LocationPicker";
import { PinMap, type MapPinItem } from "@/components/locations/PinMap";
import { MatchScoreCard } from "@/components/matching/MatchScoreCard";
import {
  browseRides,
  listCampusLocations,
  listNearbyLocations,
  searchMatchingRides,
  type LocationItem,
  type MatchResultItem,
  type RideSummary,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type SearchMode = "corridor" | "browse";

function defaultDesiredTime(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function SearchRidesPage() {
  const [mode, setMode] = useState<SearchMode>("corridor");
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [loadingLocs, setLoadingLocs] = useState(true);

  // Corridor match state
  const [pickup, setPickup] = useState<LocationItem | null>(null);
  const [dropoff, setDropoff] = useState<LocationItem | null>(null);
  const [desiredDeparture, setDesiredDeparture] = useState(defaultDesiredTime);
  const [seatsRequested, setSeatsRequested] = useState(1);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<MatchResultItem[] | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchResultItem | null>(null);

  // Browse rides state
  const [towardCampus, setTowardCampus] = useState(true);
  const [minSeats, setMinSeats] = useState(1);
  const [radiusM, setRadiusM] = useState(15000);
  const [useOriginFilter, setUseOriginFilter] = useState(false);
  const [originFilter, setOriginFilter] = useState<LocationItem | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [browseList, setBrowseList] = useState<RideSummary[]>([]);
  const [offset, setOffset] = useState(0);
  const limit = 12;

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [campuses, nearby] = await Promise.all([
          listCampusLocations(),
          listNearbyLocations(31.4025, 74.2125, 50000),
        ]);
        if (!active) return;

        const merged = new Map<number, LocationItem>();
        for (const c of campuses) merged.set(c.location_id, c);
        for (const n of nearby) {
          if (!merged.has(n.location_id)) merged.set(n.location_id, n);
        }
        const all = Array.from(merged.values());
        setLocations(all);
        if (campuses[0]) setDropoff(campuses[0]);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load locations.");
        }
      } finally {
        if (active) setLoadingLocs(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  async function handleCorridorSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!pickup || !dropoff) {
      setError("Select both a pickup and a drop-off location.");
      return;
    }

    setSearching(true);
    try {
      const res = await searchMatchingRides({
        pickup: { latitude: pickup.latitude, longitude: pickup.longitude },
        dropoff: { latitude: dropoff.latitude, longitude: dropoff.longitude },
        desired_departure: new Date(desiredDeparture).toISOString(),
        seats_requested: Number(seatsRequested),
      });
      setMatches(res.matches);
      setSelectedMatch(res.matches[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Corridor search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function runBrowse(nextOffset = 0) {
    setError(null);
    setBrowsing(true);
    try {
      const list = await browseRides({
        toward_campus: towardCampus,
        min_seats: minSeats,
        origin_lat: useOriginFilter && originFilter ? originFilter.latitude : undefined,
        origin_lon: useOriginFilter && originFilter ? originFilter.longitude : undefined,
        radius_m: useOriginFilter && originFilter ? radiusM : undefined,
        limit,
        offset: nextOffset,
      });
      setBrowseList(list);
      setOffset(nextOffset);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rides.");
    } finally {
      setBrowsing(false);
    }
  }

  const mapView = useMemo(() => {
    const pins: MapPinItem[] = [];
    const routePoints: Array<[number, number]> = [];

    if (pickup) {
      pins.push({
        id: pickup.location_id,
        name: `Pickup: ${pickup.name}`,
        lat: pickup.latitude,
        lon: pickup.longitude,
        isCampus: pickup.is_campus,
      });
    }
    if (dropoff) {
      pins.push({
        id: dropoff.location_id + 100000,
        name: `Drop-off: ${dropoff.name}`,
        lat: dropoff.latitude,
        lon: dropoff.longitude,
        isCampus: dropoff.is_campus,
      });
    }
    if (selectedMatch) {
      pins.push({
        id: selectedMatch.ride_id + 200000,
        name: `Driver Origin: ${selectedMatch.origin.name}`,
        lat: selectedMatch.origin.latitude,
        lon: selectedMatch.origin.longitude,
      });
      pins.push({
        id: selectedMatch.ride_id + 300000,
        name: `Driver Dest: ${selectedMatch.destination.name}`,
        lat: selectedMatch.destination.latitude,
        lon: selectedMatch.destination.longitude,
        isCampus: true,
      });
      routePoints.push(
        [selectedMatch.origin.latitude, selectedMatch.origin.longitude],
        [selectedMatch.destination.latitude, selectedMatch.destination.longitude]
      );
    }

    const center: [number, number] = pickup
      ? [pickup.latitude, pickup.longitude]
      : [31.4025, 74.2125];

    return { pins, routePoints, center };
  }, [pickup, dropoff, selectedMatch]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Two-Stage Spatial Matching
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            Find a <span className="hl-mark">corridor ride</span>
          </h1>
          <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
            Match against real driver road polylines scored on pickup offset, corridor overlap, detour limit, and departure window.
          </p>
        </div>

        <div className="inline-flex shrink-0 rounded-xl border-2 border-[#172a46] bg-white p-1">
          <button
            type="button"
            onClick={() => setMode("corridor")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
              mode === "corridor"
                ? "bg-[#f7e64a] text-[#172a46]"
                : "text-[#3c5072] hover:text-[#172a46]"
            )}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Corridor Match</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("browse");
              if (browseList.length === 0) runBrowse(0);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
              mode === "browse"
                ? "bg-[#f7e64a] text-[#172a46]"
                : "text-[#3c5072] hover:text-[#172a46]"
            )}
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Browse Scheduled</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
          {error}
        </div>
      )}

      {mode === "corridor" ? (
        <div className="grid gap-8 lg:grid-cols-[400px_minmax(0,1fr)]">
          {/* Left: Search Form + Map */}
          <div className="space-y-5">
            <form
              onSubmit={handleCorridorSearch}
              className="space-y-4 rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]"
            >
              {loadingLocs ? (
                <p className="text-sm text-[#5a6a84]">Loading locations...</p>
              ) : (
                <>
                  <LocationPicker
                    label="Pickup Point *"
                    value={pickup}
                    onChange={setPickup}
                    locations={locations}
                    onLocationCreated={(loc) => setLocations((prev) => [loc, ...prev])}
                    excludeLocationId={dropoff?.location_id}
                    placeholder="Where should the driver pick you up?"
                  />

                  <LocationPicker
                    label="Drop-off Point *"
                    value={dropoff}
                    onChange={setDropoff}
                    locations={locations}
                    onLocationCreated={(loc) => setLocations((prev) => [loc, ...prev])}
                    excludeLocationId={pickup?.location_id}
                    placeholder="Campus gate or destination..."
                  />
                </>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                    Desired Time *
                  </span>
                  <input
                    type="datetime-local"
                    required
                    value={desiredDeparture}
                    onChange={(e) => setDesiredDeparture(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3 text-xs font-semibold text-[#172a46]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                    Seats Needed (1–4)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    required
                    value={seatsRequested}
                    onChange={(e) => setSeatsRequested(Number(e.target.value))}
                    className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm font-semibold text-[#172a46]"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={searching || loadingLocs}
                className="btn-press btn-hl-yellow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46] disabled:opacity-50"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>{searching ? "Matching Corridors..." : "Search Matching Rides"}</span>
              </button>
            </form>

            <div className="rounded-2xl border border-[#d6e8f5] bg-white p-4">
              <h2 className="font-display mb-2.5 text-sm font-bold text-[#172a46]">
                Spatial Corridor Preview
              </h2>
              <PinMap
                center={mapView.center}
                pins={mapView.pins}
                routePoints={mapView.routePoints}
                className="h-[260px] w-full"
              />
            </div>
          </div>

          {/* Right: Ranked Match Results */}
          <div className="space-y-4">
            {matches === null ? (
              <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
                <Sparkles className="mx-auto h-10 w-10 text-[#2563a8]" aria-hidden="true" />
                <h2 className="font-display mt-3 text-xl font-bold text-[#172a46]">
                  Ready to score corridors
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
                  Choose your pickup, drop-off, and departure window on the left to rank compatible drivers.
                </p>
              </div>
            ) : matches.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
                <h2 className="font-display text-xl font-bold text-[#172a46]">
                  No matching corridors found
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
                  Try adjusting your desired departure time or switch to &ldquo;Browse Scheduled&rdquo; to inspect all upcoming rides.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-[#172a46]">
                    {matches.length} Ranked {matches.length === 1 ? "Match" : "Matches"}
                  </h2>
                  <span className="text-xs font-semibold text-[#5a6a84]">
                    Click a card to preview driver route
                  </span>
                </div>

                <div className="space-y-4">
                  {matches.map((m) => (
                    <MatchScoreCard
                      key={m.ride_id}
                      match={m}
                      selected={selectedMatch?.ride_id === m.ride_id}
                      onSelect={setSelectedMatch}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Browse Scheduled Mode */
        <div className="space-y-6">
          <div className="flex flex-wrap items-end gap-4 rounded-2xl border-2 border-[#172a46] bg-white p-5 shadow-[4px_4px_0_#172a46]">
            <label className="flex items-center gap-2 pb-2 text-sm font-bold text-[#172a46]">
              <input
                type="checkbox"
                checked={towardCampus}
                onChange={(e) => setTowardCampus(e.target.checked)}
                className="h-4 w-4 accent-[#172a46]"
              />
              <span>Toward Campus Only</span>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                Min Seats
              </span>
              <input
                type="number"
                min={1}
                max={8}
                value={minSeats}
                onChange={(e) => setMinSeats(Number(e.target.value))}
                className="block h-10 w-24 rounded-xl border border-[#b3cbe2] px-3 text-sm font-semibold text-[#172a46]"
              />
            </label>

            <label className="flex items-center gap-2 pb-2 text-sm font-semibold text-[#3c5072]">
              <input
                type="checkbox"
                checked={useOriginFilter}
                onChange={(e) => setUseOriginFilter(e.target.checked)}
                className="h-4 w-4 accent-[#172a46]"
              />
              <span>Filter near pin</span>
            </label>

            {useOriginFilter && (
              <>
                <div className="min-w-[220px] flex-1">
                  <LocationPicker
                    label="Near Origin"
                    value={originFilter}
                    onChange={setOriginFilter}
                    locations={locations}
                    placeholder="Pick origin area..."
                  />
                </div>
                <label className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                    Radius
                  </span>
                  <select
                    value={radiusM}
                    onChange={(e) => setRadiusM(Number(e.target.value))}
                    className="block h-10 rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm font-semibold text-[#172a46]"
                  >
                    <option value={5000}>5 km</option>
                    <option value={15000}>15 km</option>
                    <option value={30000}>30 km</option>
                    <option value={50000}>50 km</option>
                  </select>
                </label>
              </>
            )}

            <button
              type="button"
              onClick={() => runBrowse(0)}
              disabled={browsing}
              className="btn-press btn-primary-navy inline-flex h-10 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Filter className="h-4 w-4" aria-hidden="true" />
              <span>{browsing ? "Loading..." : "Apply Filters"}</span>
            </button>
          </div>

          {browsing ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]"
                />
              ))}
            </div>
          ) : browseList.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center text-sm text-[#5a6a84]">
              No scheduled rides match these filters.
            </div>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {browseList.map((ride) => (
                  <Link
                    key={ride.ride_id}
                    href={`/rides/${ride.ride_id}`}
                    className="btn-press group flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#172a46] bg-white p-5 shadow-[4px_4px_0_#172a46]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="rounded-full border border-[#2563a8]/30 bg-[#e5effa] px-2.5 py-0.5 text-xs font-bold text-[#2563a8]">
                          {ride.status}
                        </span>
                        <span className="font-display text-sm font-bold text-[#172a46]">
                          PKR {ride.price_per_seat.toFixed(0)}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#172a46]">
                        {ride.origin.name} → {ride.destination.name}
                      </h3>
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#3c5072]">
                        <CalendarClock className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
                        <span>
                          {new Date(ride.departure_time).toLocaleString(undefined, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#d6e8f5] pt-3 text-xs font-semibold text-[#5a6a84]">
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {ride.available_seats} / {ride.total_seats} left · {ride.driver_name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#172a46] group-hover:underline">
                        <span>View</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={offset === 0 || browsing}
                  onClick={() => runBrowse(Math.max(0, offset - limit))}
                  className="btn-press btn-outline-paper h-9 rounded-xl border border-[#b3cbe2] bg-white px-4 text-xs font-semibold text-[#172a46] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={browseList.length < limit || browsing}
                  onClick={() => runBrowse(offset + limit)}
                  className="btn-press btn-outline-paper h-9 rounded-xl border border-[#b3cbe2] bg-white px-4 text-xs font-semibold text-[#172a46] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
