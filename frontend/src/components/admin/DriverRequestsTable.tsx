"use client";

import { Check, Clock, Inbox, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DriverRequestItem } from "./types";

export type DriverRequestFilter = "Pending" | "All";

interface DriverRequestsTableProps {
  requests: DriverRequestItem[];
  filter: DriverRequestFilter;
  onFilterChange: (filter: DriverRequestFilter) => void;
  busyRequestId: number | null;
  onApprove: (requestId: number) => void | Promise<void>;
  onReject: (requestId: number) => void | Promise<void>;
}

const STATUS_BADGES: Record<string, string> = {
  Pending: "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]",
  Approved: "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]",
  Rejected: "border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-PK", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function DriverRequestsTable({
  requests,
  filter,
  onFilterChange,
  busyRequestId,
  onApprove,
  onReject,
}: DriverRequestsTableProps) {
  const visibleRequests =
    filter === "Pending"
      ? requests.filter((r) => r.status === "Pending")
      : requests;

  const pendingCount = requests.filter((r) => r.status === "Pending").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border-2 border-[#172a46] bg-white p-1">
          {(["Pending", "All"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onFilterChange(option)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors sm:text-sm",
                filter === option
                  ? "bg-[#f7e64a] text-[#172a46]"
                  : "text-[#3c5072] hover:text-[#172a46]"
              )}
            >
              {option === "Pending"
                ? `Pending (${pendingCount})`
                : `All (${requests.length})`}
            </button>
          ))}
        </div>

        <p className="text-xs font-medium text-[#5a6a84]">
          Showing {visibleRequests.length} of {requests.length} requests
        </p>
      </div>

      {visibleRequests.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
          <Inbox className="mx-auto h-10 w-10 text-[#5a6a84]" aria-hidden="true" />
          <h3 className="font-display mt-3 text-lg font-bold text-[#172a46]">
            {filter === "Pending"
              ? "No pending driver requests"
              : "No driver requests found"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
            {filter === "Pending"
              ? "All driver applications have been reviewed."
              : "Driver approval requests submitted by students will appear here."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border-2 border-[#172a46] bg-white shadow-[4px_4px_0_#172a46]">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-[#172a46] bg-[#f2f7fc]">
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Applicant
                  </th>
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Department
                  </th>
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Note
                  </th>
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Status
                  </th>
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Submitted
                  </th>
                  <th className="font-display px-4 py-3 text-right text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d6e8f5]">
                {visibleRequests.map((req) => {
                  const isBusy = busyRequestId === req.request_id;
                  const isPending = req.status === "Pending";
                  const badgeClass =
                    STATUS_BADGES[req.status] ??
                    "border-[#b3cbe2] bg-[#f2f7fc] text-[#5a6a84]";

                  return (
                    <tr
                      key={req.request_id}
                      className="transition-colors hover:bg-[#f2f7fc]/60"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-display font-bold text-[#172a46]">
                          {req.full_name}
                        </p>
                        <p className="text-xs text-[#5a6a84]">{req.email}</p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-[#3c5072]">
                        {req.department || "—"}
                      </td>
                      <td className="max-w-xs px-4 py-3.5 align-top text-[#3c5072]">
                        {req.note ? (
                          <span className="line-clamp-2">{req.note}</span>
                        ) : (
                          <span className="text-[#5a6a84]">No note provided</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                            badgeClass
                          )}
                        >
                          {req.status === "Pending" && (
                            <Clock className="h-3 w-3" aria-hidden="true" />
                          )}
                          {req.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-[#5a6a84]">
                        {formatDate(req.created_at)}
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        {isPending ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onApprove(req.request_id)}
                              className="btn-press inline-flex h-8 items-center gap-1 rounded-lg border border-[#1d7a46]/40 bg-[#e1f3e8] px-3 text-xs font-bold text-[#1d7a46] hover:bg-[#d2ecdc] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onReject(req.request_id)}
                              className="btn-press inline-flex h-8 items-center gap-1 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9] px-3 text-xs font-bold text-[#c2343f] hover:bg-[#f9d7da] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#5a6a84]">
                            Reviewed {formatDate(req.reviewed_at)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="divide-y divide-[#d6e8f5] md:hidden">
            {visibleRequests.map((req) => {
              const isBusy = busyRequestId === req.request_id;
              const isPending = req.status === "Pending";
              const badgeClass =
                STATUS_BADGES[req.status] ??
                "border-[#b3cbe2] bg-[#f2f7fc] text-[#5a6a84]";

              return (
                <div key={req.request_id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display truncate font-bold text-[#172a46]">
                        {req.full_name}
                      </p>
                      <p className="truncate text-xs text-[#5a6a84]">{req.email}</p>
                    </div>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                        badgeClass
                      )}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3c5072]">
                    <span>Dept: {req.department || "—"}</span>
                    <span>Submitted: {formatDate(req.created_at)}</span>
                  </div>

                  {req.note && (
                    <p className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] px-3 py-2 text-xs text-[#3c5072]">
                      {req.note}
                    </p>
                  )}

                  {isPending ? (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onApprove(req.request_id)}
                        className="btn-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1d7a46]/40 bg-[#e1f3e8] px-3 text-xs font-bold text-[#1d7a46] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onReject(req.request_id)}
                        className="btn-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9] px-3 text-xs font-bold text-[#c2343f] disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#5a6a84]">
                      Reviewed {formatDate(req.reviewed_at)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
