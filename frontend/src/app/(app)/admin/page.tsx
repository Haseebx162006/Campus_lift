"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { AdminStatsCards } from "@/components/admin/AdminStatsCards";
import {
  DriverRequestsTable,
  type DriverRequestFilter,
} from "@/components/admin/DriverRequestsTable";
import { UsersManagementTable } from "@/components/admin/UsersManagementTable";
import type {
  AdminStats,
  AdminUserItem,
  DriverRequestItem,
} from "@/components/admin/types";
import { cn } from "@/lib/utils";

type AdminTab = "requests" | "users";

const INITIAL_STATS_STUB: AdminStats = {
  total_users: 0,
  active_users: 0,
  blocked_users: 0,
  total_drivers: 0,
  pending_driver_requests: 0,
  total_rides: 0,
};

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<AdminTab>("requests");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [driverRequests, setDriverRequests] = useState<DriverRequestItem[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [requestFilter, setRequestFilter] =
    useState<DriverRequestFilter>("Pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState<number | null>(null);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchAdminData = useCallback(async () => {
    // TODO: wire in api.ts (fetchAdminStats, listDriverRequests, listAdminUsers)
    return {
      stats: INITIAL_STATS_STUB,
      requests: [] as DriverRequestItem[],
      users: [] as AdminUserItem[],
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    if (!user || user.role !== "Admin") return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminData();
      setStats(data.stats);
      setDriverRequests(data.requests);
      setUsers(data.users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load admin console data."
      );
    } finally {
      setLoading(false);
    }
  }, [user, fetchAdminData]);

  useEffect(() => {
    if (authLoading || user?.role !== "Admin") return;
    let active = true;
    async function load() {
      try {
        const data = await fetchAdminData();
        if (!active) return;
        setStats(data.stats);
        setDriverRequests(data.requests);
        setUsers(data.users);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load admin console data."
          );
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [authLoading, user, fetchAdminData]);

  async function handleApproveDriver(requestId: number) {
    setError(null);
    setFeedback(null);
    setBusyRequestId(requestId);
    try {
      // TODO: wire in api.ts (approveDriverRequest(requestId))
      setDriverRequests((prev) =>
        prev.map((req) =>
          req.request_id === requestId
            ? {
                ...req,
                status: "Approved",
                reviewed_at: new Date().toISOString(),
              }
            : req
        )
      );
      setStats((prev) =>
        prev
          ? {
              ...prev,
              total_drivers: prev.total_drivers + 1,
              pending_driver_requests: Math.max(
                0,
                prev.pending_driver_requests - 1
              ),
            }
          : prev
      );
      setFeedback("Driver request approved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not approve driver request."
      );
    } finally {
      setBusyRequestId(null);
    }
  }

  async function handleRejectDriver(requestId: number) {
    setError(null);
    setFeedback(null);
    setBusyRequestId(requestId);
    try {
      // TODO: wire in api.ts (rejectDriverRequest(requestId))
      setDriverRequests((prev) =>
        prev.map((req) =>
          req.request_id === requestId
            ? {
                ...req,
                status: "Rejected",
                reviewed_at: new Date().toISOString(),
              }
            : req
        )
      );
      setStats((prev) =>
        prev
          ? {
              ...prev,
              pending_driver_requests: Math.max(
                0,
                prev.pending_driver_requests - 1
              ),
            }
          : prev
      );
      setFeedback("Driver request rejected.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reject driver request."
      );
    } finally {
      setBusyRequestId(null);
    }
  }

  async function handleToggleBlock(targetUser: AdminUserItem) {
    setError(null);
    setFeedback(null);
    setBusyUserId(targetUser.user_id);
    const nextActive = !targetUser.is_active;
    try {
      // TODO: wire in api.ts (blockAdminUser / unblockAdminUser)
      setUsers((prev) =>
        prev.map((u) =>
          u.user_id === targetUser.user_id ? { ...u, is_active: nextActive } : u
        )
      );
      setStats((prev) =>
        prev
          ? {
              ...prev,
              active_users: prev.active_users + (nextActive ? 1 : -1),
              blocked_users: prev.blocked_users + (nextActive ? -1 : 1),
            }
          : prev
      );
      setFeedback(
        nextActive
          ? `${targetUser.full_name} has been unblocked.`
          : `${targetUser.full_name} has been blocked.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update user status."
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleDeleteUser(userId: number) {
    setError(null);
    setFeedback(null);
    setBusyUserId(userId);
    const removed = users.find((u) => u.user_id === userId);
    try {
      // TODO: wire in api.ts (deleteAdminUser(userId))
      setUsers((prev) => prev.filter((u) => u.user_id !== userId));
      setStats((prev) =>
        prev
          ? {
              ...prev,
              total_users: Math.max(0, prev.total_users - 1),
              active_users: removed?.is_active
                ? Math.max(0, prev.active_users - 1)
                : prev.active_users,
              blocked_users:
                removed && !removed.is_active
                  ? Math.max(0, prev.blocked_users - 1)
                  : prev.blocked_users,
              total_drivers: removed?.can_drive
                ? Math.max(0, prev.total_drivers - 1)
                : prev.total_drivers,
            }
          : prev
      );
      setFeedback("User account deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete user.");
    } finally {
      setBusyUserId(null);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d6e8f5] border-t-[#172a46]" />
      </div>
    );
  }

  if (!user || user.role !== "Admin") {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="rounded-2xl border-2 border-[#172a46] bg-white p-8 text-center shadow-[4px_4px_0_#172a46]">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] text-[#c2343f]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display mt-4 text-2xl font-bold text-[#172a46]">
            Admin access required
          </h1>
          <p className="mt-2 text-sm text-[#3c5072]">
            This console is restricted to CampusLift administrators. Sign in with an
            Admin account to manage driver approvals and campus users.
          </p>
          <Link
            href="/dashboard"
            className="btn-press btn-hl-yellow mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#f7e64a] px-5 text-sm font-bold text-[#172a46]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const pendingCount = driverRequests.filter((r) => r.status === "Pending").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Campus Governance &amp; Moderation
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            Admin <span className="hl-mark">console</span>
          </h1>
          <p className="mt-2 text-base text-[#3c5072]">
            Review driver verification requests and manage CampusLift member accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="btn-press btn-outline-paper inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border-2 border-[#172a46] bg-white px-4 text-sm font-bold text-[#172a46] disabled:opacity-50"
        >
          <RefreshCw
            className={cn("h-4 w-4", loading && "animate-spin")}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      <AdminStatsCards stats={stats} loading={loading} />

      <div className="inline-flex rounded-xl border-2 border-[#172a46] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab("requests")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
            tab === "requests"
              ? "bg-[#f7e64a] text-[#172a46]"
              : "text-[#3c5072] hover:text-[#172a46]"
          )}
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>Driver Requests ({pendingCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("users")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors",
            tab === "users"
              ? "bg-[#f7e64a] text-[#172a46]"
              : "text-[#3c5072] hover:text-[#172a46]"
          )}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Users ({users.length})</span>
        </button>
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
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border-2 border-[#d6e8f5] bg-[#f2f7fc]"
            />
          ))}
        </div>
      ) : tab === "requests" ? (
        <DriverRequestsTable
          requests={driverRequests}
          filter={requestFilter}
          onFilterChange={setRequestFilter}
          busyRequestId={busyRequestId}
          onApprove={handleApproveDriver}
          onReject={handleRejectDriver}
        />
      ) : (
        <UsersManagementTable
          users={users}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          busyUserId={busyUserId}
          currentUserId={user.user_id}
          onToggleBlock={handleToggleBlock}
          onDelete={handleDeleteUser}
        />
      )}
    </div>
  );
}
