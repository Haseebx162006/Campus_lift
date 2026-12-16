import { Suspense, type ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthContext";
import { ChatProvider } from "@/components/chat/ChatContext";
import { NotificationProvider } from "@/components/notifications/NotificationContext";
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
        <ChatProvider>
          <NotificationProvider>
            <AppShell>{children}</AppShell>
          </NotificationProvider>
        </ChatProvider>
      </AuthProvider>
    </Suspense>
  );
}
