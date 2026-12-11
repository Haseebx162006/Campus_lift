"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, Compass, Menu, PlusCircle, ShieldCheck, X } from "lucide-react";
import Magnet from "@/components/Magnet";
import { CampusLiftMark } from "@/components/landing/CampusLiftMark";
import { CanopyFollowerHeadline } from "@/components/landing/CanopyFollowerHeadline";

const CorridorScene3D = dynamic(
  () => import("@/components/landing/CorridorScene3D").then((m) => m.CorridorScene3D),
  { ssr: false }
);

interface HeroSectionProps {
  activeRouteId: string;
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const MARQUEE_ITEMS = [
  "OSRM Road Polylines",
  "3 km Pickup Buffer",
  "2 km Campus Gate Radius",
  ">= 60% Directional Overlap",
  "5-Factor Compatibility Matrix",
  "Serialized SQL Seat Lock",
  "@cuilahore.edu.pk Verified Only",
  "< 24h Exact Pin Privacy",
  "Live WebSocket Trip Chat",
];

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

export function HeroSection({ activeRouteId }: HeroSectionProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  return (
    <>
      <section
        id="top"
        className="relative flex min-h-[calc(100svh-48px)] w-full flex-col justify-between overflow-x-clip px-4 pb-5 pt-4 md:px-10 md:pb-6 md:pt-5"
      >
        {/* Notebook left margin rule echoed from Examify paper surface */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-12 top-0 hidden w-[1.5px] bg-[#e04f5f]/40 xl:block"
        />

        <div className="relative z-10 mx-auto flex w-full max-w-[1344px] flex-1 flex-col justify-between">
          <header className="relative z-30 flex items-center justify-between gap-4">
            <a
              href="#top"
              className="btn-press inline-flex items-center gap-2.5 text-[#172a46] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563a8]"
              aria-label="CampusLift Home"
            >
              <CampusLiftMark size={30} />
              <span className="font-display text-lg font-bold tracking-tight text-[#172a46]">
                CampusLift
              </span>
            </a>

            <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
              <a href="#corridors" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
                Corridors
              </a>
              <a href="#matching" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
                Matching
              </a>
              <a href="#workflow" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
                How It Works
              </a>
              <a href="#safety" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
                Safety
              </a>
              <a href="#faq" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
                FAQ
              </a>
            </nav>

            <div className="flex items-center gap-2">
              <Magnet padding={40} magnetStrength={4} disabled={reducedMotion}>
                <Link
                  href="/login"
                  className="btn-press btn-hl-yellow hidden items-center gap-2 rounded-lg bg-[#f7e64a] px-4 py-2 text-sm font-bold text-[#172a46] shadow-[0_1px_0_rgba(23,42,70,0.08)] md:inline-flex"
                >
                  <span>Join @cuilahore</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Magnet>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                className="btn-press inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#b3cbe2] bg-white text-[#172a46] md:hidden"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </header>

          {mobileMenuOpen && (
            <nav
              aria-label="Mobile Navigation"
              className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-[#172a46] bg-white p-4 shadow-[4px_4px_0_#172a46] md:hidden"
            >
              <a href="#corridors" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
                Corridors
              </a>
              <a href="#matching" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
                Matching
              </a>
              <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
                How It Works
              </a>
              <a href="#safety" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
                Safety
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
                FAQ
              </a>
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-press btn-hl-yellow mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#f7e64a] px-5 py-2.5 text-sm font-bold text-[#172a46]"
              >
                <span>Join @cuilahore</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </nav>
          )}

          {/* Centered larger canopy headline & balanced centered archway below */}
          <div className="my-auto flex flex-col items-center justify-center pt-2 md:pt-3">
            <CanopyFollowerHeadline reducedMotion={reducedMotion} />

            <div className="mt-2 w-full max-w-[440px] lg:mt-3 lg:max-w-[465px]">
              <figure data-region="gateway-corridor" className="relative m-0 aspect-[992/748] w-full">
                <Image
                  src="/plates/gateway-corridor.png"
                  alt="Stippled slate-navy illustration of elevated commuter corridor passing through COMSATS Lahore gate arch"
                  width={992}
                  height={748}
                  priority
                  unoptimized
                  className="h-full w-full object-contain object-center"
                />
                <CorridorScene3D activeRouteId={activeRouteId} reducedMotion={reducedMotion} />
              </figure>
            </div>
          </div>

          {/* Grounded bottom action & spatial telemetry bar */}
          <div className="mt-2 flex flex-col items-start justify-between gap-4 border-t border-[#d6e8f5]/80 pt-4 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <Magnet padding={45} magnetStrength={4} disabled={reducedMotion}>
                <Link
                  href="/login?next=/search"
                  className="btn-press btn-primary-navy inline-flex h-11 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-bold text-white"
                >
                  <Compass className="h-4 w-4 text-[#f7e64a]" aria-hidden="true" />
                  <span>Find a Ride</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Magnet>

              <Link
                href="/login?next=/rides/new"
                className="btn-press btn-outline-paper inline-flex h-11 items-center gap-2 rounded-xl border-[1.5px] border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46]"
              >
                <PlusCircle className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                <span>Offer a Seat</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold uppercase tracking-[0.07em] text-[#3c5072]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 py-1 text-[#1d7a46]">
                <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#1d7a46]" />
                <span>@cuilahore.edu.pk Only</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d6e8f5] bg-white px-3 py-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
                <span>3 km Corridor · &gt;= 60% Overlap · Atomic Seat Lock</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Highlighter ticker strip bridging the hero and dark architecture band */}
      <div
        aria-label="CampusLift platform capabilities"
        className="corridor-marquee relative z-10 w-full overflow-hidden border-y-2 border-[#172a46] bg-[#f7e64a] py-3 text-[#172a46]"
      >
        <div className="corridor-marquee-track">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={dup === 1}>
              {MARQUEE_ITEMS.map((item) => (
                <span
                  key={`${dup}-${item}`}
                  className="font-display inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.14em]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#e04f5f]" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
