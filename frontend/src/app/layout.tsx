import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { CampusInteractiveBackdrop } from "@/components/ui/campus-interactive-backdrop";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "CampusLift — Corridor Matched for COMSATS Lahore",
  description:
    "Verified @cuilahore.edu.pk university carpooling matched along real road corridors, detour windows, and departure times.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable)}>
      <body className="paper-grid min-h-screen antialiased">
        <CampusInteractiveBackdrop>{children}</CampusInteractiveBackdrop>
      </body>
    </html>
  );
}
