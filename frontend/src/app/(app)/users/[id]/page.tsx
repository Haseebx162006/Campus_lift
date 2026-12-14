"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, Car, MessageSquare, Star, UserCircle2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { getPublicUser, type PublicUserProfile } from "@/lib/api";

export default function PublicUserProfilePage() {
  const params = useParams<{ id: string }>();
  const userId = Number(params.id);
  const { user: currentUser } = useAuth();

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!Number.isFinite(userId) || userId <= 0) {
        setError("Invalid user ID.");
        setLoading(false);
        return;
      }
      try {
        const data = await getPublicUser(userId);
        if (active) setProfile(data);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load user profile.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [userId]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/dashboard"
        className="btn-press inline-flex items-center gap-2 text-sm font-semibold text-[#3c5072] hover:text-[#172a46]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to dashboard</span>
      </Link>

      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border-2 border-[#172a46] bg-white p-8 shadow-[4px_4px_0_#172a46]">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d6e8f5] border-t-[#172a46]" />
        </div>
      ) : error || !profile ? (
        <div className="rounded-2xl border-2 border-[#c2343f] bg-[#fce7e9] p-6 text-sm font-semibold text-[#c2343f]">
          {error || "User not found."}
        </div>
      ) : (
        <section className="rounded-2xl border-2 border-[#172a46] bg-white p-6 shadow-[4px_4px_0_#172a46] md:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-4">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-16 w-16 rounded-2xl border-2 border-[#172a46] object-cover"
                />
              ) : (
                <div className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-[#172a46] bg-[#f2f7fc] text-[#172a46]">
                  <UserCircle2 className="h-8 w-8" aria-hidden="true" />
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-[#172a46]">
                    {profile.full_name}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#1d7a46]/30 bg-[#e1f3e8] px-2.5 py-0.5 text-xs font-bold text-[#1d7a46]">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Verified CUI</span>
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#3c5072]">
                  {profile.department || "COMSATS University Lahore"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {profile.can_drive && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#f7e64a] px-3 py-1.5 text-xs font-bold text-[#172a46]">
                  <Car className="h-4 w-4" aria-hidden="true" />
                  <span>Verified Driver</span>
                </span>
              )}
              {currentUser && currentUser.user_id !== profile.user_id && (
                <Link
                  href={`/chat?recipientId=${profile.user_id}&name=${encodeURIComponent(profile.full_name)}`}
                  className="btn-press btn-primary-navy inline-flex items-center gap-1.5 rounded-xl bg-[#172a46] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Message</span>
                </Link>
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-4 rounded-xl border border-[#d6e8f5] bg-[#f2f7fc] p-4 sm:grid-cols-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                Community Rating
              </span>
              <div className="mt-1 flex items-center gap-1.5 font-display text-xl font-bold text-[#172a46]">
                <Star className="h-4 w-4 text-[#9a5b06]" aria-hidden="true" />
                <span>
                  {profile.rating_avg !== null ? profile.rating_avg.toFixed(1) : "No ratings yet"}
                </span>
                {profile.rating_count > 0 && (
                  <span className="text-sm font-normal text-[#5a6a84]">
                    ({profile.rating_count})
                  </span>
                )}
              </div>
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
                Role Capability
              </span>
              <p className="mt-1 font-display text-base font-bold text-[#172a46]">
                {profile.can_drive ? "Driver & Passenger" : "Passenger"}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#5a6a84]">
              About
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#3c5072]">
              {profile.bio || "No bio added yet."}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
