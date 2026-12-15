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
import { usePathname, useRouter } from "next/navigation";
import { getMe, logoutAllSessions, signOutCurrent } from "@/lib/api";
import { storeAccessToken, type UserProfile } from "@/lib/auth";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  refreshUser: () => Promise<UserProfile | null>;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const profile = await getMe();
      setUser(profile);
      return profile;
    } catch {
      storeAccessToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const profile = await getMe();
        if (active) {
          setUser(profile);
        }
      } catch {
        storeAccessToken(null);
        if (active) {
          setUser(null);
          const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
          router.replace(`/login${nextParam}`);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();

    function handleFocus() {
      if (document.visibilityState === "visible") {
        void refreshUser();
      }
    }
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
    };
  }, [pathname, router, refreshUser]);

  const logout = useCallback(async () => {
    await signOutCurrent();
    setUser(null);
    router.replace("/login");
  }, [router]);

  const logoutAll = useCallback(async () => {
    await logoutAllSessions();
    setUser(null);
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refreshUser,
      setUser,
      logout,
      logoutAll,
    }),
    [user, loading, refreshUser, logout, logoutAll]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
