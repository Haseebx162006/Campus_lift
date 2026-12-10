"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { CampusLiftMark } from "@/components/landing/CampusLiftMark";

const INTRO_SEEN_KEY = "campuslift:intro-seen";
const ASSET_CACHE_NAME = "campuslift-assets-v1";
const HERO_PLATE_SRC = "/plates/gateway-corridor.png";
const MAX_WAIT_MS = 8000;

type PreloaderStatus = "checking" | "loading" | "fading" | "done";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

async function preloadAndCachePlate(src: string): Promise<void> {
  const cachePromise = (async () => {
    try {
      if ("caches" in window) {
        const cache = await caches.open(ASSET_CACHE_NAME);
        const cached = await cache.match(src);
        if (!cached) {
          const response = await fetch(src, { cache: "force-cache" });
          if (response.ok) {
            await cache.put(src, response.clone());
          }
        }
      }
    } catch {
      // Cache API may be unavailable in restricted contexts; HTTP cache still applies.
    }
  })();

  const imagePromise = new Promise<void>((resolve) => {
    const img = new window.Image();
    img.src = src;

    const finish = () => {
      if (typeof img.decode === "function") {
        img.decode().then(resolve, resolve);
      } else {
        resolve();
      }
    };

    if (img.complete && img.naturalWidth > 0) {
      finish();
      return;
    }

    img.onload = finish;
    img.onerror = () => resolve();
  });

  await Promise.all([cachePromise, imagePromise]);
}

export function FirstVisitPreloader() {
  const [status, setStatus] = useState<PreloaderStatus>("checking");

  useIsomorphicLayoutEffect(() => {
    try {
      if (window.localStorage.getItem(INTRO_SEEN_KEY) === "1") {
        setStatus("done");
        return;
      }
    } catch {
      setStatus("done");
      return;
    }

    setStatus("loading");
  }, []);

  useEffect(() => {
    if (status !== "loading") return;

    let cancelled = false;
    let fadeTimer: number | undefined;
    let safetyTimer: number | undefined;

    const completeIntro = () => {
      if (cancelled) return;
      try {
        window.localStorage.setItem(INTRO_SEEN_KEY, "1");
      } catch {
        // Ignore storage write errors in private browsing.
      }
      setStatus("fading");
      fadeTimer = window.setTimeout(() => {
        if (!cancelled) setStatus("done");
      }, 360);
    };

    safetyTimer = window.setTimeout(completeIntro, MAX_WAIT_MS);

    preloadAndCachePlate(HERO_PLATE_SRC).then(() => {
      if (safetyTimer !== undefined) {
        window.clearTimeout(safetyTimer);
      }
      completeIntro();
    });

    return () => {
      cancelled = true;
      if (fadeTimer !== undefined) window.clearTimeout(fadeTimer);
      if (safetyTimer !== undefined) window.clearTimeout(safetyTimer);
    };
  }, [status]);

  if (status === "done" || status === "checking") {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading CampusLift"
      className={`paper-grid fixed inset-0 z-50 flex flex-col items-center justify-center px-6 transition-opacity duration-300 ease-out ${
        status === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-5 rounded-2xl border-2 border-[#172a46] bg-white px-8 py-7 shadow-[6px_6px_0_#172a46]">
        <div className="flex items-center gap-3">
          <div className="animate-pulse">
            <CampusLiftMark size={38} />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-[#172a46]">
            CampusLift
          </span>
        </div>

        {/* Route-corridor loading animation */}
        <div className="relative h-2 w-52 overflow-hidden rounded-full border border-[#172a46]/20 bg-[#f2f7fc]">
          <div className="h-full w-1/2 animate-[campuslift-route_1.15s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-[#2563a8] via-[#f7e64a] to-[#e04f5f]" />
        </div>

        <p className="text-xs font-semibold tracking-wide text-[#3c5072] uppercase">
          Preparing campus corridor…
        </p>
      </div>

      <style jsx>{`
        @keyframes campuslift-route {
          0% {
            transform: translateX(-110%);
          }
          100% {
            transform: translateX(220%);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          div {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
