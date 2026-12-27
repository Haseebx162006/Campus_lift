"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { getMe, logoutAllSessions, signOutCurrent } from "@/lib/api";
import {
  cacheUserProfile,
  consumeCachedUserProfile,
  storeAccessToken,
  type UserProfile,
} from "@/lib/auth";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  refreshUser: () => Promise<UserProfile | null>;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const FOCUS_REFRESH_COOLDOWN_MS = 60_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const lastFetchedAtRef = useRef(0);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const profile = await getMe();
      lastFetchedAtRef.current = Date.now();
      setUser(profile);
      return profile;
    } catch {
      cacheUserProfile(null);
      storeAccessToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const handoff = consumeCachedUserProfile();
      if (handoff) {
        if (active) {
          lastFetchedAtRef.current = Date.now();
          setUser(handoff);
          setLoading(false);
        }
        return;
      }

      try {
        const profile = await getMe();
        if (active) {
          lastFetchedAtRef.current = Date.now();
          setUser(profile);
        }
      } catch {
        cacheUserProfile(null);
        storeAccessToken(null);
        if (active) {
          setUser(null);
          const currentPath = pathnameRef.current;
          const nextParam = currentPath ? `?next=${encodeURIComponent(currentPath)}` : "";
          router.replace(`/login${nextParam}`);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();

    function handleFocus() {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchedAtRef.current > FOCUS_REFRESH_COOLDOWN_MS
      ) {
        void refreshUser();
      }
    }
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
    };
  }, [router, refreshUser]);

  const logout = useCallback(async () => {
    cacheUserProfile(null);
    await signOutCurrent();
    setUser(null);
    router.replace("/login");
  }, [router]);

  const logoutAll = useCallback(async () => {
    cacheUserProfile(null);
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
