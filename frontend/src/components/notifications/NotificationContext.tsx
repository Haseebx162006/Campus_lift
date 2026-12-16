"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { getNotificationUnreadCount } from "@/lib/api";

interface NotificationContextValue {
  unreadCount: number;
  setUnreadCount: (count: number) => void;
  refreshUnreadCount: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const POLL_INTERVAL_MS = 30_000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await getNotificationUnreadCount();
      setUnreadCount(res.unread_count);
    } catch {
      // Keep previous count if background poll fails transiently
    }
  }, [user]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;

    async function fetchCount() {
      try {
        const res = await getNotificationUnreadCount();
        if (active) {
          setUnreadCount(res.unread_count);
        }
      } catch {
        // Keep previous count if background poll fails transiently
      }
    }

    void fetchCount();

    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void fetchCount();
      }
    }, POLL_INTERVAL_MS);

    function handleFocus() {
      void fetchCount();
    }

    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [authLoading, user]);

  const effectiveUnreadCount = user ? unreadCount : 0;

  const value = useMemo<NotificationContextValue>(
    () => ({
      unreadCount: effectiveUnreadCount,
      setUnreadCount,
      refreshUnreadCount,
    }),
    [effectiveUnreadCount, refreshUnreadCount]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within NotificationProvider");
  }
  return ctx;
}
