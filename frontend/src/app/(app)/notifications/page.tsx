"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Ban,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Star,
  TicketCheck,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { useNotifications } from "@/components/notifications/NotificationContext";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type NotificationType,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "unread";

interface TypeMeta {
  label: string;
  badgeClass: string;
  icon: typeof Bell;
}

const TYPE_META: Record<string, TypeMeta> = {
  RequestReceived: {
    label: "Ride Request",
    badgeClass: "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]",
    icon: TicketCheck,
  },
  RequestAccepted: {
    label: "Accepted",
    badgeClass: "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]",
    icon: CheckCircle2,
  },
  RequestRejected: {
    label: "Declined",
    badgeClass: "border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]",
    icon: XCircle,
  },
  RideCancelled: {
    label: "Cancelled",
    badgeClass: "border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]",
    icon: Ban,
  },
  NewMessage: {
    label: "Message",
    badgeClass: "border-[#2563a8]/30 bg-[#e3eff9] text-[#2563a8]",
    icon: MessageSquare,
  },
  ReviewReceived: {
    label: "Review",
    badgeClass: "border-[#172a46]/25 bg-[#f7e64a]/60 text-[#172a46]",
    icon: Star,
  },
};

function getTypeMeta(type: NotificationType): TypeMeta {
  return (
    TYPE_META[type] ?? {
      label: type,
      badgeClass: "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]",
      icon: Bell,
    }
  );
}

function getActionLink(item: NotificationItem): { href: string; label: string } | null {
  if (item.ref_type === "request") {
    return { href: "/requests", label: "Open requests" };
  }
  if (item.ref_type === "ride" && item.ref_id) {
    return { href: `/rides/${item.ref_id}`, label: "View ride" };
  }
  if (item.ref_type === "conversation" && item.ref_id) {
    return { href: `/chat?conversationId=${item.ref_id}`, label: "Open chat" };
  }
  return null;
}

