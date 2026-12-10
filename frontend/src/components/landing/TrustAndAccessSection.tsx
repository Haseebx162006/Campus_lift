"use client";

import Link from "next/link";
import { useState, type RefObject } from "react";
import {
  ArrowRight,
  BadgeCheck,
  CircleCheck,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { CampusLiftMark } from "@/components/landing/CampusLiftMark";

interface TrustAndAccessSectionProps {
  accessInputRef: RefObject<HTMLInputElement | null>;
}

export function TrustAndAccessSection({ accessInputRef }: TrustAndAccessSectionProps) {
  const [revealConfirmed, setRevealConfirmed] = useState(false);
  const [role, setRole] = useState<"passenger" | "driver">("passenger");
  const [email, setEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState<{
    valid: boolean;
    text: string;
  } | null>(null);

  function handleEmailCheck(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setStatusMessage({
        valid: false,
        text: "Enter your COMSATS Lahore institutional email address.",
      });
      return;
    }
    if (trimmed.endsWith("@cuilahore.edu.pk") && trimmed.indexOf("@") > 0) {
      setStatusMessage({
        valid: true,
        text:
          role === "driver"
            ? "Verified @cuilahore.edu.pk domain accepted. Ready for driver profile and route publishing."
            : "Verified @cuilahore.edu.pk domain accepted. Ready to search and reserve campus corridor seats.",
      });
      return;
    }
    setStatusMessage({
      valid: false,
      text: "Only @cuilahore.edu.pk institutional accounts are permitted to access CampusLift.",
    });
  }

  return (
    <>
      <section
        id="safety"
        className="paper-grid w-full border-t border-[#d6e8f5] px-4 py-16 md:px-10 md:py-24"
      >
        <div className="mx-auto grid max-w-[1344px] grid-cols-1 gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
          <div>
            <h2 className="font-display text-[clamp(2rem,4vw,3.4rem)] font-bold uppercase leading-[0.98] tracking-[-0.02em] text-[#172a46]">
              Verified Campus Trust &amp;{" "}
              <span className="hl-mark">Location Privacy</span>
            </h2>
            <p className="mt-4 max-w-[520px] text-base leading-relaxed text-[#3c5072]">
              Every rider and driver authenticates strictly through a verified @cuilahore.edu.pk account protected with Argon2id hashing and pickup coordinate masking.
            </p>
            <ul className="mt-6 flex flex-col gap-3 text-sm font-semibold text-[#172a46]">
              <li className="flex items-center gap-2.5">
                <BadgeCheck className="h-4 w-4 shrink-0 text-[#1d7a46]" aria-hidden="true" />
                <span>Restricted strictly to @cuilahore.edu.pk students and faculty</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-[#2563a8]" aria-hidden="true" />
                <span>Public coordinates rounded to ~110 m before booking approval</span>
              </li>
              <li className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#e04f5f]" aria-hidden="true" />
                <span>Exact meeting point unlocked inside 24 hours of departure</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[6px_6px_0_#172a46] md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d6e8f5] pb-5">
              <span className="font-display text-sm font-bold uppercase tracking-wider text-[#172a46]">
                Pickup Coordinate Exposure
              </span>
              <div className="inline-flex rounded-full border border-[#b3cbe2] bg-[#f2f7fc] p-1">
                <button
                  type="button"
                  onClick={() => setRevealConfirmed(false)}
                  className={`btn-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                    !revealConfirmed ? "bg-[#172a46] text-white" : "text-[#3c5072]"
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unconfirmed</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRevealConfirmed(true)}
                  className={`btn-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                    revealConfirmed ? "bg-[#172a46] text-white" : "text-[#3c5072]"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Confirmed &lt; 24h</span>
                </button>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                  Shared Latitude / Longitude
                </p>
                <p className="font-display mt-2 text-lg font-bold tabular-nums text-[#172a46]">
                  {revealConfirmed ? "31.401482, 74.211094" : "31.401, 74.211"}
                </p>
                <p className="mt-1 text-xs text-[#3c5072]">
                  {revealConfirmed
                    ? "Exact pickup point visible to matched rider & driver"
                    : "3-decimal rounding protects home street privacy (~110 m)"}
                </p>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  revealConfirmed
                    ? "border-[#1d7a46]/30 bg-[#e1f3e8]"
                    : "border-[#9a5b06]/25 bg-[#fdf1d6]"
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                  Seat Lock State
                </p>
                <p
                  className={`font-display mt-2 text-lg font-bold ${
                    revealConfirmed ? "text-[#1d7a46]" : "text-[#9a5b06]"
                  }`}
                >
                  {revealConfirmed ? "Atomic Procedure Locked" : "Masked Listing Mode"}
                </p>
                <p className="mt-1 text-xs text-[#3c5072]">
                  {revealConfirmed
                    ? "Direct trip chat & departure reminders unlocked"
                    : "Concurrent request race prevented on acceptance"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="access"
        className="w-full border-t border-[#25395a] bg-[#172a46] px-4 py-16 text-white md:px-10 md:py-24"
      >
        <div className="mx-auto max-w-[1344px]">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div>
              <h2 className="font-display text-[clamp(2rem,4.5vw,3.9rem)] font-bold uppercase leading-[0.95] tracking-[-0.02em] text-white">
                Ready For Your Morning{" "}
                <span className="text-[#f7e64a]">COMSATS Commute?</span>
              </h2>
              <p className="mt-4 max-w-[540px] text-base leading-relaxed text-[#b7c4d8]">
                Verify your institutional @cuilahore.edu.pk email as a passenger looking for matches or a driver sharing empty seats along Lahore highways.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="btn-press btn-hl-yellow inline-flex items-center gap-2 rounded-lg bg-[#f7e64a] px-5 py-2.5 text-sm font-bold text-[#172a46]"
                >
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login?mode=register"
                  className="btn-press inline-flex items-center gap-2 rounded-lg border border-[#36507a] bg-[#15233a] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#f7e64a]"
                >
                  <span>Create account</span>
                </Link>
              </div>
            </div>

            <form
              onSubmit={handleEmailCheck}
              className="flex flex-col gap-4 rounded-2xl border border-[#36507a] bg-[#15233a] p-6 shadow-[0_14px_28px_-12px_rgba(0,0,0,0.45)] md:p-7"
            >
              <div className="inline-flex w-fit rounded-lg border border-[#36507a] bg-[#0f1a2b] p-1">
                <button
                  type="button"
                  onClick={() => setRole("passenger")}
                  className={`btn-press rounded-md px-4 py-1.5 text-xs font-bold uppercase tracking-wider ${
                    role === "passenger" ? "bg-[#f7e64a] text-[#172a46]" : "text-[#b7c4d8]"
                  }`}
                >
                  Find a Ride
                </button>
                <button
                  type="button"
                  onClick={() => setRole("driver")}
                  className={`btn-press rounded-md px-4 py-1.5 text-xs font-bold uppercase tracking-wider ${
                    role === "driver" ? "bg-[#f7e64a] text-[#172a46]" : "text-[#b7c4d8]"
                  }`}
                >
                  Offer a Seat
                </button>
              </div>

              <label htmlFor="cui-email" className="sr-only">
                COMSATS Lahore institutional email
              </label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="cui-email"
                  ref={accessInputRef}
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (statusMessage) setStatusMessage(null);
                  }}
                  placeholder="name@cuilahore.edu.pk"
                  className="h-12 flex-1 rounded-lg border border-[#36507a] bg-[#0f1a2b] px-4 text-sm text-white placeholder:text-[#8295b1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7e64a]"
                />
                <button
                  type="submit"
                  className="btn-press btn-hl-yellow inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#f7e64a] px-6 text-sm font-bold text-[#172a46]"
                >
                  <span>Verify Domain</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {statusMessage && (
                <p
                  role="status"
                  className={`inline-flex items-center gap-2 text-sm font-medium ${
                    statusMessage.valid ? "text-[#6fd394]" : "text-[#ff7d8a]"
                  }`}
                >
                  {statusMessage.valid ? (
                    <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : null}
                  <span>{statusMessage.text}</span>
                </p>
              )}
            </form>
          </div>
        </div>
      </section>

      <footer className="w-full border-t border-[#d6e8f5] bg-white px-4 py-8 text-[#172a46] md:px-10">
        <div className="mx-auto flex max-w-[1344px] flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-[#172a46]">
            <CampusLiftMark size={24} />
            <span className="font-display text-base font-bold">CampusLift</span>
          </div>

          <p className="text-xs font-medium text-[#5a6a84]">
            COMSATS University Islamabad, Lahore Campus — Exclusive @cuilahore.edu.pk peer corridor carpooling.
          </p>

          <div className="flex items-center gap-6 text-xs font-bold uppercase tracking-wider text-[#3c5072]">
            <a href="#corridors" className="hover:text-[#172a46] hover:underline">Corridors</a>
            <a href="#matching" className="hover:text-[#172a46] hover:underline">Matching</a>
            <a href="#safety" className="hover:text-[#172a46] hover:underline">Safety</a>
          </div>
        </div>
      </footer>
    </>
  );
}
