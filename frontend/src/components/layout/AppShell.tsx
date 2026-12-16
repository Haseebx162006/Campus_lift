"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Bell,
  Car,
  Compass,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  PlusCircle,
  Route,
  ShieldCheck,
  TicketCheck,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { useChat } from "@/components/chat/ChatContext";
import { useNotifications } from "@/components/notifications/NotificationContext";
import { CampusLiftMark } from "@/components/landing/CampusLiftMark";
import { isAdminRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/search", label: "Find Ride", icon: Compass },
  { href: "/rides/new", label: "Offer Ride", icon: PlusCircle },
  { href: "/rides/mine", label: "My Rides", icon: Route },
  { href: "/requests", label: "Requests", icon: TicketCheck },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/vehicles", label: "Vehicles", icon: Car },
  { href: "/locations", label: "Locations", icon: MapPin },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const { totalUnread } = useChat();
  const { unreadCount: unreadNotifications } = useNotifications();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isAdmin = isAdminRole(user?.role);
  const navItems = isAdmin
    ? [...NAV_ITEMS, { href: "/admin", label: "Admin", icon: ShieldCheck }]
    : NAV_ITEMS;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-[#172a46] bg-white px-8 py-7 shadow-[4px_4px_0_#172a46]">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d6e8f5] border-t-[#172a46]" />
          <p className="font-display text-sm font-bold text-[#172a46]">
            Loading your CampusLift workspace...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh text-[#172a46]">
      {/* Left notebook crimson margin rule */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-6 hidden w-[1.5px] bg-[#e04f5f]/40 xl:block"
      />

      <header className="sticky top-0 z-40 border-b border-[#d6e8f5] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="btn-press inline-flex items-center gap-2.5 text-[#172a46] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563a8]"
            >
              <CampusLiftMark size={28} />
              <span className="font-display text-lg font-bold tracking-tight">
                CampusLift
              </span>
            </Link>

            <nav aria-label="App Navigation" className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "btn-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
                      active
                        ? "bg-[#f7e64a] text-[#172a46] shadow-[0_1px_0_rgba(23,42,70,0.12)]"
                        : "text-[#3c5072] hover:bg-[#f2f7fc] hover:text-[#172a46]"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.href === "/chat" && totalUnread > 0 && (
                      <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#e04f5f] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {totalUnread}
                      </span>
                    )}
                    {item.href === "/notifications" && unreadNotifications > 0 && (
                      <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#e04f5f] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold sm:inline-flex",
                user.can_drive
                  ? "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]"
                  : isAdmin
                    ? "border-[#172a46] bg-[#f7e64a] text-[#172a46]"
                    : "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]"
              )}
            >
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{user.can_drive ? "Driver Mode" : isAdmin ? "Admin" : "Passenger"}</span>
            </span>

            <Link
              href="/profile"
              className={cn(
                "btn-press hidden items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold md:inline-flex",
                pathname === "/profile"
                  ? "border-[#172a46] bg-[#172a46] text-white"
                  : "border-[#b3cbe2] bg-white text-[#172a46] hover:border-[#172a46]"
              )}
            >
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-[140px] truncate">{user.full_name}</span>
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign out"
              aria-label="Sign out"
              className="btn-press hidden h-9 w-9 items-center justify-center rounded-lg border border-[#b3cbe2] bg-white text-[#3c5072] hover:border-[#c2343f] hover:text-[#c2343f] disabled:opacity-50 md:inline-flex"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#b3cbe2] bg-white text-[#172a46] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#d6e8f5] bg-white px-4 py-4 lg:hidden">
            <nav
              aria-label="Mobile App Navigation"
              className="mx-auto flex max-w-[1360px] flex-col gap-1.5 rounded-2xl border-2 border-[#172a46] bg-white p-3 shadow-[4px_4px_0_#172a46]"
            >
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold",
                      active
                        ? "bg-[#f7e64a] text-[#172a46]"
                        : "text-[#3c5072] hover:bg-[#f2f7fc] hover:text-[#172a46]"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.href === "/chat" && totalUnread > 0 && (
                      <span className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#e04f5f] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                        {totalUnread}
                      </span>
                    )}
                    {item.href === "/notifications" && unreadNotifications > 0 && (
                      <span className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#e04f5f] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="my-1 border-t border-[#d6e8f5]" />

              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold",
                  pathname === "/profile"
                    ? "bg-[#172a46] text-white"
                    : "text-[#172a46] hover:bg-[#f2f7fc]"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <UserCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{user.full_name} (Profile)</span>
                </span>
                <span className="text-xs opacity-80">
                  {user.can_drive ? "Driver" : isAdmin ? "Admin" : "Passenger"}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#c2343f] hover:bg-[#fce7e9]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{signingOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="relative z-10 mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
        {children}
      </main>
    </div>
  );
}
