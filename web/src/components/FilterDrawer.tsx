"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronRight,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { getCategoryBucketLabel } from "@/lib/geo";
import type {
  FacetOptionDto,
  FilterFacetsResponseDto,
  SavedSearchFilters,
} from "@/lib/types";

export const DEFAULT_FILTERS: SavedSearchFilters = {
  status: "upcoming",
  period: "all",
  dateFrom: "",
  dateTo: "",
  orgs: [],
  gender: "",
  categories: [],
  regions: [],
  territories: [],
  cities: [],
  q: "",
};

const PERIODS: { value: SavedSearchFilters["period"]; label: string }[] = [
  { value: "all", label: "Tutte" },
  { value: "this_week", label: "Questa settimana" },
  { value: "next_week", label: "Prossima settimana" },
  { value: "custom", label: "Date personalizzate" },
];

type GeoLevel = "regions" | "territories" | "cities";

export function normalizeSavedFilters(
  raw: Partial<SavedSearchFilters> | null | undefined
): SavedSearchFilters {
  return {
    status: raw?.status === "recent" || raw?.status === "all" ? raw.status : "upcoming",
    period:
      raw?.period === "this_week" ||
      raw?.period === "next_week" ||
      raw?.period === "custom"
        ? raw.period
        : "all",
    dateFrom: typeof raw?.dateFrom === "string" ? raw.dateFrom : "",
    dateTo: typeof raw?.dateTo === "string" ? raw.dateTo : "",
    orgs: Array.isArray(raw?.orgs) ? raw.orgs : [],
    gender: typeof raw?.gender === "string" ? raw.gender : "",
    categories: Array.isArray(raw?.categories)
      ? raw.categories.filter((c) => c !== "__misto__")
      : [],
    regions: Array.isArray(raw?.regions) ? raw.regions : [],
    territories: Array.isArray(raw?.territories) ? raw.territories : [],
    cities: Array.isArray(raw?.cities) ? raw.cities : [],
    q: typeof raw?.q === "string" ? raw.q : "",
  };
}

export function buildMatchSearchParams(
  filters: SavedSearchFilters,
  extra?: { teamIds?: number[]; groupIds?: number[]; limit?: number; scope?: "matches" | "groups" }
): URLSearchParams {
  const params = new URLSearchParams();
  if (extra?.scope) params.set("scope", extra.scope);
  if (filters.status) params.set("status", filters.status);
  if (filters.period && filters.period !== "all") {
    params.set("period", filters.period);
    if (filters.period === "custom") {
      if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
      if (filters.dateTo) params.set("dateTo", filters.dateTo);
    }
  }
  if (filters.orgs.length > 0) params.set("orgs", filters.orgs.join(","));
  if (filters.gender) params.set("gender", filters.gender);
  if (filters.categories.length > 0) {
    params.set("categories", filters.categories.join(","));
  }
  if (filters.regions.length > 0) {
    params.set("regions", filters.regions.join(","));
  }
  if (filters.territories.length > 0) {
    params.set("territories", filters.territories.join(","));
  }
  if (filters.cities.length > 0) {
    params.set("cities", filters.cities.join(","));
  }
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (extra?.teamIds && extra.teamIds.length > 0) {
    params.set("teamIds", extra.teamIds.join(","));
  }
  if (extra?.groupIds && extra.groupIds.length > 0) {
    params.set("groupIds", extra.groupIds.join(","));
  }
  if (extra?.limit) params.set("limit", String(extra.limit));
  return params;
}

export function countActiveDrawerFilters(
  filters: SavedSearchFilters,
  scope: "matches" | "groups" = "matches"
): number {
  let n = 0;
  if (scope === "matches" && filters.status !== "upcoming") n++;
  if (scope === "matches" && filters.period !== "all") n++;
  n += filters.orgs.length;
  if (filters.gender) n++;
  n += filters.categories.length;
  n += filters.regions.length;
  n += filters.territories.length;
  n += filters.cities.length;
  return n;
}

