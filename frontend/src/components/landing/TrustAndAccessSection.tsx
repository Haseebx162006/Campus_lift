"use client";

import Link from "next/link";
import { useRef, useState, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  CircleCheck,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import DecryptedText from "@/components/DecryptedText";
import Magnet from "@/components/Magnet";
import RotatingText from "@/components/RotatingText";
import { CampusLiftMark } from "@/components/landing/CampusLiftMark";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface TrustAndAccessSectionProps {
  accessInputRef: RefObject<HTMLInputElement | null>;
}

const FAQ_ITEMS = [
  {
    q: "Who is allowed to sign up and share rides on CampusLift?",
    a: "Access is restricted strictly to verified @cuilahore.edu.pk institutional email addresses for COMSATS University Islamabad, Lahore Campus students and staff. Every password is hashed with Argon2id and sessions use HttpOnly SameSite refresh cookies.",
  },
  {
    q: "How does corridor matching differ from static neighborhood tags?",
    a: "Drivers publish an actual OSRM road polyline once. When you search, Stage 1 filters rides within a 3 km pickup radius and 2 km drop-off radius using SQL Server spatial STDistance; Stage 2 checks travel direction, requires >= 60% shared path overlap, and scores 5 compatibility weights.",
  },
  {
    q: "Why are pickup coordinates rounded before my ride is confirmed?",
    a: "Unconfirmed ride views round latitude and longitude to 3 decimal places (~110 m area privacy) so home streets are never exposed publicly. Exact meeting coordinates unlock only for confirmed participants inside 24 hours of departure.",
  },
  {
    q: "How do I become a verified student or staff driver?",
    a: "Sign in with your @cuilahore.edu.pk account, register your vehicle in the Vehicles workspace, and submit a driver verification request. Campus admins review and approve driver mode before you can publish corridor rides.",
  },
  {
    q: "What happens if two students request the last seat at the exact same moment?",
    a: "Booking acceptance runs inside a serialized SQL Server stored procedure with an atomic seat guard. The first transaction claims the seat cleanly and the concurrent request is blocked without double-booking.",
  },
];

export function TrustAndAccessSection({ accessInputRef }: TrustAndAccessSectionProps) {
  const faqRef = useRef<HTMLElement>(null);
  const [revealConfirmed, setRevealConfirmed] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [role, setRole] = useState<"passenger" | "driver">("passenger");
  const [email, setEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState<{
    valid: boolean;
    text: string;
  } | null>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.from(".faq-row", {
        y: 12,
        opacity: 0,
        duration: 0.34,
        stagger: { each: 0.04, from: "start" },
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: faqRef.current,
          start: "top 94%",
          once: true,
        },
      });
    },
    { scope: faqRef }
  );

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
        className="relative w-full border-t border-[#d6e8f5] px-4 py-16 md:px-10 md:py-24"
      >
        <div className="relative z-10 mx-auto grid max-w-[1344px] grid-cols-1 gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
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
                  <DecryptedText
                    key={revealConfirmed ? "exact" : "masked"}
                    text={revealConfirmed ? "31.401482, 74.211094" : "31.401, 74.211"}
                    animateOn="view"
                    sequential
                    revealDirection="start"
                    speed={36}
                    maxIterations={6}
                    characters="0123456789.,"
                    scrambleColor="#2563a8"
                  />
                </p>
                <p className="mt-1 text-xs text-[#3c5072]">
                  {revealConfirmed
                    ? "Exact pickup point visible to matched rider & driver"
                    : "3-decimal rounding protects home street privacy (~110 m)"}
                </p>
              </div>

              <div
                className={`rounded-xl border p-4 transition-colors duration-200 ${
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

      {/* Frequently Asked Questions */}
      <section
        id="faq"
        ref={faqRef}
        className="paper-grid-tint relative w-full border-t border-[#d6e8f5] px-4 py-16 md:px-10 md:py-24"
      >
        <div className="relative z-10 mx-auto grid max-w-[1344px] grid-cols-1 gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <h2 className="font-display text-[clamp(2rem,4vw,3.3rem)] font-bold uppercase leading-[0.98] tracking-[-0.02em] text-[#172a46]">
              Common Commuter{" "}
              <span className="hl-mark">Questions.</span>
            </h2>
            <p className="mt-4 max-w-[420px] text-base leading-relaxed text-[#3c5072]">
              Straight answers on @cuilahore.edu.pk domain gating, road-polyline matching, pickup privacy, and seat safety.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {FAQ_ITEMS.map((item, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div
                  key={item.q}
                  className={`faq-row rounded-2xl border-[1.5px] bg-white transition-[border-color,box-shadow] duration-200 ${
                    isOpen
                      ? "border-[#172a46] shadow-[var(--shadow-paper)]"
                      : "border-[#b3cbe2] hover:border-[#172a46]"
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563a8]"
                  >
                    <span className="font-display text-base font-bold text-[#172a46]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#2563a8] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        isOpen ? "rotate-180 text-[#172a46]" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    className="grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                    style={{
                      gridTemplateRows: isOpen ? "1fr" : "0fr",
                      opacity: isOpen ? 1 : 0,
                    }}
                  >
                    <div className="overflow-hidden">
                      <p className="border-t border-[#d6e8f5] px-5 pb-4 pt-3 text-sm leading-relaxed text-[#3c5072]">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="access"
        className="paper-grid-navy relative w-full border-t border-[#25395a] px-4 py-16 text-white md:px-10 md:py-24"
      >
        <div className="relative z-10 mx-auto max-w-[1344px]">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div>
              <h2 className="font-display text-[clamp(2rem,4.5vw,3.9rem)] font-bold uppercase leading-[0.95] tracking-[-0.02em] text-white">
                Ready For A{" "}
                <RotatingText
                  texts={["Verified", "Corridor-Matched", "Race-Safe"]}
                  effect="slide"
                  rotationInterval={2500}
                  staggerDuration={0.015}
                  mainClassName="inline-flex text-[#f7e64a]"
                />{" "}
                <span className="block sm:inline">COMSATS Commute?</span>
              </h2>
              <p className="mt-4 max-w-[540px] text-base leading-relaxed text-[#b7c4d8]">
                Verify your institutional @cuilahore.edu.pk email as a passenger looking for matches or a driver sharing empty seats along Lahore highways.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Magnet padding={40} magnetStrength={4}>
                  <Link
                    href="/login"
                    className="btn-press btn-hl-yellow inline-flex items-center gap-2 rounded-lg bg-[#f7e64a] px-5 py-2.5 text-sm font-bold text-[#172a46]"
                  >
                    <span>Sign in</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Magnet>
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

      <footer className="relative w-full border-t border-[#d6e8f5] px-4 py-10 text-[#172a46] md:px-10">
        <div className="relative z-10 mx-auto flex max-w-[1344px] flex-col gap-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5 text-[#172a46]">
              <CampusLiftMark size={24} />
              <span className="font-display text-base font-bold">CampusLift</span>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-bold uppercase tracking-wider text-[#3c5072]">
              <a href="#corridors" className="hover:text-[#172a46] hover:underline">Corridors</a>
              <a href="#matching" className="hover:text-[#172a46] hover:underline">Matching</a>
              <a href="#workflow" className="hover:text-[#172a46] hover:underline">How It Works</a>
              <a href="#safety" className="hover:text-[#172a46] hover:underline">Safety</a>
              <a href="#faq" className="hover:text-[#172a46] hover:underline">FAQ</a>
              <Link href="/login" className="text-[#2563a8] hover:text-[#172a46] hover:underline">Sign in</Link>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-2 border-t border-[#d6e8f5] pt-4 text-xs font-medium text-[#5a6a84] sm:flex-row sm:items-center">
            <p>
              COMSATS University Islamabad, Lahore Campus — Exclusive @cuilahore.edu.pk peer corridor carpooling.
            </p>
            <p className="font-semibold text-[#3c5072]">
              Interactive 24px grid · move cursor or click anywhere
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
