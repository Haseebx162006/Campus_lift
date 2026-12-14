import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/auth/AuthPageClient";

export const metadata: Metadata = {
  title: "Reset Password — CampusLift",
  description: "Reset your @cuilahore.edu.pk CampusLift account password.",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="paper-grid min-h-dvh bg-white" />}>
      <AuthPageClient defaultMode="reset" />
    </Suspense>
  );
}
