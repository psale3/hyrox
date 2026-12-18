import type { Metadata, Viewport } from "next";
import { AppShell } from "../components/AppShell";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#10110e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Hyrox",
  description: "Hyrox training log through race day.",
  applicationName: "Hyrox",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Hyrox" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
