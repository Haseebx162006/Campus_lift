"use client";

import dynamic from "next/dynamic";
import type { LeafletPinMapProps, MapPinItem } from "./LeafletPinMap";

export type { MapPinItem };

export const PinMap = dynamic<LeafletPinMapProps>(
  () => import("./LeafletPinMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] w-full items-center justify-center rounded-2xl border-2 border-[#172a46] bg-[#f2f7fc] text-sm font-semibold text-[#5a6a84]">
        Loading interactive corridor map...
      </div>
    ),
  }
);
