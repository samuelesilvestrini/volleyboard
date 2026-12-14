"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Filter,
  Search,
  X,
} from "lucide-react";
import { formatItalianDate } from "@/lib/links";
import type {
  GroupSummaryDto,
  MatchCountsDto,
  MatchDto,
  MatchFilterOptionsDto,
} from "@/lib/types";
import { FavoritesSection } from "./FavoritesSection";
import { LeftSidebar } from "./LeftSidebar";
import { MatchCard } from "./MatchCard";

function romeDayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function groupMatchesByDateOrRound(
  matches: MatchDto[]
): { key: string; label: string; items: MatchDto[] }[] {
  const map = new Map<string, { key: string; label: string; items: MatchDto[] }>();
  for (const m of matches) {
    let key: string;
    let label: string;

    if (m.isBye) {
      key = `bye-${m.roundLabel || "rip"}`;
      label = m.roundLabel ? `Turni di riposo · ${m.roundLabel}` : "Turni di riposo";
    } else if (!m.matchDate) {
      key = `tbd-${m.roundLabel || "tbd"}`;
      label = m.roundLabel ? `Data da definire · ${m.roundLabel}` : "Data da definire (TBD)";
    } else {
      const dayKey = romeDayKey(m.matchDate);
      const formatted = formatItalianDate(m.matchDate);
      key = `day-${dayKey}`;
      label = m.roundLabel ? `${formatted} · ${m.roundLabel}` : formatted;
    }

    const bucket = map.get(key);
    if (bucket) {
      bucket.items.push(m);
    } else {
      map.set(key, { key, label, items: [m] });
    }
  }
  return Array.from(map.values());
}

const SELECT_CLASSES =
  "rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-500";
const OPTION_CLASSES =
  "bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100";

