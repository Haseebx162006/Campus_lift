"use client";

import { useRef, useState } from "react";
import { HeroSection } from "@/components/landing/HeroSection";
import { CorridorStagesSection } from "@/components/landing/CorridorStagesSection";
import { MatchingEngineSection } from "@/components/landing/MatchingEngineSection";
import { TrustAndAccessSection } from "@/components/landing/TrustAndAccessSection";
import { SAMPLE_CORRIDORS, type CorridorRoute } from "@/data/corridors";

export default function HomePage() {
  const [selectedRoute, setSelectedRoute] = useState<CorridorRoute>(SAMPLE_CORRIDORS[0]);
  const accessInputRef = useRef<HTMLInputElement>(null);

  return (
    <main className="min-h-screen bg-[#ffffff] text-[#172a46]">
      <HeroSection activeRouteId={selectedRoute.id} />
      <CorridorStagesSection />
      <MatchingEngineSection
        selectedRoute={selectedRoute}
        onSelectRoute={setSelectedRoute}
      />
      <TrustAndAccessSection accessInputRef={accessInputRef} />
    </main>
  );
}
