"use client";

import { useRef, useState } from "react";
import { FirstVisitPreloader } from "@/components/landing/FirstVisitPreloader";
import { HeroSection } from "@/components/landing/HeroSection";
import { CorridorStagesSection } from "@/components/landing/CorridorStagesSection";
import { MatchingEngineSection } from "@/components/landing/MatchingEngineSection";
import { TripLifecycleSection } from "@/components/landing/TripLifecycleSection";
import { AtomicBookingAndCorridorsSection } from "@/components/landing/AtomicBookingAndCorridorsSection";
import { TrustAndAccessSection } from "@/components/landing/TrustAndAccessSection";
import { SAMPLE_CORRIDORS, type CorridorRoute } from "@/data/corridors";

export default function HomePage() {
  const [selectedRoute, setSelectedRoute] = useState<CorridorRoute>(SAMPLE_CORRIDORS[0]);
  const accessInputRef = useRef<HTMLInputElement>(null);

  return (
    <main className="min-h-screen text-[#172a46]">
      <FirstVisitPreloader />
      <HeroSection activeRouteId={selectedRoute.id} />
      <CorridorStagesSection />
      <MatchingEngineSection
        selectedRoute={selectedRoute}
        onSelectRoute={setSelectedRoute}
      />
      <TripLifecycleSection />
      <AtomicBookingAndCorridorsSection
        selectedRoute={selectedRoute}
        onSelectRoute={setSelectedRoute}
      />
      <TrustAndAccessSection accessInputRef={accessInputRef} />
    </main>
  );
}
