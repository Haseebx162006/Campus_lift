"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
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
    <section
      id="top"
      className="paper-grid relative flex min-h-[calc(100svh-1px)] w-full flex-col justify-between overflow-x-clip border-b border-[#d6e8f5] px-4 pb-8 pt-5 md:px-10 md:pb-10 md:pt-7"
    >
      {/* Notebook left margin rule echoed from Examify paper surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-12 top-0 hidden w-[1.5px] bg-[#e04f5f]/40 xl:block"
      />

      <div className="mx-auto flex w-full max-w-[1344px] flex-1 flex-col justify-between">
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

          <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
            <a href="#corridors" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
              Corridors
            </a>
            <a href="#matching" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
              Matching
            </a>
            <a href="#safety" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
              Safety
            </a>
            <a href="#access" className="text-sm font-semibold text-[#3c5072] transition-colors hover:text-[#172a46]">
              Access
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="btn-press btn-hl-yellow hidden items-center gap-2 rounded-lg bg-[#f7e64a] px-4 py-2 text-sm font-bold text-[#172a46] shadow-[0_1px_0_rgba(23,42,70,0.08)] md:inline-flex"
            >
              <span>Join @cuilahore</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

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
            <a href="#safety" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
              Safety
            </a>
            <a href="#access" onClick={() => setMobileMenuOpen(false)} className="text-base font-semibold text-[#172a46]">
              Access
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
        <div className="my-auto flex flex-col items-center justify-center pt-6 md:pt-8">
          <CanopyFollowerHeadline reducedMotion={reducedMotion} />

          <div className="mt-5 w-full max-w-[600px] lg:mt-6">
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
      </div>
    </section>
  );
}
