"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowRight,
  BadgeCheck,
  Car,
  Compass,
  Lock,
  MapPin,
  MessageSquareText,
  Route,
  ShieldCheck,
  TicketCheck,
} from "lucide-react";
import RotatingText from "@/components/RotatingText";
import SpotlightCard from "@/components/SpotlightCard";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type WorkflowRole = "passenger" | "driver";

interface WorkflowStep {
  step: string;
  title: string;
  summary: string;
  detail: string;
  icon: typeof MapPin;
}

const WORKFLOW_STEPS: Record<WorkflowRole, WorkflowStep[]> = {
  passenger: [
    {
      step: "01",
      title: "Pin Pickup & Gate",
      summary: "Choose a saved stop or drop a coordinate pin along your morning route to COMSATS Lahore.",
      detail: "Leaflet + 3-decimal privacy mask",
      icon: MapPin,
    },
    {
      step: "02",
      title: "Score Live Corridors",
      summary: "Stage 1 filters 3 km pickup and 2 km gate buffers; Stage 2 ranks 5 weighted route factors.",
      detail: ">= 60% directional overlap",
      icon: Compass,
    },
    {
      step: "03",
      title: "Lock a Seat Safely",
      summary: "Submit your seat request against live availability backed by serialized SQL seat guards.",
      detail: "Zero double-booking races",
      icon: TicketCheck,
    },
    {
      step: "04",
      title: "Unlock Pin & Chat",
      summary: "Once approved and within 24 hours of departure, exact meeting coordinates and trip chat open.",
      detail: "Real-time WebSocket trip chat",
      icon: MessageSquareText,
    },
  ],
  driver: [
    {
      step: "01",
      title: "Verify Your Vehicle",
      summary: "Submit vehicle details and campus driver approval once from your verified @cuilahore account.",
      detail: "Admin-reviewed driver access",
      icon: Car,
    },
    {
      step: "02",
      title: "Publish Road Polyline",
      summary: "Set start, optional highway waypoints, campus gate, seat count, and maximum detour budget.",
      detail: "OSRM geometry stored once",
      icon: Route,
    },
    {
      step: "03",
      title: "Approve Seat Requests",
      summary: "Review passenger pickup offsets and accept requests through atomic seat-decrement procedures.",
      detail: "Transaction-safe seat counts",
      icon: ShieldCheck,
    },
    {
      step: "04",
      title: "Coordinate Departure",
      summary: "Confirmed passengers join your trip chat and view the exact pickup pin inside 24 hours.",
      detail: "Departure & status alerts",
      icon: Lock,
    },
  ],
};

export function TripLifecycleSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [role, setRole] = useState<WorkflowRole>("passenger");

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.from(".lifecycle-lead", {
        y: 14,
        opacity: 0,
        duration: 0.36,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 92%",
          once: true,
        },
      });

      gsap.from(".lifecycle-step", {
        y: 16,
        opacity: 0,
        duration: 0.38,
        stagger: { each: 0.05, from: "start" },
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: ".lifecycle-grid",
          start: "top 92%",
          once: true,
        },
      });
    },
    { scope: sectionRef }
  );

  const steps = WORKFLOW_STEPS[role];

  return (
    <section
      id="workflow"
      ref={sectionRef}
      className="relative w-full border-t border-[#d6e8f5] px-4 py-16 md:px-10 md:py-24"
    >
      <div className="relative z-10 mx-auto max-w-[1344px]">
        <div className="lifecycle-lead flex flex-col justify-between gap-6 border-b border-[#d6e8f5] pb-8 lg:flex-row lg:items-end">
          <div className="max-w-[720px]">
            <h2 className="font-display text-[clamp(2rem,4vw,3.4rem)] font-bold uppercase leading-[0.98] tracking-[-0.02em] text-[#172a46]">
              Four Steps From Pin To{" "}
              <RotatingText
                texts={["Campus Gate.", "Confirmed Seat.", "Shared Commute."]}
                effect="slide"
                highlight
                highlightColor="#f7e64a"
                rotationInterval={2600}
                staggerDuration={0.015}
                mainClassName="inline-flex align-baseline font-bold text-[#172a46]"
              />
            </h2>
            <p className="mt-4 max-w-[580px] text-base leading-relaxed text-[#3c5072]">
              Switch between passenger and driver views to trace how CampusLift coordinates daily university commutes without guesswork or unverified riders.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Workflow perspective"
            className="inline-flex w-fit rounded-xl border-2 border-[#172a46] bg-white p-1 shadow-[var(--shadow-paper)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={role === "passenger"}
              onClick={() => setRole("passenger")}
              className={`btn-press inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider ${
                role === "passenger"
                  ? "bg-[#172a46] text-white"
                  : "text-[#3c5072] hover:text-[#172a46]"
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Riding to Campus</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === "driver"}
              onClick={() => setRole("driver")}
              className={`btn-press inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider ${
                role === "driver"
                  ? "bg-[#172a46] text-white"
                  : "text-[#3c5072] hover:text-[#172a46]"
              }`}
            >
              <Car className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Driving a Corridor</span>
            </button>
          </div>
        </div>

        {/* Connected animated timeline rail on desktop */}
        <div className="relative mt-10">
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 16"
            preserveAspectRatio="none"
            className="pointer-events-none absolute left-[8%] right-[8%] top-8 hidden h-4 w-[84%] lg:block"
          >
            <line
              x1="0"
              y1="8"
              x2="1200"
              y2="8"
              stroke="#b3cbe2"
              strokeWidth="2.5"
              className="dash-flow"
            />
          </svg>

          <AnimatePresence mode="wait">
            <motion.div
              key={role}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="lifecycle-grid grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
            >
              {steps.map((item) => {
                const Icon = item.icon;
                return (
                  <SpotlightCard
                    key={`${role}-${item.step}`}
                    theme="light"
                    spotlightColor="#f7e64a"
                    intensity={0.28}
                    borderGlow={0.8}
                    spotlightSize={220}
                    className="lifecycle-step flex flex-col justify-between rounded-2xl border-[1.5px] border-[#b3cbe2] bg-white/95 p-6 shadow-[var(--shadow-paper)] transition-[border-color,box-shadow] duration-200 hover:border-[#172a46] hover:shadow-[var(--shadow-lift)]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#172a46] bg-[#f7e64a] text-[#172a46]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="font-display text-xl font-bold tabular-nums text-[#2563a8]">
                          {item.step}
                        </span>
                      </div>

                      <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#172a46]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#3c5072]">
                        {item.summary}
                      </p>
                    </div>

                    <p className="mt-5 flex items-center gap-1.5 border-t border-[#d6e8f5] pt-3.5 text-xs font-bold uppercase tracking-[0.06em] text-[#1d7a46]">
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{item.detail}</span>
                    </p>
                  </SpotlightCard>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]/90 px-6 py-4">
          <p className="text-sm font-semibold text-[#172a46]">
            Ready to test {role === "passenger" ? "corridor search" : "driver ride publishing"} with your COMSATS Lahore credentials?
          </p>
          <Link
            href={role === "passenger" ? "/login?next=/search" : "/login?next=/rides/new"}
            className="btn-press btn-primary-navy inline-flex items-center gap-2 rounded-xl bg-[#172a46] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
          >
            <span>{role === "passenger" ? "Open Ride Search" : "Open Offer Ride"}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