function formatTimestamp(iso: string): string {
  const normalized = iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const { unreadCount, setUnreadCount } = useNotifications();

  const [tab, setTab] = useState<FilterTab>("all");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (filterTab: FilterTab, showSpinner = false) => {
      if (!user) return;
      if (showSpinner) setRefreshing(true);
      setError(null);
      try {
        const res = await listNotifications({
          unreadOnly: filterTab === "unread",
          limit: 50,
          offset: 0,
        });
        setItems(res.items);
        setTotalCount(res.total_count);
        setUnreadCount(res.unread_count);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load notifications.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, setUnreadCount]
  );

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function fetchInitial() {
      try {
        const res = await listNotifications({
          unreadOnly: tab === "unread",
          limit: 50,
          offset: 0,
        });
        if (!active) return;
        setItems(res.items);
        setTotalCount(res.total_count);
        setUnreadCount(res.unread_count);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load notifications.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchInitial();
    return () => {
      active = false;
    };
  }, [user, tab, setUnreadCount]);

  function handleTabChange(nextTab: FilterTab) {
    if (nextTab === tab) return;
    setLoading(true);
    setTab(nextTab);
  }

  if (!user) return null;

  async function handleMarkRead(notificationId: number) {
    setError(null);
    setBusyId(notificationId);
    try {
      const updated = await markNotificationRead(notificationId);
      setItems((prev) => {
        if (tab === "unread") {
          return prev.filter((item) => item.notification_id !== notificationId);
        }
        return prev.map((item) =>
          item.notification_id === notificationId ? updated : item
        );
      });
      if (tab === "unread") {
        setTotalCount((c) => Math.max(0, c - 1));
      }
      setUnreadCount(Math.max(0, unreadCount - 1));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not mark notification as read."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setError(null);
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        tab === "unread"
          ? []
          : prev.map((item) =>
              item.is_read ? item : { ...item, is_read: true, read_at: nowIso }
            )
      );
      if (tab === "unread") {
        setTotalCount(0);
      }
      setUnreadCount(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not mark all notifications as read."
      );
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#b3cbe2] bg-[#f2f7fc] px-3 py-1 text-xs font-bold text-[#3c5072]">
              <Bell className="h-3.5 w-3.5 text-[#172a46]" aria-hidden="true" />
              <span>Activity Feed</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#e04f5f] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#172a46] sm:text-3xl">
              Notifications
            </h1>
            <p className="mt-1 text-sm text-[#5a6a84]">
              Ride requests, booking updates, cancellations, reviews, and offline chat alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadNotifications(tab, true)}
              disabled={refreshing || loading}
              className="btn-press inline-flex items-center gap-2 rounded-xl border border-[#b3cbe2] bg-white px-3.5 py-2 text-sm font-semibold text-[#172a46] hover:border-[#172a46] disabled:opacity-50"
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing && "animate-spin")}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAll}
              className="btn-press inline-flex items-center gap-2 rounded-xl bg-[#172a46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#223c63] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>{markingAll ? "Marking..." : "Mark all read"}</span>
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="mt-5 flex items-center gap-2 border-t border-[#d6e8f5] pt-4">
          <button
            type="button"
            onClick={() => handleTabChange("all")}
            className={cn(
              "btn-press inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors",
              tab === "all"
                ? "bg-[#f7e64a] text-[#172a46] shadow-[0_1px_0_rgba(23,42,70,0.15)]"
                : "border border-[#d6e8f5] bg-[#f2f7fc] text-[#3c5072] hover:text-[#172a46]"
            )}
          >
            <span>All</span>
            {tab === "all" && (
              <span className="rounded-full bg-[#172a46]/10 px-2 py-0.5 text-xs">
                {totalCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("unread")}
            className={cn(
              "btn-press inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors",
              tab === "unread"
                ? "bg-[#f7e64a] text-[#172a46] shadow-[0_1px_0_rgba(23,42,70,0.15)]"
                : "border border-[#d6e8f5] bg-[#f2f7fc] text-[#3c5072] hover:text-[#172a46]"
            )}
          >
            <span>Unread</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-[#e04f5f] px-2 py-0.5 text-xs text-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#c2343f]/40 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]"
        >
          {error}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-2xl border border-[#d6e8f5] bg-white/80"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white/90 px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] text-[#3c5072]">
            <BellOff className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-[#172a46]">
            {tab === "unread" ? "You're all caught up" : "No notifications yet"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-[#5a6a84]">
            {tab === "unread"
              ? "Every notification has been read. Switch to All to review past activity."
              : "When someone requests a ride, accepts a booking, leaves a review, or sends an offline message, it will appear here."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const meta = getTypeMeta(item.type);
            const Icon = meta.icon;
            const action = getActionLink(item);
            const isBusy = busyId === item.notification_id;

            return (
              <li
                key={item.notification_id}
                className={cn(
                  "rounded-2xl border-2 p-4 transition-colors sm:p-5",
                  item.is_read
                    ? "border-[#d6e8f5] bg-white"
                    : "border-[#172a46] bg-[#f2f7fc] shadow-[3px_3px_0_#172a46]"
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={cn(
                        "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                        meta.badgeClass
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.is_read && (
                          <span
                            aria-label="Unread"
                            className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#e04f5f]"
                          />
                        )}
                        <h3 className="font-display text-base font-bold text-[#172a46]">
                          {item.title}
                        </h3>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold",
                            meta.badgeClass
                          )}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <p className="mt-1 text-sm text-[#3c5072]">{item.body}</p>

                      <p className="mt-1.5 text-xs font-medium text-[#5a6a84]">
                        {formatTimestamp(item.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                    {action && (
                      <Link
                        href={action.href}
                        onClick={() => {
                          if (!item.is_read) {
                            void handleMarkRead(item.notification_id);
                          }
                        }}
                        className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[#172a46] bg-[#f7e64a] px-3 py-1.5 text-xs font-bold text-[#172a46] hover:bg-[#f2df33]"
                      >
                        <span>{action.label}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}

                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item.notification_id)}
                        disabled={isBusy}
                        className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[#b3cbe2] bg-white px-3 py-1.5 text-xs font-semibold text-[#172a46] hover:border-[#172a46] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isBusy ? "Saving..." : "Mark read"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
