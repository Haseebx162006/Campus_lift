import { Suspense, type ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthContext";
import { AppShell } from "@/components/layout/AppShell";

export default function AuthenticatedAppLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <Suspense
      fallback={
        <div className="paper-grid flex min-h-dvh items-center justify-center bg-white px-4">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d6e8f5] border-t-[#172a46]" />
        </div>
      }
    >
      <AuthProvider>
        <AppShell>{children}</AppShell>
      </AuthProvider>
    </Suspense>
  );
}
