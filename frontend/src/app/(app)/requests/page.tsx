"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Inbox,
  MessageSquare,
  Star,
  TicketCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import {
  acceptRideRequest,
  cancelRideRequest,
  listIncomingRequests,
  listMyRequests,
  rejectRideRequest,
  type IncomingRequestItem,
  type MyRequestItem,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type RequestsTab = "mine" | "incoming";

const REQ_STATUS_STYLES: Record<string, string> = {
  Pending: "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]",
  Accepted: "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]",
  Rejected: "border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]",
  Cancelled: "border-[#b3cbe2] bg-[#f2f7fc] text-[#5a6a84]",
};

function formatScore(score: number | null): string | null {
  if (score === null) return null;
  const pct = score <= 1 ? Math.round(score * 100) : Math.round(score);
  return `${pct}% match`;
}

export default function RequestsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<RequestsTab>("mine");
  const [myRequests, setMyRequests] = useState<MyRequestItem[]>([]);
  const [incoming, setIncoming] = useState<IncomingRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      try {
        const [mineList, incomingList] = await Promise.all([
          listMyRequests(),
          user.can_drive ? listIncomingRequests() : Promise.resolve([]),
        ]);
        if (!active) return;
        setMyRequests(mineList);
        setIncoming(incomingList);
        if (user.can_drive && incomingList.length > 0 && mineList.length === 0) {
          setTab("incoming");
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load requests.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  async function handleCancel(requestId: number) {
    setError(null);
    setFeedback(null);
    setBusyId(requestId);
    try {
      const updated = await cancelRideRequest(requestId);
      setMyRequests((prev) =>
        prev.map((r) =>
          r.request_id === requestId ? { ...r, status: updated.status } : r
        )
      );
      setFeedback("Booking request cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel request.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRespond(requestId: number, action: "accept" | "reject") {
    setError(null);
    setFeedback(null);
    setBusyId(requestId);
    try {
      if (action === "accept") {
        await acceptRideRequest(requestId);
        setFeedback("Request accepted and seats reserved atomically.");
      } else {
        await rejectRideRequest(requestId);
        setFeedback("Request rejected.");
      }
      setIncoming((prev) => prev.filter((item) => item.request_id !== requestId));
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} request.`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Race-Safe Seat Reservations
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            Bookings &amp; <span className="hl-mark">seat requests</span>
          </h1>
          <p className="mt-2 text-base text-[#3c5072]">
            Track your outgoing seat bookings or review incoming passenger requests for your rides.
          </p>
        </div>

        <Link
          href="/search"
          className="btn-press btn-hl-yellow inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
        >
          <span>Find a Ride</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="inline-flex rounded-xl border-2 border-[#172a46] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab("mine")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
            tab === "mine"
              ? "bg-[#f7e64a] text-[#172a46]"
              : "text-[#3c5072] hover:text-[#172a46]"
          )}
        >
          <TicketCheck className="h-4 w-4" aria-hidden="true" />
          <span>My Requests ({myRequests.length})</span>
        </button>

        {user.can_drive && (
          <button
            type="button"
            onClick={() => setTab("incoming")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
              tab === "incoming"
                ? "bg-[#f7e64a] text-[#172a46]"
                : "text-[#3c5072] hover:text-[#172a46]"
            )}
          >
            <Inbox className="h-4 w-4" aria-hidden="true" />
            <span>Incoming Driver Inbox ({incoming.length})</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-[#1d7a46]/30 bg-[#e1f3e8] px-4 py-3 text-sm font-semibold text-[#1d7a46]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc]"
            />
          ))}
        </div>
      ) : tab === "mine" ? (
        myRequests.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
            <TicketCheck className="mx-auto h-10 w-10 text-[#5a6a84]" aria-hidden="true" />
            <h2 className="font-display mt-3 text-xl font-bold text-[#172a46]">
              No seat requests yet
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
              Search for a corridor-matched ride and request a seat to see your bookings here.
            </p>
            <Link
              href="/search"
              className="btn-press btn-hl-yellow mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
            >
              <span>Search Rides</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {myRequests.map((req) => {
              const statusClass =
                REQ_STATUS_STYLES[req.status] ||
                "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]";
              const canCancel =
                req.status === "Pending" || req.status === "Accepted";
              const scoreLabel = formatScore(req.match_score);

              return (
                <article
                  key={req.request_id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#172a46] bg-white p-5 shadow-[4px_4px_0_#172a46] md:flex-row md:items-center"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                          statusClass
                        )}
                      >
                        {req.status}
                      </span>
                      <span className="rounded-full border border-[#d6e8f5] bg-[#f2f7fc] px-2.5 py-0.5 text-xs font-semibold text-[#3c5072]">
                        Ride: {req.ride_status}
                      </span>
                      {scoreLabel && (
                        <span className="rounded-full bg-[#fdf6c3] px-2.5 py-0.5 text-xs font-bold text-[#172a46]">
                          {scoreLabel}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-lg font-bold text-[#172a46]">
                      {req.pickup.name} → {req.dropoff.name}
                    </h2>

                    <p className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#3c5072]">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5 text-[#2563a8]" aria-hidden="true" />
                        {new Date(req.departure_time).toLocaleString()}
                      </span>
                      <span>
                        · Driver:{" "}
                        <Link
                          href={`/users/${req.driver_id}`}
                          className="text-[#172a46] underline"
                        >
                          {req.driver_name}
                        </Link>
                      </span>
                      <span>
                        · {req.seats_requested}{" "}
                        {req.seats_requested === 1 ? "seat" : "seats"} (PKR{" "}
                        {(req.seats_requested * req.price_per_seat).toFixed(0)})
                      </span>
                    </p>

                    {req.message && (
                      <p className="text-xs italic text-[#5a6a84]">
                        &ldquo;{req.message}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap shrink-0 items-center gap-2.5">
                    <Link
                      href={`/chat?recipientId=${req.driver_id}&rideId=${req.ride_id}&name=${encodeURIComponent(req.driver_name)}`}
                      className="btn-press btn-outline-paper inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-xs font-semibold text-[#172a46]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Message</span>
                    </Link>
                    <Link
                      href={`/rides/${req.ride_id}`}
                      className="btn-press btn-outline-paper inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#b3cbe2] bg-white px-4 text-xs font-semibold text-[#172a46]"
                    >
                      <span>View Ride</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyId === req.request_id}
                        onClick={() => handleCancel(req.request_id)}
                        className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#c2343f]/40 bg-[#fce7e9]/60 px-3.5 text-xs font-semibold text-[#c2343f] hover:bg-[#fce7e9] disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {busyId === req.request_id ? "Cancelling..." : "Cancel"}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : incoming.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
          <Inbox className="mx-auto h-10 w-10 text-[#5a6a84]" aria-hidden="true" />
          <h2 className="font-display mt-3 text-xl font-bold text-[#172a46]">
            No pending incoming requests
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
            When students request a seat on your scheduled rides, they will appear here for approval.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {incoming.map((item) => {
            const scoreLabel = formatScore(item.match_score);
            const busy = busyId === item.request_id;

            return (
              <article
                key={item.request_id}
                className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#172a46] bg-white p-5 shadow-[4px_4px_0_#172a46] md:flex-row md:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/users/${item.passenger_id}`}
                      className="font-display text-lg font-bold text-[#172a46] hover:underline"
                    >
                      {item.passenger_name}
                    </Link>
                    {item.passenger_rating !== null && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#9a5b06]">
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.passenger_rating.toFixed(1)}
                      </span>
                    )}
                    {scoreLabel && (
                      <span className="rounded-full bg-[#f7e64a] px-2.5 py-0.5 text-xs font-bold text-[#172a46]">
                        {scoreLabel}
                      </span>
                    )}
                    {item.detour_m !== null && (
                      <span className="rounded-full border border-[#d6e8f5] bg-[#f2f7fc] px-2.5 py-0.5 text-xs font-semibold text-[#3c5072]">
                        +{item.detour_m} m detour
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-[#172a46]">
                    {item.pickup.name} → {item.dropoff.name} ·{" "}
                    <span className="text-[#2563a8]">
                      {item.seats_requested}{" "}
                      {item.seats_requested === 1 ? "seat" : "seats"}
                    </span>
                  </p>

                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#5a6a84]">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Ride #{item.ride_id} ·{" "}
                      {new Date(item.departure_time).toLocaleString()}
                    </span>
                  </p>

                  {item.message && (
                    <p className="text-xs italic text-[#3c5072]">
                      &ldquo;{item.message}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap shrink-0 items-center gap-2.5">
                  <Link
                    href={`/chat?recipientId=${item.passenger_id}&rideId=${item.ride_id}&name=${encodeURIComponent(item.passenger_name)}`}
                    className="btn-press btn-outline-paper inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-xs font-semibold text-[#172a46]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Message</span>
                  </Link>
                  <Link
                    href={`/rides/${item.ride_id}`}
                    className="btn-press btn-outline-paper inline-flex h-10 items-center rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-xs font-semibold text-[#172a46]"
                  >
                    Ride
                  </Link>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespond(item.request_id, "reject")}
                    className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#c2343f]/40 bg-[#fce7e9]/60 px-4 text-xs font-bold text-[#c2343f] hover:bg-[#fce7e9] disabled:opacity-50"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespond(item.request_id, "accept")}
                    className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1d7a46] px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{busy ? "..." : "Accept"}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
