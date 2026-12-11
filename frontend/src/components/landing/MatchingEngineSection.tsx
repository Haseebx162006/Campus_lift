"use client";

import { useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  Activity,
  BadgeCheck,
  ChartColumn,
  CircleCheck,
  Clock,
  Scale,
} from "lucide-react";
import { BorderBeam } from "@/components/ui/border-beam";
import { NumberTicker } from "@/components/ui/number-ticker";
import {
  SAMPLE_CORRIDORS,
  SCORE_WEIGHTS,
  type CorridorRoute,
} from "@/data/corridors";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const FACTOR_ICONS = {
  pickup: Activity,
  overlap: ChartColumn,
  time: Clock,
  dropoff: BadgeCheck,
  detour: Scale,
} as const;

const TIME_WINDOWS = [
  { offsetMin: 0, label: "Exact (0m)", delta: 12 },
  { offsetMin: 15, label: "+/- 15m", delta: 0 },
  { offsetMin: 30, label: "+/- 30m", delta: -14 },
];

interface MatchingEngineSectionProps {
  selectedRoute: CorridorRoute;
  onSelectRoute: (route: CorridorRoute) => void;
}

export function MatchingEngineSection({
  selectedRoute,
  onSelectRoute,
}: MatchingEngineSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [windowOffset, setWindowOffset] = useState(15);

  const selectedWindow =
    TIME_WINDOWS.find((w) => w.offsetMin === windowOffset) ?? TIME_WINDOWS[1];

  const adjustedTimeScore = Math.max(
    35,
    Math.min(100, selectedRoute.scores.time + selectedWindow.delta)
  );
  const adjustedTotal = Number(
    (
      selectedRoute.totalScore +
      (adjustedTimeScore - selectedRoute.scores.time) * 0.2
    ).toFixed(1)
  );

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.from(".matcher-reveal", {
        y: 16,
        opacity: 0,
        duration: 0.38,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 92%",
          once: true,
        },
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      id="matching"
      ref={sectionRef}
      className="paper-grid-tint relative w-full px-4 py-16 md:px-10 md:py-24"
    >
      <div className="relative z-10 mx-auto max-w-[1344px]">
        <div className="matcher-reveal flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h2 className="font-display max-w-[780px] text-[clamp(2rem,4vw,3.5rem)] font-bold uppercase leading-[0.98] tracking-[-0.02em] text-[#172a46]">
            Two-Stage Route{" "}
            <span className="hl-mark">Compatibility Score</span>
          </h2>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.08em] text-[#1d7a46]">
            <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{selectedRoute.syntheticNote}</span>
          </span>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Left card echoing Examify card style with subtle red margin line */}
          <div className="matcher-reveal relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[6px_6px_0_#172a46] md:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-5 top-0 w-[1.5px] bg-[#e04f5f]/45"
            />
            <div className="pl-3">
              <div className="flex flex-wrap gap-2.5" role="tablist" aria-label="Sample campus corridors">
                {SAMPLE_CORRIDORS.map((route) => {
                  const active = route.id === selectedRoute.id;
                  return (
                    <button
                      key={route.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectRoute(route)}
                      className={`btn-press rounded-lg border-[1.5px] px-4 py-2 text-sm font-semibold ${
                        active
                          ? "border-[#172a46] bg-[#172a46] text-white"
                          : "btn-outline-paper border-[#b3cbe2] bg-white text-[#172a46]"
                      }`}
                    >
                      {route.pickup}
                    </button>
                  );
                })}
              </div>

              <div className="paper-grid mt-7 rounded-xl border border-[#b3cbe2] p-5">
                <svg
                  viewBox="0 0 640 210"
                  className="h-auto w-full"
                  role="img"
                  aria-label={`Corridor schematic from ${selectedRoute.pickup} through ${selectedRoute.waypoint} to ${selectedRoute.destination}`}
                >
                  <circle
                    cx="92"
                    cy="142"
                    r="44"
                    fill="#fdf6c3"
                    fillOpacity="0.55"
                    stroke="#2563a8"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx="548"
                    cy="62"
                    r="36"
                    fill="#e1f3e8"
                    fillOpacity="0.7"
                    stroke="#1d7a46"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />

                  <path
                    d="M 54 156 C 175 162, 265 92, 340 96 C 425 100, 480 62, 576 58"
                    fill="none"
                    stroke="#b3cbe2"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />

                  <path
                    d="M 92 142 C 195 148, 270 94, 340 96 C 425 100, 480 62, 548 62"
                    fill="none"
                    stroke="#172a46"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                  />

                  {/* Animated flow along active OSRM road corridor */}
                  <path
                    d="M 92 142 C 195 148, 270 94, 340 96 C 425 100, 480 62, 548 62"
                    fill="none"
                    stroke="#f7e64a"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="dash-flow"
                  />

                  <circle cx="92" cy="142" r="8" fill="#172a46" />
                  <circle cx="340" cy="96" r="7" fill="#f7e64a" stroke="#172a46" strokeWidth="3" />
                  <circle cx="548" cy="62" r="8" fill="#1d7a46" />

                  <text x="92" y="198" textAnchor="middle" fill="#172a46" fontSize="13" fontWeight="700">
                    {selectedRoute.pickup}
                  </text>
                  <text x="340" y="76" textAnchor="middle" fill="#2563a8" fontSize="13" fontWeight="700">
                    {selectedRoute.waypoint}
                  </text>
                  <text x="530" y="114" textAnchor="middle" fill="#172a46" fontSize="13" fontWeight="700">
                    {selectedRoute.destination}
                  </text>
                </svg>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#d6e8f5] pl-3 pt-5 sm:grid-cols-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">Pickup Offset</p>
                <p className="font-display mt-1 text-xl font-bold tabular-nums text-[#172a46]">
                  {selectedRoute.pickupOffsetM} m
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">Gate Offset</p>
                <p className="font-display mt-1 text-xl font-bold tabular-nums text-[#172a46]">
                  {selectedRoute.dropoffOffsetM} m
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">Overlap</p>
                <p className="font-display mt-1 text-xl font-bold tabular-nums text-[#1d7a46]">
                  {selectedRoute.overlapPct}%
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">Detour</p>
                <p className="font-display mt-1 text-xl font-bold tabular-nums text-[#2563a8]">
                  +{selectedRoute.detourMin} min
                </p>
              </div>
            </div>
          </div>

          {/* Right card: 5-Factor Weighted Compatibility Matrix */}
          <div className="matcher-reveal relative overflow-hidden rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[6px_6px_0_#172a46] md:p-8">
            <BorderBeam
              size={140}
              duration={8}
              borderWidth={2}
              colorFrom="#f7e64a"
              colorTo="#2563a8"
            />

            <div className="flex items-start justify-between gap-4 border-b border-[#d6e8f5] pb-6">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563a8]">
                  <ChartColumn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{selectedRoute.label}</span>
                </p>
                <p className="mt-1 text-sm text-[#3c5072]">
                  Departs {selectedRoute.departure} · {selectedRoute.distanceKm} km · {selectedRoute.seatsAvailable} seats left
                </p>
              </div>
              <div className="rounded-xl border border-[#172a46] bg-[#fdf6c3] px-3.5 py-2 text-right">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#3c5072]">
                  Match Score
                </span>
                <div className="font-display text-3xl font-bold tabular-nums text-[#172a46]">
                  <NumberTicker
                    key={`${selectedRoute.id}-${windowOffset}`}
                    value={adjustedTotal}
                    decimalPlaces={1}
                    className="text-[#172a46] dark:text-[#172a46]"
                  />
                </div>
              </div>
            </div>

            {/* Interactive Departure Window Tester */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] px-3.5 py-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Departure Offset
              </span>
              <div className="inline-flex gap-1">
                {TIME_WINDOWS.map((win) => {
                  const active = win.offsetMin === windowOffset;
                  return (
                    <button
                      key={win.offsetMin}
                      type="button"
                      onClick={() => setWindowOffset(win.offsetMin)}
                      className={`btn-press rounded-lg px-2.5 py-1 text-xs font-bold ${
                        active
                          ? "bg-[#172a46] text-[#f7e64a]"
                          : "bg-white text-[#3c5072] hover:text-[#172a46]"
                      }`}
                    >
                      {win.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-4">
              {SCORE_WEIGHTS.map((factor) => {
                const factorScore =
                  factor.key === "time"
                    ? adjustedTimeScore
                    : selectedRoute.scores[factor.key];
                const Icon = FACTOR_ICONS[factor.key];
                return (
                  <div key={factor.key}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="inline-flex items-center gap-2 font-semibold text-[#172a46]">
                        <Icon className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                        <span>{factor.label}</span>
                        <span className="text-xs font-normal text-[#5a6a84]">({factor.rule})</span>
                      </span>
                      <span className="font-display font-bold tabular-nums text-[#172a46]">
                        {factorScore} · {factor.weight}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e3eff9]">
                      <div
                        className="h-full rounded-full bg-[#172a46] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                        style={{ width: `${factorScore}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] px-3.5 py-2.5 text-xs font-semibold text-[#3c5072]">
              <BadgeCheck className="h-4 w-4 shrink-0 text-[#1d7a46]" aria-hidden="true" />
              <span>Direction check enforces pickup before drop-off along OSRM geometry.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
