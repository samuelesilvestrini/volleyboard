"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { getCategoryBucketLabel } from "@/lib/geo";
import type {
  MatchCountsDto,
  MatchDto,
  MatchFilterOptionsDto,
  SavedSearchFilters,
} from "@/lib/types";
import {
  buildMatchSearchParams,
  countActiveDrawerFilters,
  DEFAULT_FILTERS,
  FilterDrawer,
  normalizeSavedFilters,
} from "./FilterDrawer";
import { MatchCard } from "./MatchCard";

function romeYmd(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function getMondayAndSundayLabel(ymd: string): { key: string; label: string } {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dow = (dt.getUTCDay() + 6) % 7;
  const mon = new Date(dt.getTime() - dow * 86400_000);
  const sun = new Date(mon.getTime() + 6 * 86400_000);

  const key = mon.toISOString().slice(0, 10);
  const fmtMonth = (date: Date) =>
    new Intl.DateTimeFormat("it-IT", { month: "short", timeZone: "UTC" })
      .format(date)
      .replace(".", "")
      .toUpperCase();

  const monDay = String(mon.getUTCDate()).padStart(2, "0");
  const sunDay = String(sun.getUTCDate()).padStart(2, "0");
  const monMonth = fmtMonth(mon);
  const sunMonth = fmtMonth(sun);
  const year = sun.getUTCFullYear();

  const label =
    monMonth === sunMonth
      ? `${monDay} - ${sunDay} ${sunMonth} ${year}`
      : `${monDay} ${monMonth} - ${sunDay} ${sunMonth} ${year}`;

  return { key, label };
}

function groupMatchesByWeek(
  matches: MatchDto[]
): { key: string; label: string; items: MatchDto[] }[] {
  const map = new Map<string, { key: string; label: string; items: MatchDto[] }>();
  for (const m of matches) {
    let key: string;
    let label: string;
    if (!m.matchDate) {
      key = "tbd";
      label = "DATA DA DEFINIRE";
    } else {
      const ymd = romeYmd(m.matchDate);
      const wk = getMondayAndSundayLabel(ymd);
      key = `wk-${wk.key}`;
      label = wk.label;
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

export function HomeDashboard({
  initialMatches,
  initialTotal,
  initialCounts,
}: {
  initialMatches: MatchDto[];
  initialTotal: number;
  initialCounts: MatchCountsDto;
  filterOptions?: MatchFilterOptionsDto;
}) {
  const {
    favorites,
    totalCount: favoritesTotal,
    savedSearches,
    saveSearch,
    deleteSavedSearch,
    hydrated,
  } = useFavorites();

  const [matches, setMatches] = useState<MatchDto[]>(initialMatches);
  const [total, setTotal] = useState<number>(initialTotal);
  const [counts, setCounts] = useState<MatchCountsDto>(initialCounts);
  const [loading, setLoading] = useState(false);

  const [filters, setFilters] = useState<SavedSearchFilters>(DEFAULT_FILTERS);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Applica una ricerca salvata se arrivati da /preferiti?saved=<id>
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const savedId = new URLSearchParams(window.location.search).get("saved");
    if (!savedId) return;
    const found = savedSearches.find((s) => s.id === savedId);
    if (found) {
      setOnlyFavorites(false);
      setFilters(normalizeSavedFilters(found.filters));
    }
  }, [hydrated, savedSearches]);

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const favTeamIds = onlyFavorites ? favorites.teams.map((t) => t.id) : [];
      const favGroupIds = onlyFavorites ? favorites.groups.map((g) => g.id) : [];

      const params = buildMatchSearchParams(filters, {
        teamIds: favTeamIds.length > 0 ? favTeamIds : undefined,
        groupIds: favGroupIds.length > 0 ? favGroupIds : undefined,
        limit: 120,
      });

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
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, onlyFavorites, favorites]);

  useEffect(() => {
    if (favoritesTotal === 0 && onlyFavorites) {
      setOnlyFavorites(false);
    }
  }, [favoritesTotal, onlyFavorites]);

  const groupedWeeks = useMemo(() => groupMatchesByWeek(matches), [matches]);
  const activeFilterCount = countActiveDrawerFilters(filters, "matches");
  const hasAnyActiveFilter =
    activeFilterCount > 0 || Boolean(filters.q.trim()) || onlyFavorites;

  // Chip filtri attivi deduplicati per etichetta (mai due badge uguali es. due "Misto")
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    const seenLabels = new Set<string>();
    const pushChip = (key: string, label: string, onRemove: () => void) => {
      const norm = label.trim().toLowerCase();
      if (!norm || seenLabels.has(norm)) return;
      seenLabels.add(norm);
      chips.push({ key, label, onRemove });
    };

    if (filters.period !== "all") {
      const label =
        filters.period === "this_week"
          ? "Questa settimana"
          : filters.period === "next_week"
            ? "Prossima settimana"
            : `${filters.dateFrom || "..."} → ${filters.dateTo || "..."}`;
      pushChip("period", label, () =>
        setFilters((f) => ({ ...f, period: "all", dateFrom: "", dateTo: "" }))
      );
    }
    for (const o of filters.orgs) {
      pushChip(`org-${o}`, o === "LEGAVOLLEY" ? "Lega Volley" : o, () =>
        setFilters((f) => ({ ...f, orgs: f.orgs.filter((x) => x !== o) }))
      );
    }
    if (filters.gender) {
      const gLabel =
        filters.gender === "M"
          ? "Maschile"
          : filters.gender === "F"
            ? "Femminile"
            : "Misto";
      pushChip(`gender-${filters.gender}`, gLabel, () =>
        setFilters((f) => ({ ...f, gender: "" }))
      );
    }
    for (const c of filters.categories) {
      pushChip(`cat-${c}`, getCategoryBucketLabel(c), () =>
        setFilters((f) => ({
          ...f,
          categories: f.categories.filter((x) => x !== c),
        }))
      );
    }
    for (const r of filters.regions) {
      pushChip(`reg-${r}`, r, () =>
        setFilters((f) => ({ ...f, regions: f.regions.filter((x) => x !== r) }))
      );
    }
    for (const t of filters.territories) {
      pushChip(`terr-${t}`, t, () =>
        setFilters((f) => ({
          ...f,
          territories: f.territories.filter((x) => x !== t),
        }))
      );
    }
    for (const ct of filters.cities) {
      pushChip(`city-${ct}`, ct, () =>
        setFilters((f) => ({ ...f, cities: f.cities.filter((x) => x !== ct) }))
      );
    }
    return chips;
  }, [filters]);

  const resetAll = () => {
    setFilters(DEFAULT_FILTERS);
    setOnlyFavorites(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Unificato: Ricerca arrotondata + Filtri + Mappa */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.q}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, q: e.target.value }))
              }
              placeholder="Cerca squadra, palestra, città o girone..."
              className="w-full rounded-full border border-[#1f2937] bg-[#111827] py-3 pl-11 pr-9 text-sm font-medium text-[#f9fafb] placeholder:text-slate-500 transition-colors focus:border-[#3b82f6] focus:bg-[#111827] focus:outline-none"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, q: "" }))}
                aria-label="Pulisci ricerca"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-3 text-xs font-extrabold transition-all ${
              activeFilterCount > 0
                ? "border-[#3b82f6] bg-[#3b82f6] text-white shadow-md shadow-[#3b82f6]/25 hover:bg-[#2563eb]"
                : "border-[#1f2937] bg-[#111827] text-[#f9fafb] hover:border-[#3b82f6]/70"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filtri</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[10px] font-black text-[#090d16]">
                {activeFilterCount}
              </span>
            )}
          </button>

          <Link
            href="/mappa"
            aria-label="Apri mappa palestre"
            title="Mappa palestre"
            className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-[#1f2937] bg-[#111827] text-[#60a5fa] transition-colors hover:border-[#3b82f6] hover:bg-[#3b82f6]/15 hover:text-white"
          >
            <MapPin className="h-5 w-5" />
          </Link>
        </div>

        {/* Controlli rapidi: Prossime | Giocate + Preferiti (nessun contatore duplicato!) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-[#1f2937] bg-[#111827] p-0.5">
              <button
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, status: "upcoming" }))
                }
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  filters.status === "upcoming"
                    ? "bg-[#3b82f6] text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Prossime ({counts.upcoming.toLocaleString("it-IT")})
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, status: "recent" }))
                }
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  filters.status === "recent"
                    ? "bg-[#3b82f6] text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Giocate ({counts.recent.toLocaleString("it-IT")})
              </button>
            </div>

            {hydrated && favoritesTotal > 0 && (
              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition-all ${
                  onlyFavorites
                    ? "border-[#f59e0b] bg-[#f59e0b] text-[#090d16]"
                    : "border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[#fbbf24] hover:border-[#f59e0b]"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    onlyFavorites ? "fill-[#090d16]" : "fill-[#f59e0b]/30"
                  }`}
                />
                <span>Solo Preferiti</span>
              </button>
            )}
          </div>

          {loading ? (
            <span className="text-xs font-semibold text-slate-400">
              Aggiornamento...
            </span>
          ) : total > matches.length ? (
            <span className="text-xs font-semibold tabular-nums text-slate-400">
              Mostrate {matches.length} di {total.toLocaleString("it-IT")} gare
            </span>
          ) : null}
        </div>

        {/* Chip filtri attivi (deduplicati) */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1 rounded-full border border-[#3b82f6]/40 bg-[#3b82f6]/15 px-2.5 py-1 text-[11px] font-bold text-[#60a5fa] hover:bg-[#3b82f6]/25"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAll}
              className="ml-1 text-[11px] font-bold text-slate-400 hover:text-white hover:underline"
            >
              Azzera tutto
            </button>
          </div>
        )}

        {/* Ricerche salvate */}
        {hydrated && savedSearches.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 vb-scroll">
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              <Bookmark className="h-3 w-3 text-[#f59e0b]" />
              Salvate:
            </span>
            {savedSearches.map((item) => (
              <div
                key={item.id}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#1f2937] bg-[#111827] py-1 pl-3 pr-1.5 text-[11px] font-semibold text-slate-200"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOnlyFavorites(false);
                    setFilters(normalizeSavedFilters(item.filters));
                  }}
                  className="hover:text-[#60a5fa]"
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteSavedSearch(item.id)}
                  aria-label={`Elimina ricerca ${item.name}`}
                  className="rounded-full p-0.5 text-slate-500 hover:bg-[#1f2937] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Lista Partite in Griglia Responsive 1 / 2 / 3 colonne */}
      {groupedWeeks.length === 0 ? (
        <div className="rounded-2xl border border-[#1f2937] bg-[#111827] px-6 py-12 text-center">
          <p className="text-sm font-extrabold text-[#f9fafb]">
            Nessuna partita trovata con questi filtri
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Prova ad allargare il periodo, cambiare genere o rimuovere un filtro geografico.
          </p>
          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={resetAll}
              className="mt-4 inline-flex items-center rounded-full bg-[#3b82f6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2563eb]"
            >
              Mostra tutte le prossime partite
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedWeeks.map((week) => (
            <section key={week.key} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-[#3b82f6] px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-sm shadow-[#3b82f6]/25">
                  {week.label}
                </span>
                <span className="text-xs font-bold tabular-nums text-slate-400">
                  {week.items.length}{" "}
                  {week.items.length === 1 ? "gara" : "gare"}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {week.items.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Drawer Filtri Unificato con Drill-Down Luogo */}
      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        value={filters}
        onApply={(next) => setFilters(next)}
        onSaveSearch={(name, next) => saveSearch(name, next)}
        scope="matches"
        teamIds={onlyFavorites ? favorites.teams.map((t) => t.id) : undefined}
      />
    </div>
  );
}
