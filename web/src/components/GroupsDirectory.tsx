"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, Star, X } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import {
  classifyCategoryBucket,
  formatCleanCompetitionTitle,
  getCategoryBucketLabel,
  getCompetitionSortRank,
  getRegionForTerritory,
} from "@/lib/geo";
import type { GroupSummaryDto, SavedSearchFilters } from "@/lib/types";
import {
  countActiveDrawerFilters,
  DEFAULT_FILTERS,
  FilterDrawer,
} from "./FilterDrawer";
import { GenderBadge, OrgBadge } from "./OrgBadge";

export function GroupsDirectory({
  initialGroups,
}: {
  initialGroups: GroupSummaryDto[];
}) {
  const { isGroupFavorite, toggleGroup } = useFavorites();
  const [filters, setFilters] = useState<SavedSearchFilters>(DEFAULT_FILTERS);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeFilterCount = countActiveDrawerFilters(filters, "groups");

  const filteredAndSorted = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const orgSet = new Set(filters.orgs.map((o) => o.toUpperCase()));
    const catSet = new Set(filters.categories);
    const regionSet = new Set(filters.regions.map((r) => r.toLowerCase()));
    const terrSet = new Set(filters.territories.map((t) => t.toLowerCase()));

    const list = initialGroups.filter((g) => {
      if (orgSet.size > 0 && !orgSet.has(g.organizationCode.toUpperCase())) {
        return false;
      }
      if (filters.gender && g.gender.toUpperCase() !== filters.gender.toUpperCase()) {
        return false;
      }
      if (catSet.size > 0) {
        const bucket = classifyCategoryBucket(g.category, g.organizationCode);
        if (!catSet.has(bucket) && !catSet.has(g.category)) return false;
      }
      if (regionSet.size > 0) {
        const reg = getRegionForTerritory(g.territory).toLowerCase();
        if (!regionSet.has(reg)) return false;
      }
      if (terrSet.size > 0 && !terrSet.has(g.territory.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = `${g.name} ${g.competitionName} ${g.category} ${g.territory} ${g.organizationCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      // 1. Gironi nei Preferiti sempre in cima
      const favA = isGroupFavorite(a.id) ? 0 : 1;
      const favB = isGroupFavorite(b.id) ? 0 : 1;
      if (favA !== favB) return favA - favB;

      // 2. Nazionali / Senior prima delle giovanili
      const rankA = getCompetitionSortRank(a.organizationCode, a.category, a.competitionName);
      const rankB = getCompetitionSortRank(b.organizationCode, b.category, b.competitionName);
      if (rankA !== rankB) return rankA - rankB;

      // 3. Ordine alfabetico pulito
      const titleCmp = a.competitionName.localeCompare(b.competitionName, "it");
      if (titleCmp !== 0) return titleCmp;
      const terrCmp = a.territory.localeCompare(b.territory, "it");
      if (terrCmp !== 0) return terrCmp;
      return a.name.localeCompare(b.name, "it");
    });
  }, [initialGroups, filters, isGroupFavorite]);

  // Chip filtri attivi deduplicati
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    const seen = new Set<string>();
    const push = (key: string, label: string, onRemove: () => void) => {
      const norm = label.trim().toLowerCase();
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      chips.push({ key, label, onRemove });
    };

    for (const o of filters.orgs) {
      push(`org-${o}`, o === "LEGAVOLLEY" ? "Lega Volley" : o, () =>
        setFilters((f) => ({ ...f, orgs: f.orgs.filter((x) => x !== o) }))
      );
    }
    if (filters.gender) {
      const label =
        filters.gender === "M"
          ? "Maschile"
          : filters.gender === "F"
            ? "Femminile"
            : "Misto";
      push(`gender-${filters.gender}`, label, () =>
        setFilters((f) => ({ ...f, gender: "" }))
      );
    }
    for (const c of filters.categories) {
      push(`cat-${c}`, getCategoryBucketLabel(c), () =>
        setFilters((f) => ({
          ...f,
          categories: f.categories.filter((x) => x !== c),
        }))
      );
    }
    for (const r of filters.regions) {
      push(`reg-${r}`, r, () =>
        setFilters((f) => ({ ...f, regions: f.regions.filter((x) => x !== r) }))
      );
    }
    for (const t of filters.territories) {
      push(`terr-${t}`, t, () =>
        setFilters((f) => ({
          ...f,
          territories: f.territories.filter((x) => x !== t),
        }))
      );
    }
    return chips;
  }, [filters]);

  const resetAll = () => setFilters(DEFAULT_FILTERS);

  return (
    <div className="space-y-5">
      {/* Header Unificato identico a Partite: Ricerca arrotondata + Pulsante Filtri */}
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
              placeholder="Cerca campionato, girone, categoria o comitato..."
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
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Classifiche · {filteredAndSorted.length.toLocaleString("it-IT")} gironi
          </h1>

          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-bold text-slate-400 hover:text-white hover:underline"
            >
              Azzera filtri
            </button>
          )}
        </div>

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
          </div>
        )}
      </section>

      {/* Griglia Card Classifiche Pulite (tutta la card cliccabile, ☆ in alto a destra, niente freccia →) */}
      {filteredAndSorted.length === 0 ? (
        <div className="rounded-2xl border border-[#1f2937] bg-[#111827] px-6 py-12 text-center">
          <p className="text-sm font-extrabold text-[#f9fafb]">
            Nessuna classifica trovata con questi filtri
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Prova a rimuovere un filtro o cercare un altro comitato.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="mt-4 inline-flex items-center rounded-full bg-[#3b82f6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#2563eb]"
          >
            Mostra tutte le classifiche
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredAndSorted.slice(0, 150).map((g) => {
            const fav = isGroupFavorite(g.id);
            const { title, subtitle } = formatCleanCompetitionTitle(
              g.competitionName,
              g.category,
              g.name
            );
            const metaLine = [
              subtitle,
              `${g.teamsCount} squadre`,
              `${g.matchesCount} gare`,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <Link
                key={g.id}
                href={`/gironi/${g.id}`}
                className={`group flex flex-col justify-between gap-2.5 rounded-2xl border bg-[#111827] p-4 transition-all ${
                  fav
                    ? "border-[#f59e0b]/55 ring-1 ring-[#f59e0b]/15 hover:border-[#f59e0b]"
                    : "border-[#1f2937] hover:border-[#3b82f6]/60"
                }`}
              >
                {/* Top row: Badge Circuito + Genere + Territorio a sinistra, ☆ a destra */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <OrgBadge code={g.organizationCode} />
                    <GenderBadge gender={g.gender} />
                    <span className="truncate text-[11px] font-semibold text-slate-400">
                      {g.territory}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleGroup({
                        id: g.id,
                        name: g.name,
                        competitionName: title,
                        orgCode: g.organizationCode,
                      });
                    }}
                    aria-label={
                      fav
                        ? `Rimuovi ${title} dai preferiti`
                        : `Aggiungi ${title} ai preferiti`
                    }
                    className={`shrink-0 rounded-lg p-1 transition-colors ${
                      fav
                        ? "text-[#f59e0b]"
                        : "text-slate-500 hover:bg-[#1f2937] hover:text-[#fbbf24]"
                    }`}
                  >
                    <Star className={`h-4 w-4 ${fav ? "fill-[#f59e0b]" : ""}`} />
                  </button>
                </div>

                {/* Titolo pulito + Sottotitolo neutro (senza stile blu finto-link né ripetizioni) */}
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-[#f9fafb] transition-colors group-hover:text-[#60a5fa]">
                    {title}
                  </h2>
                  <p className="mt-1 truncate text-xs text-slate-400">
                    {metaLine}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {filteredAndSorted.length > 150 && (
        <p className="text-center text-xs text-slate-400">
          Mostrate le prime 150 di {filteredAndSorted.length} classifiche. Usa la ricerca o i filtri per restringere i risultati.
        </p>
      )}

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        value={filters}
        onApply={(next) => setFilters(next)}
        scope="groups"
      />
    </div>
  );
}
