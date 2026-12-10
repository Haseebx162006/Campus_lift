"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Car,
  Compass,
  Inbox,
  MapPin,
  PlusCircle,
  Route,
  TicketCheck,
  UserCircle2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import {
  getMyRides,
  listIncomingRequests,
  listMyRequests,
  type IncomingRequestItem,
  type MyRequestItem,
  type MyRidesResponse,
} from "@/lib/api";

export default function DashboardPage() {
  const { user } = useAuth();
  const [rides, setRides] = useState<MyRidesResponse>({
    as_driver: [],
    as_passenger: [],
  });
  const [myRequests, setMyRequests] = useState<MyRequestItem[]>([]);
  const [incoming, setIncoming] = useState<IncomingRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      try {
        const [ridesRes, reqsRes, incRes] = await Promise.all([
          getMyRides().catch(() => ({ as_driver: [], as_passenger: [] })),
          listMyRequests().catch(() => []),
          user.can_drive ? listIncomingRequests().catch(() => []) : Promise.resolve([]),
        ]);
        if (!active) return;
        setRides(ridesRes);
        setMyRequests(reqsRes);
        setIncoming(incRes);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const upcomingDriver = rides.as_driver.filter(
    (r) => r.status === "Scheduled" || r.status === "InProgress"
  );
  const upcomingPassenger = rides.as_passenger.filter(
    (r) => r.status === "Scheduled" || r.status === "InProgress"
  );
  const upcomingAll = [...upcomingDriver, ...upcomingPassenger].sort(
    (a, b) =>
      new Date(a.departure_time).getTime() - new Date(b.departure_time).getTime()
  );
  const pendingOutgoing = myRequests.filter((r) => r.status === "Pending");

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46] md:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 py-1 text-xs font-bold text-[#1d7a46]">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified {user.email}</span>
            </span>
            <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
              Welcome back,{" "}
              <span className="hl-mark">{user.full_name.split(" ")[0]}</span>
            </h1>
            <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
              {user.can_drive
                ? "Driver Mode is active. Publish a corridor ride, review incoming requests, or book a seat."
                : "Search corridor-matched rides heading to COMSATS Lahore, or register a vehicle to unlock Driver Mode."}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/search"
              className="btn-press btn-hl-yellow inline-flex h-11 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Find a Ride</span>
            </Link>
            {user.can_drive ? (
              <Link
                href="/rides/new"
                className="btn-press btn-primary-navy inline-flex h-11 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Offer a Ride</span>
              </Link>
            ) : (
              <Link
                href="/vehicles"
                className="btn-press btn-primary-navy inline-flex h-11 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white"
              >
                <Car className="h-4 w-4" aria-hidden="true" />
                <span>Become a Driver</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Live Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/rides/mine"
          className="btn-press rounded-2xl border border-[#d6e8f5] bg-white p-5 hover:border-[#172a46]"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
            <span>Upcoming Rides</span>
            <Route className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
          </div>
          <p className="font-display mt-2 text-3xl font-bold text-[#172a46]">
            {loading ? "—" : upcomingAll.length}
          </p>
        </Link>

        <Link
          href="/requests"
          className="btn-press rounded-2xl border border-[#d6e8f5] bg-white p-5 hover:border-[#172a46]"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
            <span>Pending Requests</span>
            <TicketCheck className="h-4 w-4 text-[#9a5b06]" aria-hidden="true" />
          </div>
          <p className="font-display mt-2 text-3xl font-bold text-[#172a46]">
            {loading ? "—" : pendingOutgoing.length}
          </p>
        </Link>

        {user.can_drive ? (
          <Link
            href="/requests"
            className="btn-press rounded-2xl border border-[#d6e8f5] bg-white p-5 hover:border-[#172a46]"
          >
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
              <span>Driver Inbox</span>
              <Inbox className="h-4 w-4 text-[#1d7a46]" aria-hidden="true" />
            </div>
            <p className="font-display mt-2 text-3xl font-bold text-[#172a46]">
              {loading ? "—" : incoming.length}
            </p>
          </Link>
        ) : (
          <Link
            href="/locations"
            className="btn-press rounded-2xl border border-[#d6e8f5] bg-white p-5 hover:border-[#172a46]"
          >
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
              <span>Saved Pins</span>
              <MapPin className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
            </div>
            <p className="font-display mt-2 text-base font-bold text-[#172a46]">
              Manage Stops →
            </p>
          </Link>
        )}

        <Link
          href="/profile"
          className="btn-press rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-5 hover:border-[#172a46]"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
            <span>Account Mode</span>
            <UserCircle2 className="h-4 w-4 text-[#172a46]" aria-hidden="true" />
          </div>
          <p className="font-display mt-2 text-xl font-bold text-[#172a46]">
            {user.can_drive ? "Driver & Rider" : "Passenger"}
          </p>
        </Link>
      </div>

      {/* Upcoming Rides Preview */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#172a46]">
            Next Scheduled Rides
          </h2>
          <Link
            href="/rides/mine"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#2563a8] hover:underline"
          >
            <span>View all</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]" />
        ) : upcomingAll.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-8 text-center">
            <p className="font-display text-lg font-bold text-[#172a46]">
              No upcoming rides yet
            </p>
            <p className="mt-1 text-sm text-[#3c5072]">
              Find a corridor match or publish your next commute.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {upcomingAll.slice(0, 3).map((ride) => (
              <Link
                key={ride.ride_id}
                href={`/rides/${ride.ride_id}`}
                className="btn-press flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#172a46] bg-white p-5 shadow-[4px_4px_0_#172a46]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full border border-[#2563a8]/30 bg-[#e5effa] px-2.5 py-0.5 text-xs font-bold text-[#2563a8]">
                      {ride.status}
                    </span>
                    <span className="font-display text-sm font-bold text-[#172a46]">
                      PKR {ride.price_per_seat.toFixed(0)}
                    </span>
                  </div>
                  <h3 className="font-display mt-2.5 text-base font-bold text-[#172a46]">
                    {ride.origin.name} → {ride.destination.name}
                  </h3>
                </div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#3c5072]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
                  <span>{new Date(ride.departure_time).toLocaleString()}</span>
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
