"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, TicketCheck } from "lucide-react";
import { LocationPicker } from "@/components/locations/LocationPicker";
import {
  createRideRequest,
  listCampusLocations,
  listNearbyLocations,
  type LocationItem,
  type RideDetail,
  type RideRequestResponse,
} from "@/lib/api";

interface RequestSeatPanelProps {
  ride: RideDetail;
}

export function RequestSeatPanel({ ride }: RequestSeatPanelProps) {
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [loadingLocs, setLoadingLocs] = useState(true);

  const [pickup, setPickup] = useState<LocationItem | null>(null);
  const [dropoff, setDropoff] = useState<LocationItem | null>(null);
  const [seatsRequested, setSeatsRequested] = useState(1);
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRequest, setCreatedRequest] =
    useState<RideRequestResponse | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [campuses, nearby] = await Promise.all([
          listCampusLocations(),
          listNearbyLocations(ride.origin.latitude, ride.origin.longitude, 50000),
        ]);
        if (!active) return;

        const merged = new Map<number, LocationItem>();
        for (const c of campuses) merged.set(c.location_id, c);
        for (const n of nearby) {
          if (!merged.has(n.location_id)) merged.set(n.location_id, n);
        }
        const all = Array.from(merged.values());
        setLocations(all);

        const matchingDest = all.find(
          (l) => l.location_id === ride.destination.location_id
        );
        if (matchingDest) setDropoff(matchingDest);
      } catch {
        // Silent fallback; user can still drop a new pin
      } finally {
        if (active) setLoadingLocs(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [ride.origin.latitude, ride.origin.longitude, ride.destination.location_id]);

  const maxSeats = Math.min(4, ride.available_seats);
  const totalFare = seatsRequested * ride.price_per_seat;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!pickup || !dropoff) {
      setError("Select both a pickup and a drop-off location.");
      return;
    }
    if (pickup.location_id === dropoff.location_id) {
      setError("Pickup and drop-off locations must be different.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await createRideRequest(ride.ride_id, {
        pickup_location_id: pickup.location_id,
        dropoff_location_id: dropoff.location_id,
        seats_requested: Number(seatsRequested),
        message: message.trim() || null,
      });
      setCreatedRequest(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit seat request.");
    } finally {
      setSubmitting(false);
    }
  }

  if (ride.status !== "Scheduled") {
    return (
      <section className="rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-6 text-sm text-[#3c5072]">
        This ride is currently <strong>{ride.status}</strong> and is no longer accepting new seat requests.
      </section>
    );
  }

  if (ride.available_seats <= 0) {
    return (
      <section className="rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-6 text-sm font-semibold text-[#5a6a84]">
        All seats on this ride are currently booked.
      </section>
    );
  }

  if (createdRequest) {
    return (
      <section className="rounded-2xl border-2 border-[#1d7a46] bg-[#e1f3e8] p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#1d7a46]" aria-hidden="true" />
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-[#172a46]">
              Seat request sent!
            </h2>
            <p className="text-sm text-[#172a46]">
              Status: <strong>{createdRequest.status}</strong> · {createdRequest.seats_requested}{" "}
              {createdRequest.seats_requested === 1 ? "seat" : "seats"} requested
              {createdRequest.match_score !== null &&
                ` · Match score ${Math.round(
                  createdRequest.match_score <= 1
                    ? createdRequest.match_score * 100
                    : createdRequest.match_score
                )}%`}
              {createdRequest.detour_m !== null &&
                ` · Est. detour ${createdRequest.detour_m} m`}
            </p>
            <Link
              href="/requests"
              className="btn-press btn-primary-navy mt-2 inline-flex h-10 items-center gap-2 rounded-xl bg-[#172a46] px-4 text-xs font-semibold text-white"
            >
              <span>Track in My Requests</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]">
      <div className="flex items-center gap-2 border-b border-[#d6e8f5] pb-4">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f7e64a] text-[#172a46]">
          <TicketCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-[#172a46]">
            Request a Seat
          </h2>
          <p className="text-xs text-[#5a6a84]">
            Driver reviews your pickup, drop-off, and corridor match score before accepting.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {loadingLocs ? (
          <p className="text-sm text-[#5a6a84]">Loading saved pins...</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <LocationPicker
              label="Your Pickup Pin *"
              value={pickup}
              onChange={setPickup}
              locations={locations}
              onLocationCreated={(loc) => setLocations((prev) => [loc, ...prev])}
              excludeLocationId={dropoff?.location_id}
              placeholder="Choose pickup pin..."
            />

            <LocationPicker
              label="Your Drop-off Pin *"
              value={dropoff}
              onChange={setDropoff}
              locations={locations}
              onLocationCreated={(loc) => setLocations((prev) => [loc, ...prev])}
              excludeLocationId={pickup?.location_id}
              placeholder="Choose drop-off pin..."
            />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
              Seats (1–{maxSeats})
            </span>
            <input
              type="number"
              min={1}
              max={maxSeats}
              required
              value={seatsRequested}
              onChange={(e) => setSeatsRequested(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-semibold text-[#172a46]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
              Note to Driver (optional)
            </span>
            <input
              type="text"
              maxLength={300}
              placeholder="Waiting near main road stop..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46]"
            />
          </label>
        </div>

        {error && (
          <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#d6e8f5] pt-4">
          <p className="text-sm font-semibold text-[#3c5072]">
            Estimated fare:{" "}
            <span className="font-display text-lg font-bold text-[#172a46]">
              PKR {totalFare.toFixed(0)}
            </span>
          </p>

          <button
            type="submit"
            disabled={submitting || loadingLocs}
            className="btn-press btn-hl-yellow inline-flex h-11 items-center gap-2 rounded-xl bg-[#f7e64a] px-6 text-sm font-bold text-[#172a46] disabled:opacity-50"
          >
            <span>{submitting ? "Sending Request..." : "Request Seat"}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
}
