"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, MapPin, Star, Trophy } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { FeedbackModal } from "./FeedbackModal";

const NAV_ITEMS = [
  { href: "/", label: "Partite", icon: CalendarDays },
  { href: "/gironi", label: "Classifiche", icon: Trophy },
  { href: "/mappa", label: "Mappa", icon: MapPin },
  { href: "/preferiti", label: "Preferiti", icon: Star, isAmber: true },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { totalCount, savedSearches } = useFavorites();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const favBadgeCount = totalCount + savedSearches.length;

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/preferiti") {
      return pathname === "/preferiti" || pathname === "/la-mia-squadra";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-[#f9fafb]">
      {/* Sidebar Desktop Fissa Compatta (~84px) — 4 voci pulite */}
      <aside
        aria-label="Navigazione principale desktop"
        className="fixed inset-y-0 left-0 z-30 hidden w-[84px] flex-col items-center border-r border-[#1f2937] bg-[#0b101b] py-4 md:flex"
      >
        <div className="flex w-full flex-col items-center gap-5">
          {/* Brand Emblem pulito (senza pallino arancione) */}
          <Link
            href="/"
            title="VolleyBoard — Pallavolo Indoor Italiana"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#3b82f6] text-sm font-black tracking-tight text-white shadow-lg shadow-[#3b82f6]/20 transition-transform hover:scale-105 hover:bg-[#2563eb]"
          >
            VB
          </Link>

          {/* 4 Voci Navigazione */}
          <nav className="flex w-full flex-col items-center gap-1.5 px-1.5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              const isAmber = Boolean(item.isAmber);
              const activeClasses = isAmber
                ? "bg-[#f59e0b]/15 text-[#fbbf24] ring-1 ring-[#f59e0b]/40"
                : "bg-[#3b82f6]/15 text-[#60a5fa] ring-1 ring-[#3b82f6]/40";
              const idleClasses = isAmber
                ? "text-slate-400 hover:bg-[#111827] hover:text-[#fbbf24]"
                : "text-slate-400 hover:bg-[#111827] hover:text-[#f9fafb]";

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`relative flex w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2.5 text-center transition-all ${
                    active ? activeClasses : idleClasses
                  }`}
                >
                  <div className="relative">
                    <item.icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.9} />
                    {isAmber && favBadgeCount > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f59e0b] px-1 text-[9px] font-black text-[#090d16]">
                        {favBadgeCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-bold leading-tight">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Top Bar Mobile (< md) */}
      <header className="sticky top-0 z-30 border-b border-[#1f2937] bg-[#0b101b]/95 backdrop-blur-md md:hidden">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#3b82f6] text-xs font-black text-white shadow-sm shadow-[#3b82f6]/25">
              VB
            </span>
            <div>
              <span className="block text-sm font-black leading-none tracking-tight text-[#f9fafb]">
                Volley<span className="text-[#3b82f6]">Board</span>
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                CSI · FIPAV · Lega Volley
              </span>
            </div>
          </Link>
        </div>
      </header>

      {/* Contenuto Principale allargato a max-w-7xl su desktop */}
      <div className="md:pl-[84px]">
        <main className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-6 md:pt-6">
          {children}
        </main>

        {/* Footer Discreto con Modale Feedback */}
        <footer className="mx-auto max-w-7xl border-t border-[#1f2937]/80 px-4 pb-24 pt-5 text-center text-[11px] text-slate-500 sm:flex sm:items-center sm:justify-between sm:px-6 sm:text-left md:pb-8">
          <span>VolleyBoard · Pallavolo indoor italiana · CSI, FIPAV e Lega Volley</span>
          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            className="mt-2 inline-block font-semibold text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-[#60a5fa] hover:decoration-[#3b82f6] sm:mt-0"
          >
            Segnala un errore o suggerisci una modifica
          </button>
        </footer>
      </div>

      {/* Bottom Navigation Bar Mobile (4 voci fisse, thumb-friendly) */}
      <nav
        aria-label="Navigazione mobile"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#1f2937] bg-[#0b101b]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const isAmber = Boolean(item.isAmber);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold transition-colors ${
                  active
                    ? isAmber
                      ? "text-[#fbbf24]"
                      : "text-[#3b82f6]"
                    : "text-slate-400 hover:text-[#f9fafb]"
                }`}
              >
                {active && (
                  <span
                    className={`absolute top-0 h-0.5 w-8 rounded-full ${
                      isAmber ? "bg-[#f59e0b]" : "bg-[#3b82f6]"
                    }`}
                  />
                )}
                <div className="relative">
                  <item.icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.85} />
                  {isAmber && favBadgeCount > 0 && (
                    <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f59e0b] px-1 text-[9px] font-black text-[#090d16]">
                      {favBadgeCount}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />
    </div>
  );
}
