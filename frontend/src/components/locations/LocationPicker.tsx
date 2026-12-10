"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, MapPin, Plus, Search, X } from "lucide-react";
import { PinMap } from "@/components/locations/PinMap";
import { createLocation, type LocationItem } from "@/lib/api";

interface LocationPickerProps {
  label: string;
  value: LocationItem | null;
  onChange: (loc: LocationItem) => void;
  locations: LocationItem[];
  onLocationCreated?: (loc: LocationItem) => void;
  excludeLocationId?: number;
  placeholder?: string;
}

export function LocationPicker({
  label,
  value,
  onChange,
  locations,
  onLocationCreated,
  excludeLocationId,
  placeholder = "Choose a campus gate or saved pin...",
}: LocationPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creatingMode, setCreatingMode] = useState(false);

  // Quick create state
  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newLat, setNewLat] = useState(31.4025);
  const [newLon, setNewLon] = useState(74.2125);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return locations.filter((loc) => {
      if (excludeLocationId && loc.location_id === excludeLocationId) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        (loc.address_line && loc.address_line.toLowerCase().includes(q))
      );
    });
  }, [locations, excludeLocationId, query]);

  async function handleQuickCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (newName.trim().length < 2) {
      setErr("Name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    try {
      const created = await createLocation({
        name: newName.trim(),
        address_line: newAddress.trim() || null,
        latitude: Number(newLat),
        longitude: Number(newLon),
      });
      onLocationCreated?.(created);
      onChange(created);
      setNewName("");
      setNewAddress("");
      setCreatingMode(false);
      setOpen(false);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not save location.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
          {label}
        </span>
        <button
          type="button"
          onClick={() => {
            setCreatingMode((prev) => !prev);
            setOpen(false);
          }}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#2563a8] hover:underline"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{creatingMode ? "Pick existing" : "New map pin"}</span>
        </button>
      </div>

      {!creatingMode ? (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-left text-sm font-medium text-[#172a46] hover:border-[#172a46]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <MapPin
                className={`h-4 w-4 shrink-0 ${
                  value?.is_campus ? "text-[#1d7a46]" : "text-[#2563a8]"
                }`}
                aria-hidden="true"
              />
              <span className={value ? "truncate font-semibold" : "truncate text-[#5a6a84]"}>
                {value ? value.name : placeholder}
              </span>
            </span>
            {value?.is_campus && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e1f3e8] px-2 py-0.5 text-[11px] font-bold text-[#1d7a46]">
                <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                <span>Gate</span>
              </span>
            )}
          </button>

          {open && (
            <div className="absolute left-0 right-0 z-30 mt-2 rounded-2xl border-2 border-[#172a46] bg-white p-3 shadow-[4px_4px_0_#172a46]">
              <div className="relative mb-2">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5a6a84]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter locations..."
                  className="h-9 w-full rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] pl-9 pr-3 text-xs font-medium text-[#172a46] outline-none focus:border-[#172a46]"
                />
              </div>

              <ul className="max-h-52 space-y-1 overflow-y-auto">
                {filtered.length === 0 ? (
                  <li className="px-3 py-3 text-center text-xs text-[#5a6a84]">
                    No matching pins. Click &ldquo;New map pin&rdquo; above to add one.
                  </li>
                ) : (
                  filtered.map((loc) => (
                    <li key={loc.location_id}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(loc);
                          setOpen(false);
                          setQuery("");
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-[#f2f7fc]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#172a46]">{loc.name}</p>
                          {loc.address_line && (
                            <p className="truncate text-xs text-[#5a6a84]">
                              {loc.address_line}
                            </p>
                          )}
                        </div>
                        {loc.is_campus && (
                          <span className="shrink-0 rounded-full bg-[#e1f3e8] px-2 py-0.5 text-[10px] font-bold text-[#1d7a46]">
                            Campus
                          </span>
                        )}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border-2 border-[#172a46] bg-[#f2f7fc] p-4">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-bold text-[#172a46]">
              Click map to drop pin
            </span>
            <button
              type="button"
              onClick={() => setCreatingMode(false)}
              className="text-[#5a6a84] hover:text-[#172a46]"
              aria-label="Cancel new pin"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <PinMap
            center={[newLat, newLon]}
            selectedPoint={{ lat: newLat, lon: newLon }}
            onSelectPoint={(lat, lon) => {
              setNewLat(lat);
              setNewLon(lon);
            }}
            className="h-[220px] w-full"
          />

          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Pin name (e.g. Gate 2 Stop)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="h-10 rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm text-[#172a46]"
            />
            <input
              type="text"
              placeholder="Landmark (optional)"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              className="h-10 rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm text-[#172a46]"
            />
          </div>

          {err && <p className="text-xs font-semibold text-[#c2343f]">{err}</p>}

          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-[#5a6a84]">
              {newLat.toFixed(4)}, {newLon.toFixed(4)}
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={handleQuickCreate}
              className="btn-press btn-hl-yellow h-9 rounded-xl bg-[#f7e64a] px-4 text-xs font-bold text-[#172a46] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save & Select"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
