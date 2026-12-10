"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Car,
  Plus,
  Route,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { getMyRides, type MyRidesResponse, type RideSummary } from "@/lib/api";
import { cn } from "@/lib/utils";

type RideTab = "driver" | "passenger";

const STATUS_STYLES: Record<string, string> = {
  Scheduled: "border-[#2563a8]/30 bg-[#e5effa] text-[#2563a8]",
  InProgress: "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]",
  Completed: "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]",
  Cancelled: "border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]",
};

function formatDeparture(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RideCard({ ride }: { ride: RideSummary }) {
  const statusClass =
    STATUS_STYLES[ride.status] || "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]";

  return (
    <Link
      href={`/rides/${ride.ride_id}`}
      className="btn-press group flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#172a46] bg-white p-5 shadow-[4px_4px_0_#172a46] transition-transform hover:-translate-y-0.5"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-bold",
              statusClass
            )}
          >
            {ride.status}
          </span>
          <span className="font-display text-sm font-bold text-[#172a46]">
            PKR {ride.price_per_seat.toFixed(0)} / seat
          </span>
        </div>

        <div>
          <p className="font-display text-lg font-bold text-[#172a46]">
            {ride.origin.name} → {ride.destination.name}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#3c5072]">
            <CalendarClock className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
            <span>{formatDeparture(ride.departure_time)}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[#d6e8f5] pt-3 text-xs font-semibold text-[#5a6a84]">
        <span className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          {ride.available_seats} / {ride.total_seats} seats left
        </span>
        <span className="inline-flex items-center gap-1 text-[#172a46] group-hover:underline">
          <span>Open</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

export default function MyRidesPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<RideTab>("driver");
  const [data, setData] = useState<MyRidesResponse>({
    as_driver: [],
    as_passenger: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await getMyRides();
        if (active) {
          setData(res);
          if (res.as_driver.length === 0 && res.as_passenger.length > 0) {
            setTab("passenger");
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load your rides.");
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

  if (!user) return null;

  const list = tab === "driver" ? data.as_driver : data.as_passenger;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Commute History &amp; Upcoming
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            My <span className="hl-mark">corridor rides</span>
          </h1>
          <p className="mt-2 text-base text-[#3c5072]">
            Manage rides you&apos;ve published as a driver or joined as a passenger.
          </p>
        </div>

        <div className="flex gap-2.5">
          <Link
            href="/search"
            className="btn-press btn-outline-paper inline-flex h-11 items-center gap-2 rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46]"
          >
            <span>Find Ride</span>
          </Link>
          {user.can_drive && (
            <Link
              href="/rides/new"
              className="btn-press btn-hl-yellow inline-flex h-11 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Offer Ride</span>
            </Link>
          )}
        </div>
      </div>

      <div className="inline-flex rounded-xl border-2 border-[#172a46] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab("driver")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
            tab === "driver"
              ? "bg-[#f7e64a] text-[#172a46]"
              : "text-[#3c5072] hover:text-[#172a46]"
          )}
        >
          <Car className="h-4 w-4" aria-hidden="true" />
          <span>As Driver ({data.as_driver.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("passenger")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
            tab === "passenger"
              ? "bg-[#f7e64a] text-[#172a46]"
              : "text-[#3c5072] hover:text-[#172a46]"
          )}
        >
          <Route className="h-4 w-4" aria-hidden="true" />
          <span>As Passenger ({data.as_passenger.length})</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]"
            />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
          <Route className="mx-auto h-10 w-10 text-[#5a6a84]" aria-hidden="true" />
          <h2 className="font-display mt-3 text-xl font-bold text-[#172a46]">
            {tab === "driver" ? "No rides published yet" : "No rides joined yet"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
            {tab === "driver"
              ? "Publish your daily commute route so verified students along your corridor can request a seat."
              : "Search for corridor-matched rides heading to or from COMSATS Lahore."}
          </p>
          <Link
            href={tab === "driver" ? "/rides/new" : "/search"}
            className="btn-press btn-hl-yellow mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
          >
            <span>{tab === "driver" ? "Offer a Ride" : "Find a Ride"}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {list.map((ride) => (
            <RideCard key={ride.ride_id} ride={ride} />
          ))}
        </div>
      )}
    </div>
  );
}
