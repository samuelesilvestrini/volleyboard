"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarDays,
  MapPin,
  Shield,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { formatItalianDateTime } from "@/lib/links";
import type { NotificationEventDto } from "@/lib/types";
import { FeedbackModal } from "./FeedbackModal";
import { OrgBadge } from "./OrgBadge";

const NAV_ITEMS = [
  { href: "/", label: "Partite", shortLabel: "Partite", icon: CalendarDays },
  { href: "/gironi", label: "Classifiche", shortLabel: "Classifiche", icon: Trophy },
  { href: "/mappa", label: "Mappa", shortLabel: "Mappa", icon: MapPin },
  { href: "/squadre", label: "Squadre", shortLabel: "Squadre", icon: Users },
  {
    href: "/la-mia-squadra",
    label: "La mia squadra",
    shortLabel: "Mia squadra",
    icon: Shield,
    isAmber: true,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { favorites, myTeam, totalCount } = useFavorites();
  const [notifOpen, setNotifOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [events, setEvents] = useState<NotificationEventDto[]>([]);
  const [loadingNotif, setLoadingNotif] = useState(false);

  useEffect(() => {
    if (!notifOpen) return;
    let active = true;
    setLoadingNotif(true);
    const params = new URLSearchParams({ limit: "12" });
    const teamIds = new Set<number>(favorites.teams.map((t) => t.id));
    if (myTeam) teamIds.add(myTeam.id);
    if (teamIds.size > 0) {
      params.set("teamIds", Array.from(teamIds).join(","));
    }
    if (favorites.groups.length > 0) {
      params.set("groupIds", favorites.groups.map((g) => g.id).join(","));
    }
    fetch(`/api/notifications?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.events)) {
          setEvents(data.events);
        }
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoadingNotif(false);
      });
    return () => {
      active = false;
    };
  }, [notifOpen, favorites, myTeam]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/squadre") {
      return pathname === "/squadre" || pathname.startsWith("/squadre/");
    }
    if (href === "/la-mia-squadra") {
      return pathname === "/la-mia-squadra" || pathname === "/preferiti";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-[#f9fafb]">
      {/* Sidebar Desktop Fissa Compatta (~84px) */}
      <aside
        aria-label="Navigazione principale desktop"
        className="fixed inset-y-0 left-0 z-30 hidden w-[84px] flex-col items-center justify-between border-r border-[#1f2937] bg-[#0b101b] py-4 md:flex"
      >
        <div className="flex w-full flex-col items-center gap-5">
          {/* Brand Emblem */}
          <Link
            href="/"
            title="VolleyBoard — Pallavolo Indoor Italiana"
            className="group relative flex h-11 w-11 items-center justify-center rounded-2xl bg-[#3b82f6] text-sm font-black tracking-tight text-white shadow-lg shadow-[#3b82f6]/25 transition-transform hover:scale-105 hover:bg-[#2563eb]"
          >
            <span>VB</span>
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#f59e0b] ring-2 ring-[#0b101b]" />
          </Link>

          {/* 5 Voci Navigazione */}
          <nav className="flex w-full flex-col items-center gap-1.5 px-1.5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              const isMyTeamItem = Boolean(item.isAmber);
              const activeClasses = isMyTeamItem
                ? "bg-[#f59e0b]/15 text-[#fbbf24] ring-1 ring-[#f59e0b]/40"
                : "bg-[#3b82f6]/15 text-[#60a5fa] ring-1 ring-[#3b82f6]/40";
              const idleClasses = isMyTeamItem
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
                    {isMyTeamItem && myTeam && (
                      <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#f59e0b] ring-2 ring-[#0b101b]" />
                    )}
                  </div>
                  <span className="text-[10px] font-bold leading-tight">
                    {item.shortLabel}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility: Notifiche */}
        <button
          type="button"
          onClick={() => setNotifOpen((prev) => !prev)}
          aria-label="Notifiche aggiornamenti"
          title="Aggiornamenti e variazioni"
          className={`relative flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors ${
            notifOpen
              ? "border-[#3b82f6] bg-[#3b82f6]/15 text-[#60a5fa]"
              : "border-[#1f2937] bg-[#111827] text-slate-300 hover:border-[#3b82f6]/60 hover:text-white"
          }`}
        >
          <Bell className="h-5 w-5" />
          {(totalCount > 0 || myTeam) && (
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#f59e0b]" />
          )}
        </button>
      </aside>

      {/* Top Bar Mobile (< md) */}
      <header className="sticky top-0 z-30 border-b border-[#1f2937] bg-[#0b101b]/95 backdrop-blur-md md:hidden">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#3b82f6] text-xs font-black text-white shadow-sm shadow-[#3b82f6]/30">
              VB
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#f59e0b] ring-2 ring-[#0b101b]" />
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

          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifiche aggiornamenti"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1f2937] bg-[#111827] text-slate-200 hover:border-[#3b82f6]"
          >
            <Bell className="h-4 w-4" />
            {(totalCount > 0 || myTeam) && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#f59e0b]" />
            )}
          </button>
        </div>
      </header>

      {/* Pannello Notifiche */}
      {notifOpen && (
        <div className="fixed inset-x-0 top-[53px] z-40 border-b border-[#1f2937] bg-[#111827]/98 shadow-2xl backdrop-blur-md md:left-[84px] md:top-0">
          <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                {myTeam || totalCount > 0
                  ? "Aggiornamenti dalle tue squadre"
                  : "Ultimi aggiornamenti"}
              </span>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                aria-label="Chiudi notifiche"
                className="rounded-lg p-1 text-slate-400 hover:bg-[#1f2937] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {loadingNotif ? (
              <p className="py-2 text-xs text-slate-400">Caricamento...</p>
            ) : events.length === 0 ? (
              <p className="py-2 text-xs text-slate-400">
                Nessuna variazione recente registrata.
              </p>
            ) : (
              <ul className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto vb-scroll md:grid-cols-2 lg:grid-cols-3">
                {events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#1f2937] bg-[#090d16] p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <OrgBadge code={ev.organizationCode} />
                        <span className="text-xs font-bold text-[#f9fafb]">
                          {ev.title}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {ev.subtitle}
                      </p>
                    </div>
                    <Link
                      href={`/gironi/${ev.groupId}`}
                      onClick={() => setNotifOpen(false)}
                      className="shrink-0 text-[11px] font-semibold text-[#60a5fa] hover:underline"
                    >
                      {formatItalianDateTime(ev.createdAt)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Contenuto Principale */}
      <div className="md:pl-[84px]">
        <main className="mx-auto max-w-5xl px-4 pb-8 pt-4 sm:px-6 md:pt-6">
          {children}
        </main>

        {/* Footer Discreto con Modale Feedback */}
        <footer className="mx-auto max-w-5xl border-t border-[#1f2937]/80 px-4 pb-24 pt-5 text-center text-[11px] text-slate-500 sm:flex sm:items-center sm:justify-between sm:px-6 sm:text-left md:pb-8">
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

      {/* Bottom Navigation Bar Mobile (5 voci fisse, thumb-friendly) */}
      <nav
        aria-label="Navigazione mobile"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#1f2937] bg-[#0b101b]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const isMyTeamItem = Boolean(item.isAmber);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold transition-colors ${
                  active
                    ? isMyTeamItem
                      ? "text-[#fbbf24]"
                      : "text-[#3b82f6]"
                    : "text-slate-400 hover:text-[#f9fafb]"
                }`}
              >
                {active && (
                  <span
                    className={`absolute top-0 h-0.5 w-8 rounded-full ${
                      isMyTeamItem ? "bg-[#f59e0b]" : "bg-[#3b82f6]"
                    }`}
                  />
                )}
                <div className="relative">
                  <item.icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.85} />
                  {isMyTeamItem && myTeam && (
                    <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[#f59e0b] ring-2 ring-[#0b101b]" />
                  )}
                </div>
                <span className="truncate max-w-[68px]">{item.shortLabel}</span>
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
