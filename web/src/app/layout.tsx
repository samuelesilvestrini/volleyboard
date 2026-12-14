import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { PwaRegister } from "@/components/PwaRegister";
import { ThemeProvider } from "@/components/ThemeProvider";

export const metadata: Metadata = {
  title: "VolleyBoard — Pallavolo Indoor Italiana",
  description:
    "Calendari, risultati, classifiche e palestre della pallavolo indoor italiana (CSI, FIPAV, Lega Volley).",
  applicationName: "VolleyBoard",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VolleyBoard",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#090d16",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-[#090d16] text-[#f9fafb] antialiased selection:bg-[#3b82f6]/30 selection:text-white">
        <ThemeProvider>
          <PwaRegister />
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
