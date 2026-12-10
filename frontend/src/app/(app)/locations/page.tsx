"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  Compass,
  MapPin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { PinMap, type MapPinItem } from "@/components/locations/PinMap";
import {
  createLocation,
  deleteLocation,
  listCampusLocations,
  listNearbyLocations,
  type LocationItem,
} from "@/lib/api";

// Preset corridor anchors for quick jumping
const CORRIDOR_PRESETS = [
  { label: "COMSATS Lahore", lat: 31.4025, lon: 74.2125 },
  { label: "Mustafaabad", lat: 31.2647, lon: 74.3821 },
  { label: "Kasur City", lat: 31.1165, lon: 74.4467 },
  { label: "Thokar Niaz Baig", lat: 31.4914, lon: 74.2389 },
];

export default function LocationsPage() {
  const { user } = useAuth();

  const [campuses, setCampuses] = useState<LocationItem[]>([]);
  const [nearby, setNearby] = useState<LocationItem[]>([]);
  const [loadingCampuses, setLoadingCampuses] = useState(true);
  const [searching, setSearching] = useState(false);

  // Map & search center
  const [searchLat, setSearchLat] = useState(31.4025);
  const [searchLon, setSearchLon] = useState(74.2125);
  const [radiusM, setRadiusM] = useState(10000);

  // Create pin form
  const [name, setName] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [pinLat, setPinLat] = useState(31.4025);
  const [pinLon, setPinLon] = useState(74.2125);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const runNearbySearch = useCallback(
    async (lat: number, lon: number, radius: number) => {
      setSearching(true);
      setError(null);
      try {
        const data = await listNearbyLocations(lat, lon, radius);
        setNearby(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not search locations.");
      } finally {
        setSearching(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [campusList, nearbyList] = await Promise.all([
          listCampusLocations(),
          listNearbyLocations(31.4025, 74.2125, 10000),
        ]);
        if (active) {
          setCampuses(campusList);
          setNearby(nearbyList);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load locations.");
        }
      } finally {
        if (active) setLoadingCampuses(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const mapPins = useMemo<MapPinItem[]>(() => {
    const byId = new Map<number, MapPinItem>();
    for (const c of campuses) {
      byId.set(c.location_id, {
        id: c.location_id,
        name: c.name,
        lat: c.latitude,
        lon: c.longitude,
        isCampus: true,
      });
    }
    for (const n of nearby) {
      if (!byId.has(n.location_id)) {
        byId.set(n.location_id, {
          id: n.location_id,
          name: n.name,
          lat: n.latitude,
          lon: n.longitude,
          isCampus: n.is_campus,
        });
      }
    }
    return Array.from(byId.values());
  }, [campuses, nearby]);

  function handleMapClick(lat: number, lon: number) {
    setPinLat(lat);
    setPinLon(lon);
    setSearchLat(lat);
    setSearchLon(lon);
  }

  function handlePreset(lat: number, lon: number) {
    setPinLat(lat);
    setPinLon(lon);
    setSearchLat(lat);
    setSearchLon(lon);
    runNearbySearch(lat, lon, radiusM);
  }

  async function handleCreatePin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (name.trim().length < 2) {
      setError("Location name must be at least 2 characters.");
      return;
    }

    setCreating(true);
    try {
      const created = await createLocation({
        name: name.trim(),
        address_line: addressLine.trim() || null,
        latitude: Number(pinLat),
        longitude: Number(pinLon),
      });
      setName("");
      setAddressLine("");
      setSuccess(`Saved pin "${created.name}".`);
      await runNearbySearch(pinLat, pinLon, radiusM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save location.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeletePin(locationId: number) {
    setError(null);
    setSuccess(null);
    setDeletingId(locationId);
    try {
      await deleteLocation(locationId);
      setNearby((prev) => prev.filter((l) => l.location_id !== locationId));
      setSuccess("Location deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete location.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-[#d6e8f5] pb-6">
        <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
          Campus Gates &amp; Saved Pins
        </p>
        <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
          Corridor <span className="hl-mark">pickup &amp; drop-off pins</span>
        </h1>
        <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
          Click anywhere on the map to drop a reusable pickup or drop-off pin, or browse official COMSATS Lahore campus gates.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-[#1d7a46]/30 bg-[#e1f3e8] px-4 py-3 text-sm font-semibold text-[#1d7a46]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left: Interactive Map + Nearby Search */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {CORRIDOR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handlePreset(preset.lat, preset.lon)}
                  className="btn-press rounded-lg border border-[#b3cbe2] bg-white px-3 py-1.5 text-xs font-semibold text-[#172a46] hover:border-[#172a46] hover:bg-[#f2f7fc]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-[#5a6a84]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1d7a46]" /> Campus
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563a8]" /> Saved
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full border border-[#e04f5f] bg-[#f7e64a]" /> Selected
              </span>
            </div>
          </div>

          <PinMap
            center={[searchLat, searchLon]}
            selectedPoint={{ lat: pinLat, lon: pinLon }}
            pins={mapPins}
            radiusMeters={radiusM}
            onSelectPoint={handleMapClick}
            className="h-[380px] w-full"
          />

          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-4">
            <label className="flex-1 min-w-[140px] space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                Search Radius
              </span>
              <select
                value={radiusM}
                onChange={(e) => setRadiusM(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm font-semibold text-[#172a46]"
              >
                <option value={2000}>2 km</option>
                <option value={5000}>5 km</option>
                <option value={10000}>10 km</option>
                <option value={25000}>25 km</option>
                <option value={50000}>50 km</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => runNearbySearch(searchLat, searchLon, radiusM)}
              disabled={searching}
              className="btn-press btn-primary-navy inline-flex h-10 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{searching ? "Searching..." : "Search Nearby Pins"}</span>
            </button>
          </div>

          {/* Nearby Results */}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold text-[#172a46]">
              Nearby &amp; Saved Locations ({nearby.length})
            </h2>
            {nearby.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#b3cbe2] bg-white p-6 text-center text-sm text-[#5a6a84]">
                No saved locations found within {(radiusM / 1000).toFixed(0)} km of this point.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {nearby.map((loc) => {
                  const isOwn = user && loc.owner_user_id === user.user_id;
                  return (
                    <div
                      key={loc.location_id}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-[#d6e8f5] bg-white p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <MapPin
                            className={`h-4 w-4 shrink-0 ${
                              loc.is_campus ? "text-[#1d7a46]" : "text-[#2563a8]"
                            }`}
                            aria-hidden="true"
                          />
                          <h3 className="truncate font-display text-base font-bold text-[#172a46]">
                            {loc.name}
                          </h3>
                        </div>
                        {loc.address_line && (
                          <p className="mt-1 truncate text-xs text-[#3c5072]">
                            {loc.address_line}
                          </p>
                        )}
                        <p className="mt-1 font-mono text-[11px] text-[#5a6a84]">
                          {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                          {loc.distance_m !== null && ` · ${loc.distance_m} m away`}
                        </p>
                      </div>

                      {isOwn && !loc.is_campus && (
                        <button
                          type="button"
                          disabled={deletingId === loc.location_id}
                          onClick={() => handleDeletePin(loc.location_id)}
                          aria-label={`Delete ${loc.name}`}
                          className="btn-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#c2343f]/30 text-[#c2343f] hover:bg-[#fce7e9] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Create Pin Form + Campus Gates */}
        <aside className="space-y-6">
          <form
            onSubmit={handleCreatePin}
            className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]"
          >
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f7e64a] text-[#172a46]">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="font-display text-lg font-bold text-[#172a46]">
                Save New Pin
              </h2>
            </div>

            <p className="mt-2 text-xs text-[#5a6a84]">
              Click on the map or enter coordinates manually to save a reusable pickup/drop-off stop.
            </p>

            <div className="mt-4 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Pin Name *
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  placeholder="Mustafaabad Chowk"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#b3cbe2] px-3 text-sm font-medium text-[#172a46] outline-none focus:border-[#172a46]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Address / Landmark
                </span>
                <input
                  type="text"
                  maxLength={250}
                  placeholder="Main Ferozepur Rd, near Shell Pump"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#b3cbe2] px-3 text-sm font-medium text-[#172a46] outline-none focus:border-[#172a46]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                    Latitude *
                  </span>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={pinLat}
                    onChange={(e) => setPinLat(Number(e.target.value))}
                    className="h-10 w-full rounded-xl border border-[#b3cbe2] px-3 font-mono text-xs font-semibold text-[#172a46]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                    Longitude *
                  </span>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={pinLon}
                    onChange={(e) => setPinLon(Number(e.target.value))}
                    className="h-10 w-full rounded-xl border border-[#b3cbe2] px-3 font-mono text-xs font-semibold text-[#172a46]"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="btn-press btn-hl-yellow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] px-4 text-sm font-bold text-[#172a46] disabled:opacity-50"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>{creating ? "Saving Pin..." : "Save Location Pin"}</span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-6">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#1d7a46]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-[#172a46]">
                Official Campus Gates
              </h2>
            </div>

            {loadingCampuses ? (
              <p className="mt-3 text-xs text-[#5a6a84]">Loading campus gates...</p>
            ) : campuses.length === 0 ? (
              <p className="mt-3 text-xs text-[#5a6a84]">No campus gates seeded yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {campuses.map((c) => (
                  <li
                    key={c.location_id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#d6e8f5] bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172a46]">{c.name}</p>
                      <p className="font-mono text-[11px] text-[#5a6a84]">
                        {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e1f3e8] px-2 py-0.5 text-[11px] font-bold text-[#1d7a46]">
                      <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                      <span>Gate</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
