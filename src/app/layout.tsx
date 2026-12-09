import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GIP - Presta",
  description: "Gestion Inter Présentiel",
};

import ClientAuthGuard from "@/components/ClientAuthGuard";
import GipFeedbackWidget from "@/components/GipFeedbackWidget";
import TechnicianTaskScoreToast from "@/components/TechnicianTaskScoreToast";
import SessionExpiredModal from "@/components/SessionExpiredModal";
import GlobalTabNavigation from "@/components/GlobalTabNavigation";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <body className="min-h-screen" suppressHydrationWarning>
        <ClientAuthGuard>{children}</ClientAuthGuard>
        <TechnicianTaskScoreToast />
        <GipFeedbackWidget />
        <SessionExpiredModal />
        <GlobalTabNavigation />
      </body>
    </html>
  );
}
