"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Navigation, Search, Trophy, Users } from "lucide-react";
import { buildVenueNavUrls } from "@/lib/links";
import type { SearchResultDto } from "@/lib/types";
import { GenderBadge, OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

export function SearchView() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResultDto | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResult(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then((res) => res.json())
        .then((data) => setResult(data))
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="mb-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
          Ricerca globale
        </h1>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Squadra, palestra, girone, città o ente..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
          />
        </div>
      </section>

      {!query.trim() ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Digita almeno un carattere per cercare tra squadre, gironi, palestre ed
          enti (es.{" "}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Modena
          </span>
          ,{" "}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Barozzi
          </span>
          ,{" "}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Madonnina
          </span>
          ).
        </div>
      ) : loading && !result ? (
        <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
          Ricerca in corso...
        </p>
      ) : result ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {result.teams.length > 0 && (
            <section className="space-y-2">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Users className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                <span>Squadre ({result.teams.length})</span>
              </h2>
              <div className="space-y-1.5">
                {result.teams.map((t) => (
                  <Link
                    key={t.id}
                    href={`/squadre/${t.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamAvatar name={t.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {t.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {t.competitionName}
                          {t.groupName ? ` · ${t.groupName}` : ""}
                        </p>
                      </div>
                    </div>
                    <OrgBadge code={t.organizationCode} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {result.groups.length > 0 && (
            <section className="space-y-2">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Trophy className="h-3.5 w-3.5 text-orange-500" />
                <span>Gironi ({result.groups.length})</span>
              </h2>
              <div className="space-y-1.5">
                {result.groups.map((g) => (
                  <Link
                    key={g.id}
                    href={`/gironi/${g.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {g.competitionName} — {g.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {g.territory} · {g.teamsCount} squadre
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <OrgBadge code={g.organizationCode} />
                      <GenderBadge gender={g.gender} />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {result.venues.length > 0 && (
            <section className="space-y-2 lg:col-span-2">
              <h2 className="flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5 text-orange-500" />
                <span>Palestre ({result.venues.length})</span>
              </h2>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {result.venues.map((v) => {
                  const nav = buildVenueNavUrls(v);
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {v.name}
                      </p>
                      {(v.address || v.city) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {[v.address, v.city, v.province]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <a
                          href={nav.googleMaps}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-blue-600"
                        >
                          <Navigation className="h-3 w-3" />
                          Google Maps
                        </a>
                        <a
                          href={nav.appleMaps}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          Apple Maps
                        </a>
                        <a
                          href={nav.waze}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          Waze
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {result.teams.length === 0 &&
            result.groups.length === 0 &&
            result.venues.length === 0 &&
            result.organizations.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                Nessun risultato per &ldquo;{result.query}&rdquo;.
              </div>
            )}
        </div>
      ) : null}
    </div>
  );
}
