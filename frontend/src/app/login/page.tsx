import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/auth/AuthPageClient";

export const metadata: Metadata = {
  title: "Sign in — CampusLift (@cuilahore.edu.pk)",
  description:
    "Sign in, register, or verify your @cuilahore.edu.pk university email to access CampusLift.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="paper-grid min-h-dvh bg-white" />}>
      <AuthPageClient />
    </Suspense>
  );
}