export function buildAutoSearchName(filters: SavedSearchFilters): string {
  const parts: string[] = [];
  if (filters.orgs.length > 0) {
    parts.push(
      filters.orgs.map((o) => (o === "LEGAVOLLEY" ? "Lega" : o)).join("+")
    );
  }
  if (filters.territories.length > 0) {
    parts.push(filters.territories.slice(0, 2).join(", "));
  } else if (filters.regions.length > 0) {
    parts.push(filters.regions.slice(0, 2).join(", "));
  }
  if (filters.categories.length > 0) {
    parts.push(getCategoryBucketLabel(filters.categories[0]));
  }
  if (filters.gender) {
    parts.push(
      filters.gender === "M"
        ? "Maschile"
        : filters.gender === "F"
          ? "Femminile"
          : "Misto"
    );
  }
  if (filters.q.trim()) {
    parts.push(`"${filters.q.trim()}"`);
  }
  if (parts.length === 0) {
    return filters.status === "recent" ? "Risultati recenti" : "Prossime gare";
  }
  return parts.join(" · ");
}

const ORG_DOT: Record<string, string> = {
  CSI: "bg-[#f59e0b]",
  FIPAV: "bg-[#3b82f6]",
  LEGAVOLLEY: "bg-indigo-400",
};

const GENDER_ACCENT: Record<string, string> = {
  M: "border-sky-400/50 bg-sky-500/20 text-sky-200",
  F: "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200",
  MIXED: "border-violet-400/50 bg-violet-500/20 text-violet-200",
};

