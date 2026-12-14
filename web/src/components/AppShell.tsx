"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Home, MapPin, Star, Trophy, X } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { formatItalianDateTime } from "@/lib/links";
import type { NotificationEventDto } from "@/lib/types";
import { FeedbackModal } from "./FeedbackModal";
import { OrgBadge } from "./OrgBadge";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS = [
  { href: "/", label: "Partite", icon: Home },
  { href: "/gironi", label: "Gironi", icon: Trophy },
  { href: "/mappa", label: "Mappa", icon: MapPin },
  { href: "/preferiti", label: "Preferiti", icon: Star },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { favorites, totalCount } = useFavorites();
  const [notifOpen, setNotifOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [events, setEvents] = useState<NotificationEventDto[]>([]);
  const [loadingNotif, setLoadingNotif] = useState(false);

  useEffect(() => {
    if (!notifOpen) return;
    let active = true;
    setLoadingNotif(true);
    const params = new URLSearchParams({ limit: "12" });
    if (favorites.teams.length > 0) {
      params.set("teamIds", favorites.teams.map((t) => t.id).join(","));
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
  }, [notifOpen, favorites]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          {/* Brand */}
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-700 text-xs font-extrabold tracking-tight text-white shadow-sm ring-2 ring-orange-500/85 dark:bg-blue-600">
              VB
            </span>
            <div>
              <span className="block text-base font-extrabold leading-none tracking-tight text-slate-900 dark:text-slate-100">
                Volley
                <span className="text-blue-700 dark:text-blue-400">Board</span>
              </span>
              <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                CSI · FIPAV · Lega Volley
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Navigazione desktop"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {item.href === "/preferiti" && totalCount > 0 && (
                    <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      {totalCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-2">
            <ThemeToggle />

            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifiche aggiornamenti"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500 dark:hover:text-blue-400"
            >
              <Bell className="h-4 w-4" />
              {totalCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-orange-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
          </div>
        </div>

        {/* Notifications Drawer */}
        {notifOpen && (
          <div className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  {totalCount > 0
                    ? "Aggiornamenti dai tuoi Preferiti"
                    : "Ultimi aggiornamenti"}
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {loadingNotif ? (
                <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                  Caricamento...
                </p>
              ) : events.length === 0 ? (
                <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                  Nessuna variazione recente registrata.
                </p>
              ) : (
                <ul className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto md:grid-cols-2 lg:grid-cols-3">
                  {events.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <OrgBadge code={ev.organizationCode} />
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {ev.title}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                          {ev.subtitle}
                        </p>
                      </div>
                      <Link
                        href={`/gironi/${ev.groupId}`}
                        onClick={() => setNotifOpen(false)}
                        className="shrink-0 text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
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
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-6 lg:pb-10 lg:pt-5">
        {children}
      </main>

      <footer className="mx-auto max-w-7xl border-t border-slate-200/80 px-4 pb-24 pt-4 text-center text-[11px] text-slate-500 sm:flex sm:items-center sm:justify-between sm:px-6 sm:text-left lg:pb-8 dark:border-slate-800/80 dark:text-slate-400">
        <span>VolleyBoard · Calendari e classifiche CSI, FIPAV e Lega Volley</span>
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          className="mt-1.5 inline-block font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-blue-700 hover:decoration-blue-500 sm:mt-0 dark:text-slate-300 dark:decoration-slate-700 dark:hover:text-blue-400"
        >
          Segnala un errore o suggerisci una modifica
        </button>
      </footer>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />

      {/* Bottom Navigation Bar visibile solo sotto lg */}
      <nav
        aria-label="Navigazione mobile"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition-colors ${
                  active
                    ? "text-blue-700 dark:text-blue-400"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-blue-700 dark:bg-blue-500" />
                )}
                <div className="relative">
                  <item.icon className="h-5 w-5" />
                  {item.href === "/preferiti" && totalCount > 0 && (
                    <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[9px] font-bold text-white">
                      {totalCount}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
