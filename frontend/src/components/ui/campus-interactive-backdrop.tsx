"use client";

import type { ReactNode } from "react";
import ClickSpark from "@/components/ClickSpark";
import { PaperGridRipple } from "@/components/ui/paper-grid-ripple";

/**
 * Global interactive canvas layer wrapping every route:
 * 1. `PaperGridRipple`: 24px quantized graph-paper cursor trail & click shockwave.
 * 2. `ClickSpark`: React Bits radial line burst in CampusLift notebook ink/highlight colors.
 */
export function CampusInteractiveBackdrop({ children }: { children: ReactNode }) {
  return (
    <ClickSpark
      sparkColor={["#e04f5f", "#f7e64a", "#2563a8"]}
      sparkSize={10}
      sparkRadius={22}
      sparkCount={7}
      sparkWidth={2}
      duration={380}
      easing="ease-out"
      randomness={0.18}
      className="min-h-dvh w-full"
    >
      <PaperGridRipple />
      {children}
    </ClickSpark>
  );
}
