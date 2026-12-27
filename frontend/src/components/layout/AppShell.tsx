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

const PRIMARY_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/search", label: "Find Ride", icon: Compass },
  { href: "/rides/new", label: "Offer Ride", icon: PlusCircle },
  { href: "/rides/mine", label: "My Rides", icon: Route },
  { href: "/requests", label: "Requests", icon: TicketCheck },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/vehicles", label: "Vehicles", icon: Car },
  { href: "/locations", label: "Locations", icon: MapPin },
];

const MOBILE_EXTRA_ITEMS = [
  { href: "/notifications", label: "Notifications", icon: Bell },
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
    ? [...PRIMARY_NAV_ITEMS, { href: "/admin", label: "Admin", icon: ShieldCheck }]
    : PRIMARY_NAV_ITEMS;
  const mobileNavItems = isAdmin
    ? [
        ...PRIMARY_NAV_ITEMS.slice(0, 6),
        ...MOBILE_EXTRA_ITEMS,
        ...PRIMARY_NAV_ITEMS.slice(6),
        { href: "/admin", label: "Admin", icon: ShieldCheck },
      ]
    : [
        ...PRIMARY_NAV_ITEMS.slice(0, 6),
        ...MOBILE_EXTRA_ITEMS,
        ...PRIMARY_NAV_ITEMS.slice(6),
      ];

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
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-4 2xl:gap-6">
            <Link
              href="/dashboard"
              className="btn-press inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[#172a46] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563a8]"
            >
              <CampusLiftMark size={26} />
              <span className="font-display text-base font-bold tracking-tight sm:text-lg">
                CampusLift
              </span>
            </Link>

            <nav aria-label="App Navigation" className="hidden min-w-0 items-center gap-0.5 lg:flex 2xl:gap-1">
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
                      "btn-press inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-semibold transition-colors 2xl:px-2.5 2xl:text-sm",
                      active
                        ? "bg-[#f7e64a] text-[#172a46] shadow-[0_1px_0_rgba(23,42,70,0.12)]"
                        : "text-[#3c5072] hover:bg-[#f2f7fc] hover:text-[#172a46]"
                    )}
                  >
                    <Icon className="hidden h-4 w-4 shrink-0 2xl:block" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.href === "/chat" && totalUnread > 0 && (
                      <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#e04f5f] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {totalUnread}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                "hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold xl:inline-flex",
                user.can_drive
                  ? "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]"
                  : isAdmin
                    ? "border-[#172a46] bg-[#f7e64a] text-[#172a46]"
                    : "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]"
              )}
            >
              <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{user.can_drive ? "Driver Mode" : isAdmin ? "Admin" : "Passenger"}</span>
            </span>

            <Link
              href="/notifications"
              title="Notifications"
              aria-label={
                unreadNotifications > 0
                  ? `Notifications (${unreadNotifications} unread)`
                  : "Notifications"
              }
              className={cn(
                "btn-press relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors",
                pathname === "/notifications"
                  ? "border-[#172a46] bg-[#f7e64a] text-[#172a46]"
                  : "border-[#b3cbe2] bg-white text-[#3c5072] hover:border-[#172a46] hover:text-[#172a46]"
              )}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#e04f5f] px-1 py-0.5 text-[10px] font-bold leading-none text-white">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </Link>

            <Link
              href="/profile"
              className={cn(
                "btn-press hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold md:inline-flex",
                pathname === "/profile"
                  ? "border-[#172a46] bg-[#172a46] text-white"
                  : "border-[#b3cbe2] bg-white text-[#172a46] hover:border-[#172a46]"
              )}
            >
              <UserCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="max-w-[116px] truncate">{user.full_name}</span>
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign out"
              aria-label="Sign out"
              className="btn-press hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#b3cbe2] bg-white text-[#3c5072] hover:border-[#c2343f] hover:text-[#c2343f] disabled:opacity-50 md:inline-flex"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#b3cbe2] bg-white text-[#172a46] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#d6e8f5] bg-white px-4 py-4 lg:hidden">
            <nav
              aria-label="Mobile App Navigation"
              className="mx-auto flex max-w-[1440px] flex-col gap-1.5 rounded-2xl border-2 border-[#172a46] bg-white p-3 shadow-[4px_4px_0_#172a46]"
            >
              {mobileNavItems.map((item) => {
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
