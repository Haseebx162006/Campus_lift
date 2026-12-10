"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  MapPin,
  Star,
  Users,
} from "lucide-react";
import type { MatchResultItem } from "@/lib/api";
import { cn } from "@/lib/utils";

interface MatchScoreCardProps {
  match: MatchResultItem;
  selected?: boolean;
  onSelect?: (match: MatchResultItem) => void;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function MatchScoreCard({
  match,
  selected = false,
  onSelect,
}: MatchScoreCardProps) {
  const scorePct = Math.round(
    match.match_score <= 1 ? match.match_score * 100 : match.match_score
  );
  const overlapPct = Math.round(
    match.overlap_ratio <= 1 ? match.overlap_ratio * 100 : match.overlap_ratio
  );

  return (
    <article
      onClick={() => onSelect?.(match)}
      className={cn(
        "cursor-pointer rounded-2xl border-2 bg-white p-5 transition-all",
        selected
          ? "border-[#172a46] shadow-[5px_5px_0_#172a46]"
          : "border-[#b3cbe2] hover:border-[#172a46]"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[#f7e64a] px-3 py-1 font-display text-xs font-bold text-[#172a46]">
              {scorePct}% match
            </span>
            <span className="rounded-full border border-[#d6e8f5] bg-[#f2f7fc] px-2.5 py-0.5 text-xs font-bold text-[#2563a8]">
              {overlapPct}% corridor overlap
            </span>
          </div>

          <h3 className="font-display mt-3 text-lg font-bold text-[#172a46]">
            {match.origin.name} → {match.destination.name}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#3c5072]">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
              {new Date(match.departure_time).toLocaleString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            <span>
              ·{" "}
              {match.time_diff_min === 0
                ? "Exact time"
                : `${Math.abs(match.time_diff_min)} min ${
                    match.time_diff_min > 0 ? "later" : "earlier"
                  }`}
            </span>
          </div>
        </div>

        <div className="text-right">
          <p className="font-display text-xl font-bold text-[#172a46]">
            PKR {match.price_per_seat.toFixed(0)}
          </p>
          <p className="text-xs font-semibold text-[#5a6a84]">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden="true" />
              {match.available_seats} left
            </span>
          </p>
        </div>
      </div>

      {/* Spatial Metrics Breakdown */}
      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-3 text-xs">
        <div>
          <dt className="font-bold uppercase tracking-wider text-[#5a6a84]">
            Pickup Offset
          </dt>
          <dd className="mt-0.5 font-mono font-bold text-[#172a46]">
            {formatDistance(match.pickup_offset_m)}
          </dd>
        </div>
        <div>
          <dt className="font-bold uppercase tracking-wider text-[#5a6a84]">
            Drop-off Offset
          </dt>
          <dd className="mt-0.5 font-mono font-bold text-[#172a46]">
            {formatDistance(match.dropoff_offset_m)}
          </dd>
        </div>
        <div>
          <dt className="font-bold uppercase tracking-wider text-[#5a6a84]">
            Est. Detour
          </dt>
          <dd className="mt-0.5 font-mono font-bold text-[#172a46]">
            {formatDistance(match.estimated_detour_m)}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#d6e8f5] pt-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#3c5072]">
          <MapPin className="h-3.5 w-3.5 text-[#1d7a46]" aria-hidden="true" />
          <Link
            href={`/users/${match.driver_id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-bold text-[#172a46] hover:underline"
          >
            {match.driver_name}
          </Link>
          {match.driver_rating !== null && (
            <span className="inline-flex items-center gap-0.5 text-[#9a5b06]">
              <Star className="h-3 w-3" aria-hidden="true" />
              {match.driver_rating.toFixed(1)}
            </span>
          )}
        </div>

        <Link
          href={`/rides/${match.ride_id}`}
          onClick={(e) => e.stopPropagation()}
          className="btn-press btn-primary-navy inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#172a46] px-4 text-xs font-semibold text-white"
        >
          <span>View Ride</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
