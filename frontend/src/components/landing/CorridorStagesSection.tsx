"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Activity, Lock, Scale } from "lucide-react";
import { PIPELINE_STAGES } from "@/data/corridors";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STAGE_ICONS = [Activity, Scale, Lock];

export function CorridorStagesSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.from(".pipeline-stage", {
        y: 26,
        opacity: 0,
        duration: 0.65,
        stagger: 0.14,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 82%",
          once: true,
        },
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      id="corridors"
      ref={sectionRef}
      className="w-full border-y border-[#25395a] bg-[#0f1a2b] px-4 py-16 text-[#e8eef7] md:px-10 md:py-24"
    >
      <div className="mx-auto max-w-[1344px]">
        <div className="flex flex-col justify-between gap-6 border-b border-[#25395a] pb-8 md:flex-row md:items-end">
          <h2 className="font-display max-w-[740px] text-[clamp(2rem,4.3vw,3.75rem)] font-bold uppercase leading-[0.98] tracking-[-0.02em] text-white">
            How Every Campus Ride{" "}
            <span className="text-[#e8d93f]">Locks Along Your Corridor</span>
          </h2>
          <p className="max-w-[380px] text-base leading-relaxed text-[#b7c4d8]">
            Built around OSRM highway polylines and SQL Server spatial buffers so detours stay small and seats never double-book.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {PIPELINE_STAGES.map((item, idx) => {
            const StageIcon = STAGE_ICONS[idx] || Activity;
            return (
              <article
                key={item.step}
                className="pipeline-stage flex flex-col justify-between rounded-2xl border border-[#36507a] bg-[#15233a] p-6 shadow-[0_8px_22px_-10px_rgba(0,0,0,0.45)]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-2xl font-bold tabular-nums text-[#e8d93f]">
                      {item.step}
                    </span>
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#36507a] bg-[#1e3150] text-[#e8d93f]">
                      <StageIcon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="font-display mt-4 text-xl font-bold tracking-tight text-white">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-[#b7c4d8]">
                    {item.summary}
                  </p>
                </div>
                <p className="font-display mt-6 border-t border-[#25395a] pt-4 text-xs font-bold uppercase tracking-[0.09em] text-[#7fb2ff]">
                  {item.spec}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
