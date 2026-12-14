"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { MatchDto } from "@/lib/types";
import { MatchCard } from "./MatchCard";
import { OrgBadge } from "./OrgBadge";

export function FavoritesSection() {
  const { favorites, hydrated, totalCount } = useFavorites();
  const [matches, setMatches] = useState<MatchDto[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hydrated || totalCount === 0) {
      setMatches([]);
      return;
    }
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ limit: "4" });
    if (favorites.teams.length > 0) {
      params.set("teamIds", favorites.teams.map((t) => t.id).join(","));
    }
    if (favorites.groups.length > 0) {
      params.set("groupIds", favorites.groups.map((g) => g.id).join(","));
    }
    fetch(`/api/matches?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (active && Array.isArray(data.matches)) {
          setMatches(data.matches);
        }
      })
      .catch(() => {
        if (active) setMatches([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hydrated, totalCount, favorites]);

  if (!hydrated) return null;

  if (totalCount === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-orange-300 bg-orange-50/70 p-3 dark:border-orange-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white">
              <Star className="h-4 w-4 fill-white" />
            </span>
            <div>
              <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                I tuoi Preferiti in primo piano
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Tocca la stellina su squadre o gironi per avere partite e feed
                .ics sempre in cima.
              </p>
            </div>
          </div>
          <Link
            href="/gironi"
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
          >
            Esplora
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2.5 rounded-2xl border border-orange-200 bg-orange-50/50 p-3 dark:border-orange-900/70 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 fill-orange-500 text-orange-500" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-slate-100">
            I tuoi Preferiti
          </h2>
        </div>
        <Link
          href="/preferiti"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
        >
          <span>Gestisci ({totalCount})</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {favorites.groups.map((g) => (
          <Link
            key={`g-${g.id}`}
            href={`/gironi/${g.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <OrgBadge code={g.orgCode} />
            <span>{g.name}</span>
          </Link>
        ))}
        {favorites.teams.map((t) => (
          <Link
            key={`t-${t.id}`}
            href={`/squadre/${t.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-orange-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <Star className="h-3 w-3 fill-orange-500 text-orange-500" />
            <span>{t.name}</span>
          </Link>
        ))}
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Aggiornamento partite preferite...
        </p>
      ) : matches.length > 0 ? (
        <div className="space-y-2 pt-0.5">
          {matches.map((m) => (
            <MatchCard key={`fav-${m.id}`} match={m} showDate />
          ))}
        </div>
      ) : null}
    </section>
  );
}
