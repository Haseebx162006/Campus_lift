"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CircleCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import RotatingText from "@/components/RotatingText";
import { CampusLiftMark } from "@/components/landing/CampusLiftMark";
import {
  cacheUserProfile,
  fetchCurrentUser,
  getStoredAccessToken,
  isCuiLahoreEmail,
  loginWithPassword,
  logoutSession,
  refreshAccessToken,
  registerUser,
  requestPasswordReset,
  resendVerificationEmail,
  resetPasswordWithToken,
  storeAccessToken,
  verifyEmailCode,
  type UserProfile,
} from "@/lib/auth";

type AuthMode = "login" | "register" | "forgot" | "reset" | "verify";

const ROTATING_ADJECTIVES = ["verified.", "corridor-matched.", "private.", "campus-only."];

export function AuthPageClient({ defaultMode }: { defaultMode?: AuthMode } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode");
  const initialToken = searchParams.get("token") ?? "";
  const initialEmail = searchParams.get("email") ?? "";
  const rawNext = searchParams.get("next");
  const safeNext =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : null;

  const resolvedInitialMode: AuthMode =
    defaultMode ??
    (initialMode === "register"
      ? "register"
      : initialMode === "forgot"
        ? "forgot"
        : initialMode === "verify"
          ? "verify"
          : initialMode === "reset" || initialToken
            ? "reset"
            : "login");

  const [mode, setMode] = useState<AuthMode>(resolvedInitialMode);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);

  const [forgotEmail, setForgotEmail] = useState("");
  const [resetToken, setResetToken] = useState(
    resolvedInitialMode === "reset" ? initialToken : ""
  );
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);

  const [verifyEmail, setVerifyEmail] = useState(
    resolvedInitialMode === "verify" ? initialEmail : ""
  );
  const [verifyCode, setVerifyCode] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPw, setShowRegPw] = useState(false);
  const [regPhone, setRegPhone] = useState("");
  const [regDepartment, setRegDepartment] = useState("");
  const [regUniversityId, setRegUniversityId] = useState("");

  const [checkingSession, setCheckingSession] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const stored = getStoredAccessToken();
        if (stored) {
          const profile = await fetchCurrentUser(stored);
          if (active) {
            cacheUserProfile(profile);
            setUser(profile);
          }
          return;
        }
        const refreshed = await refreshAccessToken();
        const profile = await fetchCurrentUser(refreshed.access_token);
        if (active) {
          cacheUserProfile(profile);
          setUser(profile);
        }
      } catch {
        cacheUserProfile(null);
        storeAccessToken(null);
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isCuiLahoreEmail(loginEmail)) {
      setErrorMsg("Only @cuilahore.edu.pk email addresses are allowed.");
      return;
    }
    if (!loginPassword) {
      setErrorMsg("Enter your account password.");
      return;
    }

    setSubmitting(true);
    try {
      const tokens = await loginWithPassword(loginEmail, loginPassword);
      const profile = await fetchCurrentUser(tokens.access_token);
      cacheUserProfile(profile);
      setUser(profile);
      if (safeNext) {
        router.replace(safeNext);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to sign in.";
      setErrorMsg(msg);
      if (msg.toLowerCase().includes("not verified")) {
        setVerifyEmail(loginEmail.trim().toLowerCase());
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (regName.trim().length < 2) {
      setErrorMsg("Enter your full name (at least 2 characters).");
      return;
    }
    if (!isCuiLahoreEmail(regEmail)) {
      setErrorMsg("Only @cuilahore.edu.pk email addresses are allowed.");
      return;
    }
    if (regPassword.length < 10) {
      setErrorMsg("Password must be at least 10 characters long.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerUser({
        full_name: regName,
        email: regEmail,
        password: regPassword,
        phone: regPhone || undefined,
        department: regDepartment || undefined,
        university_id_number: regUniversityId || undefined,
      });
      const normalizedEmail = regEmail.trim().toLowerCase();
      setLoginEmail(normalizedEmail);
      setVerifyEmail(normalizedEmail);
      setVerifyCode("");
      setLoginPassword("");
      setSuccessMsg(res.message);
      setMode("verify");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    cacheUserProfile(null);
    await logoutSession();
    setUser(null);
    setSuccessMsg("Logged out cleanly.");
    setSubmitting(false);
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isCuiLahoreEmail(forgotEmail)) {
      setErrorMsg("Only @cuilahore.edu.pk email addresses are allowed.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPasswordReset(forgotEmail);
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not request password reset.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (resetToken.trim().length < 10) {
      setErrorMsg("Enter the reset token from your password reset link.");
      return;
    }
    if (resetPassword.length < 10) {
      setErrorMsg("New password must be at least 10 characters long.");
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPasswordWithToken(resetToken, resetPassword);
      setResetToken("");
      setResetPassword("");
      setResetConfirmPassword("");
      setLoginPassword("");
      setSuccessMsg(res.message);
      setMode("login");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const normalizedEmail = verifyEmail.trim().toLowerCase();
    const cleanedCode = verifyCode.trim();
    if (!isCuiLahoreEmail(normalizedEmail)) {
      setErrorMsg("Only @cuilahore.edu.pk email addresses are allowed.");
      return;
    }
    if (!/^\d{6}$/.test(cleanedCode)) {
      setErrorMsg("Enter the 6-digit verification code sent to your email.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyEmailCode(normalizedEmail, cleanedCode);
      setVerifyCode("");
      setLoginEmail(normalizedEmail);

      if (regPassword && regEmail.trim().toLowerCase() === normalizedEmail) {
        const pendingPassword = regPassword;
        setRegPassword("");
        try {
          const tokens = await loginWithPassword(normalizedEmail, pendingPassword);
          const profile = await fetchCurrentUser(tokens.access_token);
          cacheUserProfile(profile);
          setUser(profile);
          if (safeNext) {
            router.replace(safeNext);
          }
          return;
        } catch {
          // Account is verified; fall back to sign-in screen if auto-login did not complete.
        }
      }

      setSuccessMsg(res.message);
      setMode("login");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid or expired verification code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerificationCode() {
    setErrorMsg(null);
    setSuccessMsg(null);

    const normalizedEmail = verifyEmail.trim().toLowerCase();
    if (!isCuiLahoreEmail(normalizedEmail)) {
      setErrorMsg("Enter your @cuilahore.edu.pk email address first.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await resendVerificationEmail(normalizedEmail);
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not resend verification code.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-3 hidden w-[1.5px] bg-[#e04f5f]/45 sm:left-6 lg:block"
      />

      <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 py-7 sm:px-8 lg:py-9 lg:pl-14 lg:pr-10">
        <header className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="btn-press inline-flex items-center gap-2.5 text-[#172a46] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563a8]"
          >
            <CampusLiftMark size={30} />
            <span className="font-display text-lg font-bold tracking-tight text-[#172a46]">
              CampusLift
            </span>
          </Link>

          <Link
            href="/"
            className="btn-press rounded-lg border border-[#b3cbe2] bg-white px-4 py-2 text-sm font-semibold text-[#3c5072] hover:border-[#172a46] hover:text-[#172a46]"
          >
            Back to overview
          </Link>
        </header>

        <div className="flex flex-1 items-center py-8 lg:py-10">
          <div className="grid w-full items-center gap-12 lg:grid-cols-[minmax(0,1fr)_470px] lg:gap-16 xl:gap-24">
            <div className="hidden lg:block">
              <p className="font-display mb-5 text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
                @cuilahore.edu.pk commuter access
              </p>

              <h1 className="font-display text-[54px] font-bold leading-[1.02] tracking-[-0.02em] text-[#172a46] xl:text-[68px]">
                Rides that stay
                <br />
                <RotatingText
                  texts={ROTATING_ADJECTIVES}
                  effect="slide"
                  highlight
                  highlightColor="#f7e64a"
                  rotationInterval={2300}
                  staggerDuration={0.02}
                  mainClassName="mt-1 inline-flex font-bold text-[#172a46]"
                />
              </h1>

              <p className="mt-6 max-w-xl text-[19px] leading-relaxed text-[#3c5072]">
                Sign in with your COMSATS Lahore institutional email and password to match along daily corridors and reserve seats safely.
              </p>

              <ul className="mt-10 max-w-xl space-y-4 text-[16px] font-semibold text-[#172a46]">
                <li className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#d6e8f5] bg-[#f2f7fc] text-[#1d7a46]">
                    <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>Restricted strictly to @cuilahore.edu.pk students &amp; staff</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#d6e8f5] bg-[#f2f7fc] text-[#2563a8]">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>Two-stage spatial corridor matching scored on real road overlap</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#d6e8f5] bg-[#f2f7fc] text-[#e04f5f]">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>HttpOnly SameSite refresh cookies &amp; 24h pickup coordinate privacy</span>
                </li>
              </ul>
            </div>

            <div className="mx-auto w-full max-w-[470px] rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[6px_6px_0_#172a46] md:p-8">
              {checkingSession ? (
                <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 text-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d6e8f5] border-t-[#172a46]" />
                  <p className="text-sm font-medium text-[#3c5072]">Checking active session...</p>
                </div>
              ) : user ? (
                <div className="flex flex-col gap-5">
                  <div className="flex items-start justify-between gap-3 border-b border-[#d6e8f5] pb-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 py-1 text-xs font-bold text-[#1d7a46]">
                        <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Signed In</span>
                      </span>
                      <h2 className="font-display mt-3 text-2xl font-bold text-[#172a46]">
                        {user.full_name}
                      </h2>
                      <p className="text-sm text-[#3c5072]">{user.email}</p>
                    </div>
                    <ShieldCheck className="h-6 w-6 shrink-0 text-[#2563a8]" aria-hidden="true" />
                  </div>

                  <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-4 text-sm">
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                        Role
                      </dt>
                      <dd className="mt-0.5 font-semibold capitalize text-[#172a46]">
                        {user.role}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                        Driver Mode
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#172a46]">
                        {user.can_drive ? "Enabled" : "Passenger Only"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                        Department
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#172a46]">
                        {user.department || "Not set"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                        Campus ID
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#172a46]">
                        {user.university_id_number || "Not set"}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <Link
                      href={safeNext || "/dashboard"}
                      className="btn-press btn-primary-navy inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#172a46] px-4 text-sm font-semibold text-white"
                    >
                      <span>{safeNext ? "Continue" : "Open Dashboard"}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/profile"
                      className="btn-press btn-outline-paper inline-flex h-11 items-center justify-center rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46]"
                    >
                      Profile
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={submitting}
                      className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46] hover:border-[#c2343f] hover:text-[#c2343f] disabled:opacity-50"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-1">
                    {(["login", "register"] as const).map((tab) => {
                      const active = mode === tab;
                      const label = tab === "login" ? "Sign in" : "Register";
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => switchMode(tab)}
                          className={`btn-press rounded-lg py-2 text-xs font-bold uppercase tracking-wider ${
                            active
                              ? "bg-[#172a46] text-white"
                              : "text-[#3c5072] hover:text-[#172a46]"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="mb-4 rounded-xl border border-[#c2343f]/35 bg-[#fce7e9] px-3.5 py-2.5 text-sm font-medium text-[#c2343f]"
                    >
                      <p>{errorMsg}</p>
                      {mode === "login" && errorMsg.toLowerCase().includes("not verified") && (
                        <button
                          type="button"
                          onClick={() => {
                            setVerifyEmail(loginEmail.trim().toLowerCase());
                            setVerifyCode("");
                            switchMode("verify");
                          }}
                          className="mt-1.5 text-xs font-bold text-[#172a46] underline"
                        >
                          Enter verification code
                        </button>
                      )}
                    </div>
                  )}

                  {successMsg && (
                    <div
                      role="status"
                      className="mb-4 flex items-start gap-2 rounded-xl border border-[#1d7a46]/35 bg-[#e1f3e8] px-3.5 py-2.5 text-sm font-medium text-[#1d7a46]"
                    >
                      <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  {mode === "login" && (
                    <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4">
                      <div>
                        <label
                          htmlFor="login-email"
                          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Institutional Email
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="student@cuilahore.edu.pk"
                          className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] placeholder:text-[#5a6a84]/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor="login-password"
                            className="block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotEmail(loginEmail);
                              switchMode("forgot");
                            }}
                            className="text-xs font-bold text-[#2563a8] hover:text-[#172a46] hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showLoginPw ? "text" : "password"}
                            required
                            autoComplete="current-password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white pl-3.5 pr-11 text-sm text-[#172a46] placeholder:text-[#5a6a84]/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563a8]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPw((v) => !v)}
                            aria-label={showLoginPw ? "Hide password" : "Show password"}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#5a6a84] hover:text-[#172a46]"
                          >
                            {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-press btn-primary-navy mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#172a46] text-sm font-semibold text-white disabled:opacity-55"
                      >
                        <span>{submitting ? "Signing in..." : "Sign in"}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <p className="mt-1 text-center text-xs text-[#3c5072]">
                        Need an account?{" "}
                        <button
                          type="button"
                          onClick={() => switchMode("register")}
                          className="font-bold text-[#172a46] hover:underline"
                        >
                          Register with @cuilahore.edu.pk
                        </button>
                      </p>
                    </form>
                  )}

                  {mode === "register" && (
                    <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-3.5">
                      <div>
                        <label
                          htmlFor="reg-name"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Full Name
                        </label>
                        <input
                          id="reg-name"
                          type="text"
                          required
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="Ayesha Khan"
                          className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-email"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          @cuilahore.edu.pk Email
                        </label>
                        <input
                          id="reg-email"
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="fa22-bcs-001@cuilahore.edu.pk"
                          className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-password"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Password (min 10 characters)
                        </label>
                        <div className="relative">
                          <input
                            id="reg-password"
                            type={showRegPw ? "text" : "password"}
                            required
                            minLength={10}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="At least 10 characters"
                            className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white pl-3.5 pr-11 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPw((v) => !v)}
                            aria-label={showRegPw ? "Hide password" : "Show password"}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#5a6a84] hover:text-[#172a46]"
                          >
                            {showRegPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="reg-dept"
                            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                          >
                            Department
                          </label>
                          <input
                            id="reg-dept"
                            type="text"
                            value={regDepartment}
                            onChange={(e) => setRegDepartment(e.target.value)}
                            placeholder="CS / EE"
                            className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reg-roll"
                            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                          >
                            University ID
                          </label>
                          <input
                            id="reg-roll"
                            type="text"
                            value={regUniversityId}
                            onChange={(e) => setRegUniversityId(e.target.value)}
                            placeholder="FA22-BCS-001"
                            className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-phone"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Phone (optional)
                        </label>
                        <input
                          id="reg-phone"
                          type="tel"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="+92 300 1234567"
                          className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-press btn-hl-yellow mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] text-sm font-bold text-[#172a46] disabled:opacity-55"
                      >
                        <span>{submitting ? "Creating account..." : "Create @cuilahore account"}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </form>
                  )}

                  {mode === "forgot" && (
                    <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4">
                      <div className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-3.5">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#172a46]">
                          <KeyRound className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                          <span>Reset your password</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#3c5072]">
                          Enter your registered @cuilahore.edu.pk email to receive a one-time password reset link.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="forgot-email"
                          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Institutional Email
                        </label>
                        <input
                          id="forgot-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="student@cuilahore.edu.pk"
                          className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] placeholder:text-[#5a6a84]/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-press btn-hl-yellow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] text-sm font-bold text-[#172a46] disabled:opacity-55"
                      >
                        <span>{submitting ? "Sending link..." : "Send reset link"}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => switchMode("login")}
                          className="inline-flex items-center gap-1 font-semibold text-[#3c5072] hover:text-[#172a46]"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Back to sign in</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => switchMode("reset")}
                          className="font-bold text-[#2563a8] hover:text-[#172a46] hover:underline"
                        >
                          Have a reset token?
                        </button>
                      </div>
                    </form>
                  )}

                  {mode === "reset" && (
                    <form onSubmit={handleResetSubmit} className="flex flex-col gap-3.5">
                      <div className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-3.5">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#172a46]">
                          <KeyRound className="h-4 w-4 text-[#2563a8]" aria-hidden="true" />
                          <span>Set a new password</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#3c5072]">
                          Choose a strong password (at least 10 characters). Resetting signs out all active sessions.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="reset-token"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Reset Token
                        </label>
                        <input
                          id="reset-token"
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder="Paste reset token"
                          className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 font-mono text-xs text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reset-password"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          New Password (min 10 characters)
                        </label>
                        <div className="relative">
                          <input
                            id="reset-password"
                            type={showResetPw ? "text" : "password"}
                            required
                            minLength={10}
                            autoComplete="new-password"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            placeholder="At least 10 characters"
                            className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white pl-3.5 pr-11 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPw((v) => !v)}
                            aria-label={showResetPw ? "Hide password" : "Show password"}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#5a6a84] hover:text-[#172a46]"
                          >
                            {showResetPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reset-confirm-password"
                          className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                        >
                          Confirm New Password
                        </label>
                        <input
                          id="reset-confirm-password"
                          type={showResetPw ? "text" : "password"}
                          required
                          minLength={10}
                          autoComplete="new-password"
                          value={resetConfirmPassword}
                          onChange={(e) => setResetConfirmPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-press btn-primary-navy mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#172a46] text-sm font-semibold text-white disabled:opacity-55"
                      >
                        <span>{submitting ? "Updating password..." : "Update password"}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => switchMode("login")}
                        className="inline-flex items-center justify-center gap-1 pt-1 text-xs font-semibold text-[#3c5072] hover:text-[#172a46]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Back to sign in</span>
                      </button>
                    </form>
                  )}

                  {mode === "verify" && (
                    <div className="flex flex-col gap-4">
                      <div className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-3.5">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#172a46]">
                          <MailCheck className="h-4 w-4 text-[#1d7a46]" aria-hidden="true" />
                          <span>Enter verification code</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#3c5072]">
                          Enter the 6-digit code sent to your @cuilahore.edu.pk email to activate your account. Unverified accounts cannot sign in.
                        </p>
                      </div>

                      <form onSubmit={handleVerifyCodeSubmit} className="flex flex-col gap-3.5">
                        <div>
                          <label
                            htmlFor="verify-email"
                            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                          >
                            Institutional Email
                          </label>
                          <input
                            id="verify-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={verifyEmail}
                            onChange={(e) => setVerifyEmail(e.target.value)}
                            placeholder="student@cuilahore.edu.pk"
                            className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm text-[#172a46] focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="verify-code"
                            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#3c5072]"
                          >
                            6-Digit Verification Code
                          </label>
                          <input
                            id="verify-code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            required
                            maxLength={6}
                            pattern="\d{6}"
                            value={verifyCode}
                            onChange={(e) =>
                              setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                            }
                            placeholder="000000"
                            className="h-12 w-full rounded-xl border-2 border-[#172a46] bg-[#fffbe6] px-3.5 text-center font-mono text-xl font-bold tracking-[0.4em] text-[#172a46] placeholder:text-[#5a6a84]/40 focus-visible:outline-2 focus-visible:outline-[#2563a8]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="btn-press btn-hl-yellow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] text-sm font-bold text-[#172a46] disabled:opacity-55"
                        >
                          <span>{submitting ? "Activating account..." : "Verify & Activate Account"}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </form>

                      <div className="flex items-center justify-between border-t border-[#d6e8f5] pt-3 text-xs">
                        <button
                          type="button"
                          onClick={() => switchMode("login")}
                          className="inline-flex items-center gap-1 font-semibold text-[#3c5072] hover:text-[#172a46]"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Back to sign in</span>
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleResendVerificationCode}
                          className="font-bold text-[#2563a8] hover:text-[#172a46] hover:underline disabled:opacity-55"
                        >
                          Resend code
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#d6e8f5] pt-4 text-xs text-[#5a6a84]">
          <span>COMSATS University Islamabad, Lahore Campus · @cuilahore.edu.pk</span>
          <span className="font-semibold text-[#3c5072]">
            Move cursor or click anywhere on the grid
          </span>
        </footer>
      </div>
    </div>
  );
}
