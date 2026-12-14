"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CalendarPlus, Star, Trash2 } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { formatItalianDateTime } from "@/lib/links";
import type { MatchDto, NotificationEventDto } from "@/lib/types";
import { MatchCard } from "./MatchCard";
import { OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

export function FavoritesPageView() {
  const {
    favorites,
    hydrated,
    totalCount,
    toggleTeam,
    toggleGroup,
    clearFavorites,
  } = useFavorites();
  const [matches, setMatches] = useState<MatchDto[]>([]);
  const [events, setEvents] = useState<NotificationEventDto[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hydrated || totalCount === 0) {
      setMatches([]);
      setEvents([]);
      return;
    }
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ limit: "30" });
    if (favorites.teams.length > 0) {
      params.set("teamIds", favorites.teams.map((t) => t.id).join(","));
    }
    if (favorites.groups.length > 0) {
      params.set("groupIds", favorites.groups.map((g) => g.id).join(","));
    }

    Promise.all([
      fetch(`/api/matches?${params.toString()}`).then((r) => r.json()),
      fetch(`/api/notifications?${params.toString()}`).then((r) => r.json()),
    ])
      .then(([mData, nData]) => {
        if (!active) return;
        setMatches(Array.isArray(mData.matches) ? mData.matches : []);
        setEvents(Array.isArray(nData.events) ? nData.events : []);
      })
      .catch(() => {
        if (!active) return;
        setMatches([]);
        setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hydrated, totalCount, favorites]);

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Caricamento preferiti...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      <div className="space-y-4 lg:sticky lg:top-[68px] lg:col-span-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 fill-orange-500 text-orange-500" />
              <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                I miei Preferiti
              </h1>
            </div>
            {totalCount > 0 && (
              <button
                type="button"
                onClick={clearFavorites}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Svuota</span>
              </button>
            )}
          </div>

          {totalCount === 0 ? (
            <div className="mt-3 rounded-xl bg-slate-100 p-4 text-center dark:bg-slate-950">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nessuna squadra o girone salvato
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Premi la stellina su qualsiasi partita, classifica o girone per
                seguirlo qui e sincronizzare il calendario .ics.
              </p>
              <Link
                href="/gironi"
                className="mt-3 inline-flex rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                Sfoglia i gironi
              </Link>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {favorites.groups.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Gironi seguiti
                  </p>
                  {favorites.groups.map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <Link href={`/gironi/${g.id}`} className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <OrgBadge code={g.orgCode} />
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {g.competitionName} — {g.name}
                          </span>
                        </div>
                      </Link>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/api/calendar/group/${g.id}.ics`}
                          title="Feed .ics girone"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleGroup(g)}
                          aria-label={`Rimuovi ${g.name}`}
                          className="rounded-lg p-1.5 text-orange-500"
                        >
                          <Star className="h-4 w-4 fill-orange-500" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {favorites.teams.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Squadre seguite
                  </p>
                  {favorites.teams.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <Link href={`/squadre/${t.id}`} className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <TeamAvatar name={t.name} size="xs" />
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {t.name}
                          </span>
                        </div>
                      </Link>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/api/calendar/team/${t.id}.ics`}
                          title="Feed .ics squadra"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleTeam(t)}
                          aria-label={`Rimuovi ${t.name}`}
                          className="rounded-lg p-1.5 text-orange-500"
                        >
                          <Star className="h-4 w-4 fill-orange-500" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {totalCount > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center gap-2">
              <Bell className="h-4 w-4 text-orange-500" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Notifiche e variazioni recenti
              </h2>
            </div>
            {events.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nessuna variazione recente per i tuoi preferiti.
              </p>
            ) : (
              <ul className="space-y-2">
                {events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-slate-950"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {ev.title}
                      </span>
                      <p className="truncate text-slate-600 dark:text-slate-400">
                        {ev.subtitle}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                      {formatItalianDateTime(ev.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      <section className="space-y-2.5 lg:col-span-8">
        <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {totalCount === 0
            ? "Feed Preferiti"
            : loading
              ? "Caricamento partite..."
              : `Partite dei tuoi preferiti (${matches.length})`}
        </h2>
        {totalCount === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Le partite delle tue squadre e gironi preferiti appariranno qui in
            ordine cronologico.
          </div>
        ) : (
          <div className="space-y-2">
            {matches.map((m) => (
              <MatchCard key={m.id} match={m} showDate />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
