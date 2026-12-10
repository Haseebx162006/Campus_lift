"use client";

import {
  Ban,
  CarFront,
  Clock,
  Route,
  UserCheck,
  Users,
} from "lucide-react";
import type { AdminStats } from "./types";

interface AdminStatsCardsProps {
  stats: AdminStats | null;
  loading?: boolean;
}

export function AdminStatsCards({ stats, loading = false }: AdminStatsCardsProps) {
  if (loading || !stats) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border-2 border-[#d6e8f5] bg-[#f2f7fc]"
          />
        ))}
      </div>
    );
  }

  const metrics = [
    {
      label: "Total Users",
      value: stats.total_users,
      hint: "Registered campus accounts",
      icon: Users,
      badgeClass: "bg-[#f2f7fc] text-[#172a46] border-[#d6e8f5]",
    },
    {
      label: "Active Users",
      value: stats.active_users,
      hint: "Unblocked & able to ride",
      icon: UserCheck,
      badgeClass: "bg-[#e1f3e8] text-[#1d7a46] border-[#1d7a46]/30",
    },
    {
      label: "Blocked Users",
      value: stats.blocked_users,
      hint: "Suspended from platform",
      icon: Ban,
      badgeClass: "bg-[#fce7e9] text-[#c2343f] border-[#c2343f]/30",
    },
    {
      label: "Approved Drivers",
      value: stats.total_drivers,
      hint: "Verified driver privileges",
      icon: CarFront,
      badgeClass: "bg-[#e5effa] text-[#2563a8] border-[#2563a8]/30",
    },
    {
      label: "Pending Driver Requests",
      value: stats.pending_driver_requests,
      hint: "Awaiting admin review",
      icon: Clock,
      badgeClass: "bg-[#fdf6c3] text-[#172a46] border-[#172a46]/30",
    },
    {
      label: "Total Rides",
      value: stats.total_rides,
      hint: "Published campus trips",
      icon: Route,
      badgeClass: "bg-[#f2f7fc] text-[#3c5072] border-[#b3cbe2]",
    },
  ];

  return (
    <section aria-label="Platform summary metrics">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {metrics.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-2xl border-2 border-[#172a46] bg-white p-4 shadow-[4px_4px_0_#172a46] sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-xs font-bold uppercase tracking-[0.12em] text-[#3c5072]">
                  {item.label}
                </p>
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${item.badgeClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="font-display mt-3 text-3xl font-bold tracking-tight text-[#172a46] tabular-nums">
                {item.value.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-[#5a6a84]">{item.hint}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
