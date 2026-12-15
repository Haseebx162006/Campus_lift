import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/auth/AuthPageClient";

export const metadata: Metadata = {
  title: "Verify Email — CampusLift",
  description: "Verify your @cuilahore.edu.pk CampusLift email address.",
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="paper-grid min-h-dvh bg-white" />}>
      <AuthPageClient defaultMode="verify" />
    </Suspense>
  );
}