export function HomeDashboard({
  initialMatches,
  initialTotal,
  initialCounts,
  filterOptions,
  initialGroups,
}: {
  initialMatches: MatchDto[];
  initialTotal: number;
  initialCounts: MatchCountsDto;
  filterOptions: MatchFilterOptionsDto;
  initialGroups: GroupSummaryDto[];
}) {
  const [matches, setMatches] = useState<MatchDto[]>(initialMatches);
  const [total, setTotal] = useState<number>(initialTotal);
  const [counts, setCounts] = useState<MatchCountsDto>(initialCounts);
  const [loading, setLoading] = useState(false);

  const [query, setQuery] = useState("");
  const [org, setOrg] = useState("");
  const [gender, setGender] = useState("");
  const [territory, setTerritory] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("all");
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (org) params.set("org", org);
      if (gender) params.set("gender", gender);
      if (territory) params.set("territory", territory);
      if (category) params.set("category", category);
      if (status && status !== "all") params.set("status", status);

      fetch(`/api/matches?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data.matches)) {
            setMatches(data.matches);
            setTotal(
              typeof data.total === "number" ? data.total : data.matches.length
            );
            if (data.counts) {
              setCounts(data.counts);
            }
          }
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, org, gender, territory, category, status]);

  const groupedMatches = useMemo(
    () => groupMatchesByDateOrRound(matches),
    [matches]
  );

  const activeFiltersCount = [org, gender, territory, org ? category : ""].filter(
    Boolean
  ).length;

  const availableCategories = org
    ? (filterOptions.categoriesByOrg[org] ?? [])
    : [];

  const handleOrgChange = (nextOrg: string) => {
    setOrg(nextOrg);
    setCategory("");
  };

  const statusLabels: Record<string, string> = {
    today: "Oggi",
    upcoming: "In programma",
    recent: "Risultati",
    postponed_tbd: "Rinvii / TBD",
  };

  const resetFilters = () => {
    setQuery("");
    setOrg("");
    setGender("");
    setTerritory("");
    setCategory("");
    setStatus("all");
  };

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Sidebar Sinistra fissa w-72 su desktop */}
      <LeftSidebar
        groups={initialGroups}
        selectedOrg={org}
        onSelectOrg={handleOrgChange}
      />

      {/* Area Principale ampia */}
      <div className="min-w-0 flex-1 space-y-4">
        <div className="lg:hidden">
          <FavoritesSection />
        </div>

        {/* 4 Box Contatori cliccabili come filtri attivi */}
        <section
          aria-label="Filtri rapidi per stato"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          <button
            type="button"
            onClick={() => setStatus(status === "today" ? "all" : "today")}
            aria-pressed={status === "today"}
            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
              status === "today"
                ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:ring-blue-500"
                : "border-slate-200 bg-white hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600"
            }`}
          >
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Oggi
              </span>
              <span className="text-base font-extrabold leading-tight tabular-nums text-slate-900 dark:text-slate-100">
                {counts.today}
              </span>
            </div>
            <CalendarDays className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
          </button>

          <button
            type="button"
            onClick={() => setStatus(status === "upcoming" ? "all" : "upcoming")}
            aria-pressed={status === "upcoming"}
            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
              status === "upcoming"
                ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:ring-blue-500"
                : "border-slate-200 bg-white hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600"
            }`}
          >
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                In programma
              </span>
              <span className="text-base font-extrabold leading-tight tabular-nums text-slate-900 dark:text-slate-100">
                {counts.upcoming}
              </span>
            </div>
            <CalendarClock className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
          </button>

          <button
            type="button"
            onClick={() => setStatus(status === "recent" ? "all" : "recent")}
            aria-pressed={status === "recent"}
            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
              status === "recent"
                ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:ring-blue-500"
                : "border-slate-200 bg-white hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600"
            }`}
          >
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Risultati
              </span>
              <span className="text-base font-extrabold leading-tight tabular-nums text-slate-900 dark:text-slate-100">
                {counts.recent}
              </span>
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
          </button>

          <button
            type="button"
            onClick={() =>
              setStatus(status === "postponed_tbd" ? "all" : "postponed_tbd")
            }
            aria-pressed={status === "postponed_tbd"}
            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
              status === "postponed_tbd"
                ? "border-orange-500 bg-orange-50 ring-1 ring-orange-500 dark:border-orange-500 dark:bg-orange-950/50"
                : "border-slate-200 bg-white hover:border-orange-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-orange-500"
            }`}
          >
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Rinvii / TBD
              </span>
              <span className="text-base font-extrabold leading-tight tabular-nums text-orange-500">
                {counts.postponedTbd}
              </span>
            </div>
            <AlertCircle className="h-4 w-4 shrink-0 text-orange-500" />
          </button>
        </section>

        {/* Barra Ricerca + Filtri combinabili (senza riga pillole duplicate) */}
        <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca squadra, girone, palestra o ente..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Pulisci ricerca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowMoreFilters((prev) => !prev)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                showMoreFilters || activeFiltersCount > 0
                  ? "border-blue-700 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-400"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filtri</span>
              {activeFiltersCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-700 px-1 text-[10px] font-bold text-white dark:bg-blue-500">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          {(showMoreFilters || activeFiltersCount > 0) && (
            <div
              className={`grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800 ${
                org ? "sm:grid-cols-4" : "sm:grid-cols-3"
              }`}
            >
              <select
                aria-label="Filtra per ente"
                value={org}
                onChange={(e) => handleOrgChange(e.target.value)}
                className={SELECT_CLASSES}
              >
                <option value="" className={OPTION_CLASSES}>
                  Tutti gli enti
                </option>
                {filterOptions.organizations.map((o) => (
                  <option key={o.code} value={o.code} className={OPTION_CLASSES}>
                    {o.code === "LEGAVOLLEY" ? "Lega Volley" : o.code} — {o.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtra per genere"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className={SELECT_CLASSES}
              >
                <option value="" className={OPTION_CLASSES}>
                  Tutti i generi
                </option>
                <option value="M" className={OPTION_CLASSES}>
                  Maschile (M)
                </option>
                <option value="F" className={OPTION_CLASSES}>
                  Femminile (F)
                </option>
                <option value="MIXED" className={OPTION_CLASSES}>
                  Misto
                </option>
              </select>

              {org !== "" && (
                <select
                  aria-label="Filtra per categoria"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={SELECT_CLASSES}
                >
                  <option value="" className={OPTION_CLASSES}>
                    Tutte le categorie ({availableCategories.length})
                  </option>
                  {availableCategories.map((c) => (
                    <option key={c} value={c} className={OPTION_CLASSES}>
                      {c}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Filtra per territorio"
                value={territory}
                onChange={(e) => setTerritory(e.target.value)}
                className={SELECT_CLASSES}
              >
                <option value="" className={OPTION_CLASSES}>
                  Tutti i territori
                </option>
                {filterOptions.territories.map((t) => (
                  <option key={t} value={t} className={OPTION_CLASSES}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {/* Contatore + filtro attivo + Reset */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h1 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {loading
                ? "Aggiornamento..."
                : total > matches.length
                  ? `Mostrate ${matches.length} di ${total} partite`
                  : `${total} partite`}
              {org ? ` · ${org}` : ""}
            </h1>
            {status !== "all" && statusLabels[status] && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-400">
                {statusLabels[status]}
                <button
                  type="button"
                  onClick={() => setStatus("all")}
                  aria-label="Rimuovi filtro stato"
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
          {(activeFiltersCount > 0 || query || status !== "all") && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              Reimposta filtri
            </button>
          )}
        </div>

        {/* Lista partite raggruppate per Data / Giornata */}
        {groupedMatches.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Nessuna partita trovata con questi filtri
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Prova a rimuovere uno dei filtri o a cercare un&apos;altra squadra.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedMatches.map((section) => (
              <section key={section.key} className="space-y-2">
                <div className="flex items-center justify-between rounded-xl bg-slate-200/80 px-3 py-1.5 dark:bg-slate-800/80">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    {section.label}
                  </h2>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    {section.items.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {section.items.map((m) => (
                    <MatchCard key={m.id} match={m} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
