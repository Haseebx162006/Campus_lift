"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Car, Compass, PlusCircle, UserCircle2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";

export default function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46] md:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 py-1 text-xs font-bold text-[#1d7a46]">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified {user.email}</span>
            </span>
            <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
              Welcome back, <span className="hl-mark">{user.full_name.split(" ")[0]}</span>
            </h1>
            <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
              {user.can_drive
                ? "Your driver mode is active. You can publish corridor rides or search for a seat."
                : "You are signed in as a verified commuter. Complete your profile or add a vehicle to unlock driver mode."}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/profile"
              className="btn-press btn-hl-yellow inline-flex h-11 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
            >
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Edit Profile</span>
            </Link>
            <Link
              href="/search"
              className="btn-press btn-primary-navy inline-flex h-11 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-semibold text-white"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Find a Ride</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-3">
        <Link
          href="/profile"
          className="btn-press group rounded-2xl border border-[#d6e8f5] bg-white p-6 transition-colors hover:border-[#172a46]"
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f2f7fc] text-[#172a46]">
              <UserCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRight className="h-4 w-4 text-[#5a6a84] transition-transform group-hover:translate-x-1" />
          </div>
          <h2 className="font-display mt-4 text-lg font-bold text-[#172a46]">
            Profile &amp; Driver Mode
          </h2>
          <p className="mt-1 text-sm text-[#3c5072]">
            {user.department ? `${user.department}` : "Add department & phone"} ·{" "}
            {user.can_drive ? "Driver enabled" : "Passenger mode"}
          </p>
        </Link>

        <Link
          href="/vehicles"
          className="btn-press group rounded-2xl border border-[#d6e8f5] bg-white p-6 transition-colors hover:border-[#172a46]"
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f2f7fc] text-[#2563a8]">
              <Car className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRight className="h-4 w-4 text-[#5a6a84] transition-transform group-hover:translate-x-1" />
          </div>
          <h2 className="font-display mt-4 text-lg font-bold text-[#172a46]">
            Vehicles Garage
          </h2>
          <p className="mt-1 text-sm text-[#3c5072]">
            Register your car and seat capacity to offer campus rides.
          </p>
        </Link>

        <Link
          href="/rides/new"
          className="btn-press group rounded-2xl border border-[#d6e8f5] bg-white p-6 transition-colors hover:border-[#172a46]"
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fdf6c3] text-[#172a46]">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRight className="h-4 w-4 text-[#5a6a84] transition-transform group-hover:translate-x-1" />
          </div>
          <h2 className="font-display mt-4 text-lg font-bold text-[#172a46]">
            Offer a Corridor Ride
          </h2>
          <p className="mt-1 text-sm text-[#3c5072]">
            Publish your route, departure time, and detour limit.
          </p>
        </Link>
      </div>
    </div>
  );
}
