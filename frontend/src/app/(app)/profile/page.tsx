"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  Clock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import {
  ApiError,
  getMyDriverRequest,
  requestDriverApproval,
  updateMe,
  type DriverRequestItem,
} from "@/lib/api";

export default function ProfilePage() {
  const { user, setUser, logoutAll } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [universityIdNumber, setUniversityIdNumber] = useState(
    user?.university_id_number || ""
  );
  const [department, setDepartment] = useState(user?.department || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");

  const [saving, setSaving] = useState(false);
  const [submittingDriverRequest, setSubmittingDriverRequest] = useState(false);
  const [driverRequest, setDriverRequest] = useState<DriverRequestItem | null>(null);
  const [loadingDriverRequest, setLoadingDriverRequest] = useState(false);
  const [driverNote, setDriverNote] = useState("");
  const [revokingAll, setRevokingAll] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [driverError, setDriverError] = useState<string | null>(null);
  const [driverSuccess, setDriverSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.can_drive) return;
    let active = true;
    async function loadDriverRequest() {
      setLoadingDriverRequest(true);
      try {
        const req = await getMyDriverRequest();
        if (active) setDriverRequest(req);
      } catch {
        // Ignore non-fatal fetch errors on initial load
      } finally {
        if (active) setLoadingDriverRequest(false);
      }
    }
    loadDriverRequest();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    if (fullName.trim().length < 2) {
      setSaveError("Full name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateMe({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        university_id_number: universityIdNumber.trim() || null,
        department: department.trim() || null,
        bio: bio.trim() || null,
        avatar_url: avatarUrl.trim() || null,
      });
      setUser(updated);
      setSaveSuccess("Profile details saved.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestDriverApproval() {
    setDriverError(null);
    setDriverSuccess(null);
    setSubmittingDriverRequest(true);
    try {
      const created = await requestDriverApproval(driverNote);
      setDriverRequest(created);
      setDriverNote("");
      setDriverSuccess(
        "Driver approval request submitted. An admin will review it shortly."
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setDriverError(err.message);
      } else {
        setDriverError(
          err instanceof Error
            ? err.message
            : "Unable to submit driver approval request."
        );
      }
    } finally {
      setSubmittingDriverRequest(false);
    }
  }

  async function handleLogoutAll() {
    setRevokingAll(true);
    try {
      await logoutAll();
    } finally {
      setRevokingAll(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-6 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Account &amp; Driver Readiness
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            Your <span className="hl-mark">commuter profile</span>
          </h1>
          <p className="mt-2 max-w-2xl text-base text-[#3c5072]">
            Keep your COMSATS Lahore details accurate for confirmed ride-mates and unlock driver mode once your vehicle is registered.
          </p>
        </div>

        <Link
          href={`/users/${user.user_id}`}
          className="btn-press btn-outline-paper inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46]"
        >
          <span>View public profile</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left: Profile Editor */}
        <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46] md:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#d6e8f5] pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#172a46]">
                Personal Details
              </h2>
              <p className="text-sm text-[#5a6a84]">{user.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-3 py-1 text-xs font-bold text-[#1d7a46]">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{user.is_email_verified ? "Verified @cuilahore" : "Unverified"}</span>
              </span>
              <span className="rounded-full border border-[#d6e8f5] bg-[#f2f7fc] px-3 py-1 text-xs font-bold capitalize text-[#3c5072]">
                {user.role}
              </span>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Full Name *
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Phone Number
                </span>
                <input
                  type="tel"
                  maxLength={20}
                  placeholder="0300-1234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Department
                </span>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Computer Science"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                  Campus Registration / ID
                </span>
                <input
                  type="text"
                  maxLength={30}
                  placeholder="FA22-BCS-001"
                  value={universityIdNumber}
                  onChange={(e) => setUniversityIdNumber(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Avatar URL (optional)
              </span>
              <input
                type="url"
                maxLength={500}
                placeholder="https://..."
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#b3cbe2] bg-white px-3.5 text-sm font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3c5072]">
                Commuter Bio
              </span>
              <textarea
                rows={3}
                maxLength={300}
                placeholder="Daily morning commuter from Kasur to COMSATS Main Gate..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-[#b3cbe2] bg-white p-3.5 text-sm font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
              />
              <span className="block text-right text-xs text-[#5a6a84]">
                {bio.length}/300
              </span>
            </label>

            {saveError && (
              <div className="rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]">
                {saveError}
              </div>
            )}

            {saveSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-[#1d7a46]/30 bg-[#e1f3e8] px-4 py-3 text-sm font-semibold text-[#1d7a46]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{saveSuccess}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="btn-press btn-primary-navy inline-flex h-11 items-center justify-center rounded-xl bg-[#172a46] px-6 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving changes..." : "Save Profile"}
              </button>
            </div>
          </form>
        </section>

        {/* Right: Rating, Driver Mode & Security */}
        <aside className="space-y-6">
          <div className="rounded-2xl border border-[#d6e8f5] bg-[#f2f7fc] p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                Community Rating
              </span>
              <Star className="h-4 w-4 text-[#9a5b06]" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold text-[#172a46]">
                {user.rating_avg !== null ? user.rating_avg.toFixed(1) : "—"}
              </span>
              <span className="text-sm text-[#5a6a84]">
                ({user.rating_count} {user.rating_count === 1 ? "review" : "reviews"})
              </span>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46]">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f7e64a] text-[#172a46]">
                <Car className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-lg font-bold text-[#172a46]">
                  Driver Mode
                </h3>
                <p className="text-xs font-semibold text-[#5a6a84]">
                  {user.can_drive ? "Enabled on your account" : "Not enabled yet"}
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#3c5072]">
              {user.can_drive
                ? "You can publish corridor rides, manage waypoints, and accept passenger seat requests."
                : "Register at least one active vehicle in your garage, then submit a driver approval request for admin review."}
            </p>

            {!user.can_drive && driverRequest && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {driverRequest.status === "Pending" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9a5b06]/30 bg-[#fdf1d6] px-2.5 py-1 text-xs font-bold text-[#9a5b06]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Awaiting Admin Approval</span>
                  </span>
                )}
                {driverRequest.status === "Approved" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-2.5 py-1 text-xs font-bold text-[#1d7a46]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Approved</span>
                  </span>
                )}
                {driverRequest.status === "Rejected" && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c2343f]/30 bg-[#fce7e9] px-2.5 py-1 text-xs font-bold text-[#c2343f]">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Rejected — you can re-submit</span>
                  </span>
                )}
              </div>
            )}

            {driverError && (
              <div className="mt-4 rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] p-3 text-xs font-semibold text-[#c2343f]">
                <p>{driverError}</p>
                <Link
                  href="/vehicles"
                  className="mt-2 inline-flex items-center gap-1 underline"
                >
                  <span>Go to Vehicles Garage</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}

            {driverSuccess && (
              <div className="mt-4 rounded-xl border border-[#1d7a46]/30 bg-[#e1f3e8] p-3 text-xs font-semibold text-[#1d7a46]">
                {driverSuccess}
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5">
              {!user.can_drive ? (
                loadingDriverRequest ? (
                  <div className="h-11 w-full animate-pulse rounded-xl bg-[#f2f7fc]" />
                ) : driverRequest?.status === "Pending" ? (
                  <p className="rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] px-3.5 py-2.5 text-xs font-medium text-[#3c5072]">
                    Your request is in the admin review queue.
                    {driverRequest.note ? ` Note: “${driverRequest.note}”` : ""}
                  </p>
                ) : (
                  <>
                    <textarea
                      rows={2}
                      maxLength={300}
                      placeholder="Optional note for admin (e.g. daily route or vehicle info)..."
                      value={driverNote}
                      onChange={(e) => setDriverNote(e.target.value)}
                      className="w-full rounded-xl border border-[#b3cbe2] bg-white p-2.5 text-xs font-medium text-[#172a46] outline-none transition-colors focus:border-[#172a46] focus:ring-2 focus:ring-[#2563a8]/20"
                    />
                    <button
                      type="button"
                      onClick={handleRequestDriverApproval}
                      disabled={submittingDriverRequest}
                      className="btn-press btn-hl-yellow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] px-4 text-sm font-bold text-[#172a46] disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {submittingDriverRequest
                          ? "Submitting request..."
                          : driverRequest?.status === "Rejected"
                            ? "Re-submit Driver Request"
                            : "Request Driver Approval"}
                      </span>
                    </button>
                  </>
                )
              ) : (
                <Link
                  href="/rides/new"
                  className="btn-press btn-hl-yellow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f7e64a] px-4 text-sm font-bold text-[#172a46]"
                >
                  <span>Offer a Ride</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}

              <Link
                href="/vehicles"
                className="btn-press btn-outline-paper inline-flex h-10 w-full items-center justify-center rounded-xl border border-[#b3cbe2] bg-white px-4 text-sm font-semibold text-[#172a46]"
              >
                Manage Vehicles
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-[#d6e8f5] bg-white p-6">
            <div className="flex items-center gap-2 text-[#172a46]">
              <ShieldAlert className="h-4 w-4 text-[#c2343f]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold">Session Security</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#5a6a84]">
              Revoke every active refresh token across all browsers and devices immediately.
            </p>
            <button
              type="button"
              onClick={handleLogoutAll}
              disabled={revokingAll}
              className="btn-press mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#c2343f]/40 bg-[#fce7e9]/60 px-4 text-sm font-semibold text-[#c2343f] hover:bg-[#fce7e9] disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{revokingAll ? "Revoking..." : "Sign out of all devices"}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
