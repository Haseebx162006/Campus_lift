"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Car,
  CheckCircle2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import {
  createVehicle,
  deleteVehicle,
  enableDriverMode,
  listVehicles,
  updateVehicle,
  type Vehicle,
} from "@/lib/api";
import { cn } from "@/lib/utils";

export default function VehiclesPage() {
  const { user, setUser } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add vehicle form
  const [showAdd, setShowAdd] = useState(false);
  const [makeModel, setMakeModel] = useState("");
  const [color, setColor] = useState("");
  const [plateNumber, setPlateNumber] = useState("");
  const [seats, setSeats] = useState(3);
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editMakeModel, setEditMakeModel] = useState("");
  const [editColor, setEditColor] = useState("");
  const [editSeats, setEditSeats] = useState(3);
  const [savingId, setSavingId] = useState<number | null>(null);

  // Driver mode activation
  const [enablingDriver, setEnablingDriver] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await listVehicles();
        if (active) setVehicles(data);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load vehicles.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (makeModel.trim().length < 2) {
      setError("Make & model must be at least 2 characters.");
      return;
    }
    if (plateNumber.trim().length < 3) {
      setError("Plate number must be at least 3 characters.");
      return;
    }

    setCreating(true);
    try {
      const created = await createVehicle({
        make_model: makeModel.trim(),
        color: color.trim() || null,
        plate_number: plateNumber.trim().toUpperCase(),
        passenger_seats: Number(seats),
      });
      setVehicles((prev) => [created, ...prev]);
      setMakeModel("");
      setColor("");
      setPlateNumber("");
      setSeats(3);
      setShowAdd(false);
      setSuccess(`Registered ${created.make_model} (${created.plate_number}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register vehicle.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(v: Vehicle) {
    setEditingId(v.vehicle_id);
    setEditMakeModel(v.make_model);
    setEditColor(v.color || "");
    setEditSeats(v.passenger_seats);
    setError(null);
    setSuccess(null);
  }

  async function handleSaveEdit(vehicleId: number) {
    setError(null);
    setSuccess(null);
    setSavingId(vehicleId);
    try {
      const updated = await updateVehicle(vehicleId, {
        make_model: editMakeModel.trim(),
        color: editColor.trim() || null,
        passenger_seats: Number(editSeats),
      });
      setVehicles((prev) =>
        prev.map((v) => (v.vehicle_id === vehicleId ? updated : v))
      );
      setEditingId(null);
      setSuccess(`Updated ${updated.make_model}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update vehicle.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeactivate(vehicleId: number) {
    setError(null);
    setSuccess(null);
    setSavingId(vehicleId);
    try {
      const updated = await deleteVehicle(vehicleId);
      setVehicles((prev) =>
        prev.map((v) => (v.vehicle_id === vehicleId ? updated : v))
      );
      setSuccess(`${updated.make_model} marked inactive.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not deactivate vehicle.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleReactivate(vehicleId: number) {
    setError(null);
    setSuccess(null);
    setSavingId(vehicleId);
    try {
      const updated = await updateVehicle(vehicleId, { is_active: true });
      setVehicles((prev) =>
        prev.map((v) => (v.vehicle_id === vehicleId ? updated : v))
      );
      setSuccess(`${updated.make_model} reactivated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reactivate vehicle.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleEnableDriver() {
    setError(null);
    setSuccess(null);
    setEnablingDriver(true);
    try {
      const updatedUser = await enableDriverMode();
      setUser(updatedUser);
      setSuccess("Driver mode enabled! You can now publish rides.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enable driver mode.");
    } finally {
      setEnablingDriver(false);
    }
  }

  const hasActiveVehicle = vehicles.some((v) => v.is_active);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Driver Garage
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            Your <span className="hl-mark">registered vehicles</span>
          </h1>
          <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
            Add your car or bike details so confirmed passengers know what to look for at pickup.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="btn-press btn-hl-yellow inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
        >
          {showAdd ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Vehicle</span>
            </>
          )}
        </button>
      </div>

      {user && !user.can_drive && hasActiveVehicle && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#172a46] bg-[#fdf6c3] p-5 shadow-[4px_4px_0_#172a46] sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#172a46]">
              Ready to enable Driver Mode
            </h2>
            <p className="mt-1 text-sm text-[#3c5072]">
              You have an active vehicle registered. Activate driver mode to start offering corridor rides.
            </p>
          </div>
          <button
            type="button"
            onClick={handleEnableDriver}
            disabled={enablingDriver}
            className="btn-press btn-primary-navy inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{enablingDriver ? "Enabling..." : "Enable Driver Mode"}</span>
          </button>
        </div>
      )}

      {user?.can_drive && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1d7a46]/30 bg-[#e1f3e8] px-5 py-3.5 text-sm font-semibold text-[#1d7a46]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Driver Mode is active on your account.</span>
          </span>
          <Link
            href="/rides/new"
            className="inline-flex items-center gap-1 font-bold underline"
          >
            <span>Offer a Ride</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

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

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]"
        >
          <h2 className="font-display text-xl font-bold text-[#172a46]">
            Register a New Vehicle
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Make &amp; Model *
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={50}
                placeholder="Honda City 2021"
                value={makeModel}
                onChange={(e) => setMakeModel(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none focus:border-[#172a46]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Plate Number *
              </span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={15}
                placeholder="LEA-4821"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 font-mono text-sm font-bold uppercase text-[#172a46] outline-none focus:border-[#172a46]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Color
              </span>
              <input
                type="text"
                maxLength={30}
                placeholder="White"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none focus:border-[#172a46]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Passenger Seats *
              </span>
              <input
                type="number"
                required
                min={1}
                max={8}
                value={seats}
                onChange={(e) => setSeats(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none focus:border-[#172a46]"
              />
            </label>
          </div>

          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="btn-press btn-outline-paper h-10 rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#3c5072]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="btn-press btn-primary-navy h-10 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {creating ? "Registering..." : "Save Vehicle"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]"
            />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
          <Car className="mx-auto h-10 w-10 text-[#5a6a84]" aria-hidden="true" />
          <h2 className="font-display mt-3 text-xl font-bold text-[#172a46]">
            No vehicles registered yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
            Add your vehicle to unlock driver mode and publish campus corridor rides.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="btn-press btn-hl-yellow mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Register First Vehicle</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {vehicles.map((v) => {
            const isEditing = editingId === v.vehicle_id;
            const busy = savingId === v.vehicle_id;

            return (
              <article
                key={v.vehicle_id}
                className={cn(
                  "rounded-2xl border-2 bg-white p-6 transition-all",
                  v.is_active
                    ? "border-[#172a46] shadow-[4px_4px_0_#172a46]"
                    : "border-[#d6e8f5] opacity-75"
                )}
              >
                {isEditing ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold uppercase text-[#5a6a84]">
                        {v.plate_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="text-xs font-semibold text-[#5a6a84] hover:text-[#172a46]"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editMakeModel}
                        onChange={(e) => setEditMakeModel(e.target.value)}
                        placeholder="Make & model"
                        className="h-10 rounded-xl border border-[#b3cbe2] px-3 text-sm font-medium text-[#172a46]"
                      />
                      <input
                        type="text"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        placeholder="Color"
                        className="h-10 rounded-xl border border-[#b3cbe2] px-3 text-sm font-medium text-[#172a46]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs font-bold uppercase text-[#3c5072]">
                        <span>Seats:</span>
                        <input
                          type="number"
                          min={1}
                          max={8}
                          value={editSeats}
                          onChange={(e) => setEditSeats(Number(e.target.value))}
                          className="h-9 w-20 rounded-lg border border-[#b3cbe2] px-2.5 text-sm font-semibold text-[#172a46]"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveEdit(v.vehicle_id)}
                        className="btn-press btn-primary-navy h-9 rounded-xl bg-[#172a46] px-4 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {busy ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full flex-col justify-between gap-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-block rounded-lg border border-[#b3cbe2] bg-[#f2f7fc] px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#172a46]">
                          {v.plate_number}
                        </span>
                        <h2 className="font-display mt-3 text-xl font-bold text-[#172a46]">
                          {v.make_model}
                        </h2>
                        <p className="mt-0.5 text-sm text-[#3c5072]">
                          {v.color ? `${v.color} · ` : ""}
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            {v.passenger_seats}{" "}
                            {v.passenger_seats === 1 ? "passenger seat" : "passenger seats"}
                          </span>
                        </p>
                      </div>

                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                          v.is_active
                            ? "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]"
                            : "border-[#d6e8f5] bg-[#f2f7fc] text-[#5a6a84]"
                        )}
                      >
                        {v.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-[#d6e8f5] pt-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startEdit(v)}
                        className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#b3cbe2] bg-white px-3 text-xs font-semibold text-[#172a46] hover:border-[#172a46]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      {v.is_active ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeactivate(v.vehicle_id)}
                          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#c2343f]/30 bg-[#fce7e9]/60 px-3 text-xs font-semibold text-[#c2343f] hover:bg-[#fce7e9]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Deactivate</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReactivate(v.vehicle_id)}
                          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 text-xs font-semibold text-[#1d7a46]"
                        >
                          <span>Reactivate</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
