"use client";

import { useRef, useState } from "react";
import { motion } from "motion/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Navigation,
  RotateCcw,
  Users,
  Zap,
} from "lucide-react";
import SpotlightCard from "@/components/SpotlightCard";
import { SAMPLE_CORRIDORS, type CorridorRoute } from "@/data/corridors";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type SimulationState = "idle" | "running" | "settled";

interface AtomicBookingAndCorridorsSectionProps {
  selectedRoute: CorridorRoute;
  onSelectRoute: (route: CorridorRoute) => void;
}

export function AtomicBookingAndCorridorsSection({
  selectedRoute,
  onSelectRoute,
}: AtomicBookingAndCorridorsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [simState, setSimState] = useState<SimulationState>("idle");
  const [seatsLeft, setSeatsLeft] = useState(1);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.from(".arch-reveal", {
        y: 16,
        opacity: 0,
        duration: 0.36,
        stagger: { each: 0.06, from: "start" },
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 94%",
          once: true,
        },
      });
    },
    { scope: sectionRef }
  );

  function runConcurrencySimulation() {
    if (simState === "running") return;
    setSimState("running");
    setSeatsLeft(1);
    window.setTimeout(() => {
      setSeatsLeft(0);
      setSimState("settled");
    }, 340);
  }

  function resetSimulation() {
    setSimState("idle");
    setSeatsLeft(1);
  }

  return (
    <section
      id="corridor-directory"
      ref={sectionRef}
      className="paper-grid-tint relative w-full border-t border-[#d6e8f5] px-4 py-16 md:px-10 md:py-24"
    >
      <div className="relative z-10 mx-auto max-w-[1344px]">
        <div className="arch-reveal flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-8 md:flex-row md:items-end">
          <h2 className="font-display max-w-[740px] text-[clamp(2rem,4vw,3.4rem)] font-bold uppercase leading-[0.98] tracking-[-0.02em] text-[#172a46]">
            Active Lahore Corridors &amp;{" "}
            <span className="hl-mark">Race-Safe Booking</span>
          </h2>
          <p className="max-w-[400px] text-sm leading-relaxed text-[#3c5072]">
            Select any sample corridor to inspect its spatial metrics, or trigger a simulated last-seat race to see SQL Server transaction locking in action.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          {/* Left: Interactive Corridor Directory Cards */}
          <div className="arch-reveal flex flex-col gap-4">
            {SAMPLE_CORRIDORS.map((route) => {
              const active = route.id === selectedRoute.id;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => onSelectRoute(route)}
                  className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563a8]"
                >
                  <SpotlightCard
                    theme="light"
                    spotlightColor={active ? "#f7e64a" : "#2563a8"}
                    intensity={active ? 0.34 : 0.16}
                    borderGlow={0.85}
                    spotlightSize={260}
                    className={`rounded-2xl border-2 p-5 transition-[border-color,box-shadow,background-color] duration-200 ${
                      active
                        ? "border-[#172a46] bg-white shadow-[var(--shadow-lift)]"
                        : "border-[#b3cbe2] bg-white/90 shadow-[var(--shadow-paper)] hover:border-[#172a46]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`grid h-10 w-10 place-items-center rounded-xl border ${
                            active
                              ? "border-[#172a46] bg-[#f7e64a] text-[#172a46]"
                              : "border-[#d6e8f5] bg-[#f2f7fc] text-[#2563a8]"
                          }`}
                        >
                          <Navigation className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <h3 className="font-display text-base font-bold text-[#172a46]">
                            {route.pickup} → {route.waypoint} → {route.destination}
                          </h3>
                          <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#5a6a84]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
                              {route.departure} ({route.durationMin} min)
                            </span>
                            <span>{route.distanceKm} km OSRM path</span>
                            <span>+{route.detourMin} min max detour</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 py-1 text-xs font-bold tabular-nums text-[#1d7a46]">
                          {route.overlapPct}% overlap
                        </span>
                        <span className="font-display rounded-lg bg-[#172a46] px-2.5 py-1 text-sm font-bold tabular-nums text-[#f7e64a]">
                          {route.totalScore}
                        </span>
                      </div>
                    </div>
                  </SpotlightCard>
                </button>
              );
            })}

            <p className="mt-1 text-xs font-medium text-[#5a6a84]">
              Synthetic route benchmarks derived from the CampusLift architectural specification (3 km pickup / 2 km drop-off corridor buffers).
            </p>
          </div>

          {/* Right: Interactive Atomic Seat Lock Simulator */}
          <div className="arch-reveal rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[var(--shadow-lift)] md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d6e8f5] pb-5">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563a8]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Serialized SQL Seat Guard</span>
                </p>
                <h3 className="font-display mt-1 text-xl font-bold text-[#172a46]">
                  Last-Seat Concurrency Test
                </h3>
              </div>

              <div className="inline-flex items-center gap-2 rounded-xl border border-[#172a46] bg-[#fdf6c3] px-3.5 py-2">
                <Users className="h-4 w-4 text-[#172a46]" aria-hidden="true" />
                <span className="font-display text-sm font-bold tabular-nums text-[#172a46]">
                  {seatsLeft} {seatsLeft === 1 ? "seat left" : "seats left"}
                </span>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#3c5072]">
              When two students accept or claim the final seat on <strong className="text-[#172a46]">{selectedRoute.label}</strong> in the same millisecond, CampusLift serializes the seat decrement inside a SQL Server stored procedure.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <motion.div
                animate={{
                  scale: simState === "settled" ? 1 : 0.99,
                  opacity: 1,
                }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                className={`rounded-xl border p-4 transition-colors duration-200 ${
                  simState === "settled"
                    ? "border-[#1d7a46]/40 bg-[#e1f3e8]"
                    : "border-[#d6e8f5] bg-[#f2f7fc]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#172a46]">
                    Request #1 · Ayesha
                  </span>
                  {simState === "settled" ? (
                    <CheckCircle2 className="h-4 w-4 text-[#1d7a46]" aria-hidden="true" />
                  ) : null}
                </div>
                <p className="mt-2 text-xs font-semibold text-[#3c5072]">
                  {simState === "idle" && "Waiting to request final seat"}
                  {simState === "running" && "Acquiring row lock (UPDLOCK)..."}
                  {simState === "settled" && "Confirmed — seat count atomically updated 1 -> 0"}
                </p>
              </motion.div>

              <motion.div
                animate={{
                  scale: simState === "settled" ? 1 : 0.99,
                  opacity: 1,
                }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                className={`rounded-xl border p-4 transition-colors duration-200 ${
                  simState === "settled"
                    ? "border-[#c2343f]/35 bg-[#fce7e9]"
                    : "border-[#d6e8f5] bg-[#f2f7fc]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#172a46]">
                    Request #2 · Bilal
                  </span>
                  {simState === "settled" ? (
                    <AlertTriangle className="h-4 w-4 text-[#c2343f]" aria-hidden="true" />
                  ) : null}
                </div>
                <p className="mt-2 text-xs font-semibold text-[#3c5072]">
                  {simState === "idle" && "Simultaneous tap at 07:29:59.012"}
                  {simState === "running" && "Queued behind transaction lock..."}
                  {simState === "settled" && "Blocked safely — 0 seats left, double-book prevented"}
                </p>
              </motion.div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runConcurrencySimulation}
                disabled={simState === "running" || simState === "settled"}
                className="btn-press btn-primary-navy inline-flex h-11 items-center gap-2 rounded-xl bg-[#172a46] px-5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Zap className="h-4 w-4 text-[#f7e64a]" aria-hidden="true" />
                <span>
                  {simState === "running"
                    ? "Locking Seat..."
                    : simState === "settled"
                      ? "Simulation Complete"
                      : "Simulate Simultaneous Requests"}
                </span>
              </button>

              {simState !== "idle" && (
                <button
                  type="button"
                  onClick={resetSimulation}
                  className="btn-press btn-outline-paper inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
