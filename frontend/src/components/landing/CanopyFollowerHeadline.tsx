"use client";

import { useState, type ReactNode } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";
import {
  Activity,
  BadgeCheck,
  ChartColumn,
  Lock,
  ShieldCheck,
} from "lucide-react";
import SplitText from "@/components/SplitText";

interface FollowerToken {
  id: string;
  label: string;
  detail: string;
  icon: ReactNode;
}

const FOLLOWER_TOKENS: FollowerToken[] = [
  {
    id: "corridor",
    label: "CORRIDOR",
    detail: "3 km Highway Buffer · OSRM",
    icon: <Activity className="h-3.5 w-3.5 text-[#172a46]" aria-hidden="true" />,
  },
  {
    id: "matched",
    label: "MATCHED",
    detail: "5-Factor Route Score",
    icon: <ChartColumn className="h-3.5 w-3.5 text-[#172a46]" aria-hidden="true" />,
  },
  {
    id: "for",
    label: "FOR",
    detail: "@cuilahore.edu.pk Only",
    icon: <BadgeCheck className="h-3.5 w-3.5 text-[#1d7a46]" aria-hidden="true" />,
  },
  {
    id: "comsats",
    label: "COMSATS",
    detail: "Verified Campus Peers",
    icon: <ShieldCheck className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />,
  },
  {
    id: "lahore",
    label: "LAHORE",
    detail: "Atomic Seat Lock · <24h Reveal",
    icon: <Lock className="h-3.5 w-3.5 text-[#e04f5f]" aria-hidden="true" />,
  },
];

interface CanopyFollowerHeadlineProps {
  reducedMotion: boolean;
}

/** Interactive hero canopy headline where characters spring under the pointer and follower words track the cursor. */
export function CanopyFollowerHeadline({ reducedMotion }: CanopyFollowerHeadlineProps) {
  const [activeToken, setActiveToken] = useState<FollowerToken | null>(null);

  const rawX = useMotionValue(-240);
  const rawY = useMotionValue(-240);
  const springX = useSpring(rawX, { stiffness: 360, damping: 28, mass: 0.45 });
  const springY = useSpring(rawY, { stiffness: 360, damping: 28, mass: 0.45 });

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>, line: 1 | 2) {
    if (reducedMotion || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratioX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));

    rawX.set(e.clientX + 14);
    rawY.set(e.clientY - 62);

    if (line === 1) {
      setActiveToken(ratioX < 0.54 ? FOLLOWER_TOKENS[0] : FOLLOWER_TOKENS[1]);
    } else {
      if (ratioX < 0.24) setActiveToken(FOLLOWER_TOKENS[2]);
      else if (ratioX < 0.64) setActiveToken(FOLLOWER_TOKENS[3]);
      else setActiveToken(FOLLOWER_TOKENS[4]);
    }
  }

  return (
    <div
      className="relative mx-auto w-full max-w-[1320px] select-none text-center"
      onPointerLeave={() => setActiveToken(null)}
    >
      {reducedMotion ? (
        <h1 className="font-display text-[clamp(2.35rem,6.5vw,6.25rem)] font-bold uppercase leading-[0.94] tracking-[-0.025em] text-[#172a46]">
          CORRIDOR MATCHED
          <br />
          FOR <span className="hl-mark">COMSATS LAHORE</span>
        </h1>
      ) : (
        <div className="flex flex-col items-center">
          <div onPointerMove={(e) => handlePointerMove(e, 1)} className="w-full cursor-default">
            <SplitText
              text="CORRIDOR MATCHED"
              tag="h1"
              splitType="chars"
              effect="rise"
              hoverEffect="lift"
              mask={false}
              trigger="load"
              delay={24}
              duration={0.7}
              textAlign="center"
              className="font-display block w-full text-[clamp(2.35rem,6.5vw,6.25rem)] font-bold uppercase leading-[0.94] tracking-[-0.025em] text-[#172a46]"
            />
          </div>
          <div onPointerMove={(e) => handlePointerMove(e, 2)} className="relative w-full cursor-default">
            <SplitText
              text="FOR COMSATS LAHORE"
              tag="span"
              splitType="chars"
              effect="rise"
              hoverEffect="lift"
              mask={false}
              trigger="load"
              delay={24}
              duration={0.75}
              textAlign="center"
              className="font-display block w-full text-[clamp(2.35rem,6.5vw,6.25rem)] font-bold uppercase leading-[0.94] tracking-[-0.025em] text-[#172a46] [&_.split-char]:transition-colors hover:[&_.split-char]:text-[#2563a8]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none mx-auto -mt-3 block h-3.5 w-[min(70%,820px)] rounded-sm bg-[#f7e64a]/85"
            />
          </div>
        </div>
      )}

      {/* Floating cursor-follower word chip matching Examify's highlight note pill */}
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ x: springX, y: springY }}
          animate={{
            opacity: activeToken ? 1 : 0,
            scale: activeToken ? 1 : 0.88,
            rotate: activeToken ? -2 : 0,
          }}
          transition={{ duration: 0.16 }}
          className="pointer-events-none fixed left-0 top-0 z-50 hidden items-center gap-2 rounded-lg border-2 border-[#172a46] bg-[#f7e64a] px-3 py-1.5 text-[#172a46] shadow-[0_8px_20px_-8px_rgba(23,42,70,0.35)] md:inline-flex"
        >
          {activeToken?.icon}
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-[#172a46]">
            {activeToken?.label}
          </span>
          <span className="text-xs font-semibold text-[#3c5072]">
            {activeToken?.detail}
          </span>
        </motion.div>
      )}
    </div>
  );
}