export function FilterDrawer({
  open,
  onClose,
  value,
  onApply,
  onSaveSearch,
  scope = "matches",
  teamIds,
}: {
  open: boolean;
  onClose: () => void;
  value: SavedSearchFilters;
  onApply: (next: SavedSearchFilters) => void;
  onSaveSearch?: (name: string, next: SavedSearchFilters) => void;
  scope?: "matches" | "groups";
  teamIds?: number[];
}) {
  const [draft, setDraft] = useState<SavedSearchFilters>(value);
  const [facets, setFacets] = useState<FilterFacetsResponseDto | null>(null);
  const [loadingFacets, setLoadingFacets] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sub-vista drill-down Luogo
  const [geoView, setGeoView] = useState<GeoLevel | null>(null);
  const [geoSearch, setGeoSearch] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(normalizeSavedFilters(value));
      setSavedNotice(false);
      setGeoView(null);
      setGeoSearch("");
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (geoView) {
          setGeoView(null);
          setGeoSearch("");
        } else {
          onClose();
        }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, geoView, onClose]);

  // Calcolo live di tutti i conteggi dipendenti via /api/facets
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoadingFacets(true);
      const params = buildMatchSearchParams(draft, {
        scope,
        teamIds: teamIds && teamIds.length > 0 ? teamIds : undefined,
      });
      fetch(`/api/facets?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data: FilterFacetsResponseDto) => {
          if (typeof data.total === "number") {
            setFacets(data);
          }
        })
        .catch(() => undefined)
        .finally(() => setLoadingFacets(false));
    }, 110);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, draft, scope, teamIds]);

  // Selezionando "Misto", rimuove automaticamente circuiti/categorie incompatibili (Lega Volley, Serie A/B/Divisioni)
  const handleSelectGender = (nextGender: string) => {
    setDraft((prev) => {
      if (nextGender === "MIXED") {
        const incompatibleCats = new Set([
          "SuperLega",
          "Serie A2",
          "Serie A3",
          "__serie_b__",
          "__divisioni__",
        ]);
        return {
          ...prev,
          gender: nextGender,
          orgs: prev.orgs.filter((o) => o !== "LEGAVOLLEY"),
          categories: prev.categories.filter((c) => !incompatibleCats.has(c)),
        };
      }
      return { ...prev, gender: nextGender };
    });
  };

  const toggleItem = (list: string[], item: string): string[] =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  const geoOptions: FacetOptionDto[] = useMemo(() => {
    if (!geoView || !facets) return [];
    const source =
      geoView === "regions"
        ? facets.regions
        : geoView === "territories"
          ? facets.territories
          : facets.cities;
    const q = geoSearch.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.region && opt.region.toLowerCase().includes(q)) ||
        (opt.territory && opt.territory.toLowerCase().includes(q))
    );
  }, [geoView, facets, geoSearch]);

  if (!open) return null;

  const visibleOrgs = (facets?.orgs ?? []).filter((o) => {
    if (draft.gender === "MIXED" && o.value === "LEGAVOLLEY") return false;
    return o.count > 0;
  });

  const visibleCategories = (facets?.categories ?? []).filter((c) => {
    if (
      draft.gender === "MIXED" &&
      ["SuperLega", "Serie A2", "Serie A3", "__serie_b__", "__divisioni__"].includes(
        c.value
      )
    ) {
      return false;
    }
    if (
      draft.orgs.length > 0 &&
      c.orgCode &&
      c.orgCode !== "ALL" &&
      !draft.orgs.includes(c.orgCode)
    ) {
      return false;
    }
    return c.count > 0;
  });

  const visibleGenders = (facets?.genders ?? []).filter((g) => g.count > 0);

  const handleReset = () => {
    setDraft({ ...DEFAULT_FILTERS, q: draft.q });
  };

  const handleSave = () => {
    if (!onSaveSearch) return;
    onSaveSearch(buildAutoSearchName(draft), draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const geoTitle =
    geoView === "regions"
      ? "Regione"
      : geoView === "territories"
        ? "Provincia / Comitato"
        : "Città";

  const selectedGeoList =
    geoView === "regions"
      ? draft.regions
      : geoView === "territories"
        ? draft.territories
        : draft.cities;

  const toggleGeoSelection = (val: string) => {
    if (!geoView) return;
    setDraft((prev) => ({
      ...prev,
      [geoView]: toggleItem(prev[geoView], val),
    }));
  };

  const clearCurrentGeoLevel = () => {
    if (!geoView) return;
    setDraft((prev) => ({
      ...prev,
      [geoView]: [],
    }));
  };

  const formatGeoSummary = (selected: string[], totalAvailable: number) => {
    if (selected.length === 0) {
      return totalAvailable > 0 ? `Tutte (${totalAvailable})` : "Tutte";
    }
    if (selected.length <= 2) return selected.join(", ");
    return `${selected.slice(0, 2).join(", ")} +${selected.length - 2}`;
  };

  const ctaEntityLabel = scope === "groups" ? "classifiche" : "partite";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="Filtri"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Chiudi filtri"
        onClick={onClose}
        className="fixed inset-0 bg-[#090d16]/75 backdrop-blur-xs"
      />

      {/* Drawer / Sheet */}
      <div className="relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[#1f2937] bg-[#111827] shadow-2xl sm:h-full sm:max-h-full sm:max-w-lg sm:rounded-none sm:border-l sm:border-t-0">
        {geoView ? (
          /* ===================== SOTTO-VISTA LUOGO DRILL-DOWN ===================== */
          <>
            <div className="flex items-center justify-between border-b border-[#1f2937] px-4 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setGeoView(null);
                  setGeoSearch("");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-extrabold text-[#60a5fa] hover:bg-[#1f2937]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Indietro</span>
              </button>
              <h2 className="text-sm font-extrabold text-[#f9fafb]">{geoTitle}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi filtri"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-[#1f2937] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Ricerca istantanea nella sotto-vista */}
            <div className="border-b border-[#1f2937] px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  autoFocus
                  value={geoSearch}
                  onChange={(e) => setGeoSearch(e.target.value)}
                  placeholder={`Cerca ${geoTitle.toLowerCase()}...`}
                  className="w-full rounded-full border border-[#1f2937] bg-[#090d16] py-2.5 pl-10 pr-8 text-xs font-medium text-[#f9fafb] placeholder:text-slate-500 focus:border-[#3b82f6] focus:bg-[#090d16] focus:outline-none"
                />
                {geoSearch && (
                  <button
                    type="button"
                    onClick={() => setGeoSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Lista checkbox + conteggio a destra */}
            <div className="vb-scroll flex-1 overflow-y-auto px-3 py-2">
              {geoOptions.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Nessuna opzione disponibile con i filtri attuali.
                </p>
              ) : (
                <ul className="space-y-1">
                  {geoOptions.map((opt) => {
                    const checked = selectedGeoList.includes(opt.value);
                    return (
                      <li key={opt.value}>
                        <button
                          type="button"
                          onClick={() => toggleGeoSelection(opt.value)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            checked
                              ? "bg-[#3b82f6]/15 text-white"
                              : "text-slate-200 hover:bg-[#090d16]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                checked
                                  ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                                  : "border-slate-600 bg-[#090d16]"
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                            </span>
                            <div className="min-w-0">
                              <span className="block truncate text-xs font-bold">
                                {opt.label}
                              </span>
                              {geoView === "territories" && opt.region && (
                                <span className="block text-[10px] text-slate-500">
                                  {opt.region}
                                </span>
                              )}
                              {geoView === "cities" && opt.territory && (
                                <span className="block text-[10px] text-slate-500">
                                  {opt.territory}
                                  {opt.region ? ` · ${opt.region}` : ""}
                                </span>
                              )}
                            </div>
                          </div>

                          <span className="shrink-0 rounded-full border border-[#1f2937] bg-[#090d16] px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-400">
                            {opt.count.toLocaleString("it-IT")}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer sotto-vista: Rimuovi tutte + Fatto */}
            <div className="flex items-center gap-2.5 border-t border-[#1f2937] bg-[#0b101b] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={clearCurrentGeoLevel}
                disabled={selectedGeoList.length === 0}
                className="rounded-2xl border border-[#1f2937] bg-[#111827] px-4 py-3 text-xs font-bold text-slate-300 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-40"
              >
                Rimuovi tutte
              </button>
              <button
                type="button"
                onClick={() => {
                  setGeoView(null);
                  setGeoSearch("");
                }}
                className="flex-1 rounded-2xl bg-[#3b82f6] px-4 py-3 text-xs font-extrabold text-white transition-colors hover:bg-[#2563eb]"
              >
                Fatto
              </button>
            </div>
          </>
        ) : (
          /* ===================== VISTA PRINCIPALE FILTRI ===================== */
          <>
            <div className="flex items-center justify-between border-b border-[#1f2937] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#3b82f6]/15 text-[#60a5fa]">
                  <SlidersHorizontal className="h-4 w-4" />
                </span>
                <h2 className="text-base font-extrabold text-[#f9fafb]">Filtri</h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#1f2937] bg-[#090d16] px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:border-[#3b82f6]/60 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Chiudi filtri"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-[#1f2937] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="vb-scroll flex-1 space-y-6 overflow-y-auto px-5 py-5">
              {/* 1. Stato & Periodo (solo su Partite) */}
              {scope === "matches" && (
                <>
                  <section>
                    <h3 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Stato partite
                    </h3>
                    <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#1f2937] bg-[#090d16] p-1">
                      {[
                        { value: "upcoming" as const, label: "Prossime" },
                        { value: "recent" as const, label: "Giocate" },
                      ].map((opt) => {
                        const active = draft.status === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setDraft((d) => ({ ...d, status: opt.value }))
                            }
                            className={`rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                              active
                                ? "bg-[#3b82f6] text-white shadow-sm"
                                : "text-slate-400 hover:text-[#f9fafb]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h3 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Periodo
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {PERIODS.map((p) => {
                        const active = draft.period === p.value;
                        return (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() =>
                              setDraft((d) => ({ ...d, period: p.value }))
                            }
                            className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-all ${
                              active
                                ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                                : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>

                    {draft.period === "custom" && (
                      <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-[#1f2937] bg-[#090d16] p-3">
                        <div>
                          <label
                            htmlFor="vb-date-from"
                            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400"
                          >
                            Dal
                          </label>
                          <input
                            id="vb-date-from"
                            type="date"
                            value={draft.dateFrom}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, dateFrom: e.target.value }))
                            }
                            className="w-full rounded-xl border border-[#1f2937] bg-[#111827] px-2.5 py-2 text-xs font-semibold text-[#f9fafb] focus:border-[#3b82f6] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="vb-date-to"
                            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400"
                          >
                            Al
                          </label>
                          <input
                            id="vb-date-to"
                            type="date"
                            value={draft.dateTo}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, dateTo: e.target.value }))
                            }
                            className="w-full rounded-xl border border-[#1f2937] bg-[#111827] px-2.5 py-2 text-xs font-semibold text-[#f9fafb] focus:border-[#3b82f6] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* 2. Genere (con colori distinti e conteggi reali) */}
              <section>
                <h3 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Genere
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectGender("")}
                    className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-all ${
                      draft.gender === ""
                        ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                        : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                    }`}
                  >
                    Tutti
                  </button>
                  {visibleGenders.map((g) => {
                    const active = draft.gender === g.value;
                    return (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() =>
                          handleSelectGender(active ? "" : g.value)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-all ${
                          active
                            ? GENDER_ACCENT[g.value] ??
                              "border-[#3b82f6] bg-[#3b82f6] text-white"
                            : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                        }`}
                      >
                        <span>{g.label}</span>
                        <span className="text-[10px] font-semibold opacity-75 tabular-nums">
                          {g.count.toLocaleString("it-IT")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Circuito (dipendente dal genere, nasconde opzioni a 0) */}
              {visibleOrgs.length > 0 && (
                <section>
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Circuito
                    </h3>
                    <span className="text-[10px] font-semibold text-slate-500">
                      Multi-selezione
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {visibleOrgs.map((o) => {
                      const active = draft.orgs.includes(o.value);
                      return (
                        <button
                          key={o.value}
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              orgs: toggleItem(d.orgs, o.value),
                            }))
                          }
                          className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold transition-all ${
                            active
                              ? "border-[#3b82f6] bg-[#3b82f6]/20 text-white ring-1 ring-[#3b82f6]"
                              : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              ORG_DOT[o.value] ?? "bg-slate-400"
                            }`}
                          />
                          <span>{o.label}</span>
                          <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                            {o.count.toLocaleString("it-IT")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4. Categoria (dipendente da genere/circuito, senza "Misto", nasconde opzioni a 0) */}
              {visibleCategories.length > 0 && (
                <section>
                  <h3 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Categoria
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {visibleCategories.map((c) => {
                      const active = draft.categories.includes(c.value);
                      return (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              categories: toggleItem(d.categories, c.value),
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-all ${
                            active
                              ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                              : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                          }`}
                        >
                          <span>{c.label}</span>
                          <span
                            className={`text-[10px] font-semibold tabular-nums ${
                              active ? "text-white/80" : "text-slate-500"
                            }`}
                          >
                            {c.count.toLocaleString("it-IT")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 5. Luogo: 3 righe drill-down (Regione, Provincia / Comitato, Città) */}
              <section>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-[#3b82f6]" />
                  <span>Luogo</span>
                </h3>

                <div className="divide-y divide-[#1f2937] overflow-hidden rounded-2xl border border-[#1f2937] bg-[#090d16]">
                  <button
                    type="button"
                    onClick={() => setGeoView("regions")}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#111827]"
                  >
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-[#f9fafb]">
                        Regione
                      </span>
                      <span
                        className={`block truncate text-[11px] ${
                          draft.regions.length > 0
                            ? "font-semibold text-[#60a5fa]"
                            : "text-slate-500"
                        }`}
                      >
                        {formatGeoSummary(
                          draft.regions,
                          facets?.regions.length ?? 0
                        )}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setGeoView("territories")}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#111827]"
                  >
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-[#f9fafb]">
                        Provincia / Comitato
                      </span>
                      <span
                        className={`block truncate text-[11px] ${
                          draft.territories.length > 0
                            ? "font-semibold text-[#60a5fa]"
                            : "text-slate-500"
                        }`}
                      >
                        {formatGeoSummary(
                          draft.territories,
                          facets?.territories.length ?? 0
                        )}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </button>

                  {scope === "matches" && (
                    <button
                      type="button"
                      onClick={() => setGeoView("cities")}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#111827]"
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#f9fafb]">
                          Città
                        </span>
                        <span
                          className={`block truncate text-[11px] ${
                            draft.cities.length > 0
                              ? "font-semibold text-[#60a5fa]"
                              : "text-slate-500"
                          }`}
                        >
                          {formatGeoSummary(
                            draft.cities,
                            facets?.cities.length ?? 0
                          )}
                        </span>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                    </button>
                  )}
                </div>
              </section>
            </div>

            {/* Sticky Footer Vista Principale */}
            <div className="flex items-center gap-2.5 border-t border-[#1f2937] bg-[#0b101b] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
              {onSaveSearch && (
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-[#1f2937] bg-[#111827] px-3.5 py-3 text-xs font-bold text-slate-200 transition-colors hover:border-[#f59e0b]/60 hover:text-[#fbbf24]"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-4 w-4 text-[#f59e0b]" />
                      <span className="text-[#fbbf24]">Salvata!</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4 text-[#f59e0b]" />
                      <span>Salva ricerca</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onApply(draft);
                  onClose();
                }}
                className="flex-1 rounded-2xl bg-[#3b82f6] px-4 py-3 text-center text-xs font-extrabold text-white shadow-lg shadow-[#3b82f6]/25 transition-colors hover:bg-[#2563eb]"
              >
                {loadingFacets
                  ? `Calcolo ${ctaEntityLabel}...`
                  : `Vedi ${(facets?.total ?? 0).toLocaleString("it-IT")} ${ctaEntityLabel}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
