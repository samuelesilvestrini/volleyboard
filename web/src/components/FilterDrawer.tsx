"use client";

import { useEffect, useMemo, useState } from "react";
import { Bookmark, Check, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import type { MatchFilterOptionsDto, SavedSearchFilters } from "@/lib/types";

export const DEFAULT_FILTERS: SavedSearchFilters = {
  status: "upcoming",
  period: "all",
  dateFrom: "",
  dateTo: "",
  orgs: [],
  gender: "",
  categories: [],
  territories: [],
  q: "",
};

const CIRCUITS = [
  { code: "CSI", label: "CSI", dot: "bg-[#f59e0b]" },
  { code: "FIPAV", label: "FIPAV", dot: "bg-[#3b82f6]" },
  { code: "LEGAVOLLEY", label: "Lega Volley", dot: "bg-indigo-400" },
];

const GENDERS = [
  { value: "", label: "Tutti" },
  { value: "M", label: "Maschile" },
  { value: "F", label: "Femminile" },
  { value: "MIXED", label: "Misto" },
];

const PERIODS: { value: SavedSearchFilters["period"]; label: string }[] = [
  { value: "all", label: "Tutte" },
  { value: "this_week", label: "Questa settimana" },
  { value: "next_week", label: "Prossima settimana" },
  { value: "custom", label: "Date personalizzate" },
];

const CATEGORY_GROUPS: {
  orgCode: string;
  title: string;
  items: { value: string; label: string }[];
}[] = [
  {
    orgCode: "LEGAVOLLEY",
    title: "Lega Volley",
    items: [
      { value: "SuperLega", label: "SuperLega" },
      { value: "Serie A2", label: "Serie A2" },
      { value: "Serie A3", label: "Serie A3" },
    ],
  },
  {
    orgCode: "FIPAV",
    title: "FIPAV",
    items: [
      { value: "__serie_b__", label: "Serie B (M/B1/B2)" },
      { value: "__divisioni__", label: "Divisioni (1ª/2ª/3ª)" },
      { value: "__giovanili__", label: "Giovanili / Under" },
    ],
  },
  {
    orgCode: "CSI",
    title: "CSI",
    items: [
      { value: "__open__", label: "Open (M/F)" },
      { value: "__misto__", label: "Misto / Open Misto" },
      { value: "__giovanili__", label: "Giovanili / Under" },
    ],
  },
];

export function buildMatchSearchParams(
  filters: SavedSearchFilters,
  extra?: { teamIds?: number[]; limit?: number }
): URLSearchParams {
  const params = new URLSearchParams();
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
  if (filters.territories.length > 0) {
    params.set("territories", filters.territories.join(","));
  }
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (extra?.teamIds && extra.teamIds.length > 0) {
    params.set("teamIds", extra.teamIds.join(","));
  }
  if (extra?.limit) params.set("limit", String(extra.limit));
  return params;
}

export function countActiveDrawerFilters(filters: SavedSearchFilters): number {
  let n = 0;
  if (filters.status !== "upcoming") n++;
  if (filters.period !== "all") n++;
  if (filters.orgs.length > 0) n += filters.orgs.length;
  if (filters.gender) n++;
  if (filters.categories.length > 0) n += filters.categories.length;
  if (filters.territories.length > 0) n += filters.territories.length;
  return n;
}

export function buildAutoSearchName(filters: SavedSearchFilters): string {
  const parts: string[] = [];
  if (filters.orgs.length > 0) {
    parts.push(
      filters.orgs
        .map((o) => (o === "LEGAVOLLEY" ? "Lega" : o))
        .join("+")
    );
  }
  if (filters.territories.length > 0) {
    parts.push(filters.territories.slice(0, 2).join(", "));
  }
  if (filters.categories.length > 0) {
    const labelMap: Record<string, string> = {
      __serie_b__: "Serie B",
      __divisioni__: "Divisioni",
      __open__: "Open",
      __misto__: "Misto",
      __giovanili__: "Giovanili",
    };
    const first = filters.categories[0];
    parts.push(labelMap[first] ?? first);
  }
  if (filters.gender) {
    parts.push(
      filters.gender === "M" ? "Maschile" : filters.gender === "F" ? "Femminile" : "Misto"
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

export function FilterDrawer({
  open,
  onClose,
  value,
  onApply,
  onSaveSearch,
  filterOptions,
  myTeamId,
}: {
  open: boolean;
  onClose: () => void;
  value: SavedSearchFilters;
  onApply: (next: SavedSearchFilters) => void;
  onSaveSearch: (name: string, next: SavedSearchFilters) => void;
  filterOptions: MatchFilterOptionsDto;
  myTeamId?: number | null;
}) {
  const [draft, setDraft] = useState<SavedSearchFilters>(value);
  const [areaQuery, setAreaQuery] = useState("");
  const [previewTotal, setPreviewTotal] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(value);
      setSavedNotice(false);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  // Live count delle partite corrispondenti ai filtri nel drawer
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setCounting(true);
      const params = buildMatchSearchParams(draft, {
        teamIds: myTeamId ? [myTeamId] : undefined,
        limit: 1,
      });
      fetch(`/api/matches?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data) => {
          if (typeof data.total === "number") {
            setPreviewTotal(data.total);
          }
        })
        .catch(() => undefined)
        .finally(() => setCounting(false));
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, draft, myTeamId]);

  const visibleCategoryGroups = useMemo(() => {
    if (draft.orgs.length === 0) return CATEGORY_GROUPS;
    const selected = new Set(draft.orgs);
    return CATEGORY_GROUPS.filter((g) => selected.has(g.orgCode));
  }, [draft.orgs]);

  const filteredTerritories = useMemo(() => {
    const q = areaQuery.trim().toLowerCase();
    const selectedSet = new Set(draft.territories);
    const matches = filterOptions.territories.filter((t) => {
      if (selectedSet.has(t)) return false;
      if (!q) return true;
      return t.toLowerCase().includes(q);
    });
    return matches.slice(0, 28);
  }, [filterOptions.territories, areaQuery, draft.territories]);

  if (!open) return null;

  const toggleItem = (list: string[], item: string): string[] =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  const handleReset = () => {
    setDraft({ ...DEFAULT_FILTERS, q: draft.q });
    setAreaQuery("");
  };

  const handleSave = () => {
    const autoName = buildAutoSearchName(draft);
    onSaveSearch(autoName, draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="Filtri partite"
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
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-[#1f2937] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#3b82f6]/15 text-[#60a5fa]">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#f9fafb]">Filtri</h2>
              <p className="text-[11px] text-slate-400">
                Selezione rapida senza tendine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1f2937] bg-[#090d16] px-2.5 py-1.5 text-xs font-bold text-slate-300 transition-colors hover:border-[#3b82f6]/60 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi pannello filtri"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-[#1f2937] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body scrollabile */}
        <div className="vb-scroll flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* 1. Stato: Prossime | Giocate */}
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
                    onClick={() => setDraft((d) => ({ ...d, status: opt.value }))}
                    className={`rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                      active
                        ? "bg-[#3b82f6] text-white shadow-md shadow-[#3b82f6]/25"
                        : "text-slate-400 hover:text-[#f9fafb]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Periodo rapido */}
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
                    onClick={() => setDraft((d) => ({ ...d, period: p.value }))}
                    className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-all ${
                      active
                        ? "border-[#3b82f6] bg-[#3b82f6] text-white shadow-sm shadow-[#3b82f6]/25"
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

          {/* 3. Circuito (multi-selezione) */}
          <section>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Circuito
              </h3>
              <span className="text-[10px] font-semibold text-slate-500">
                Multi-selezione
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CIRCUITS.map((c) => {
                const active = draft.orgs.includes(c.code);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        orgs: toggleItem(d.orgs, c.code),
                      }))
                    }
                    className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition-all ${
                      active
                        ? "border-[#3b82f6] bg-[#3b82f6]/20 text-white ring-1 ring-[#3b82f6]"
                        : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Genere */}
          <section>
            <h3 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Genere
            </h3>
            <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-[#1f2937] bg-[#090d16] p-1">
              {GENDERS.map((g) => {
                const active = draft.gender === g.value;
                return (
                  <button
                    key={g.value || "all"}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, gender: g.value }))}
                    className={`rounded-xl py-2 text-xs font-bold transition-all ${
                      active
                        ? "bg-[#3b82f6] text-white shadow-sm"
                        : "text-slate-400 hover:text-[#f9fafb]"
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. Categoria (pillole raggruppate per circuito) */}
          <section>
            <h3 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Categoria
            </h3>
            <div className="space-y-3">
              {visibleCategoryGroups.map((group) => (
                <div
                  key={group.orgCode}
                  className="rounded-2xl border border-[#1f2937] bg-[#090d16] p-3"
                >
                  <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((item) => {
                      const active = draft.categories.includes(item.value);
                      return (
                        <button
                          key={`${group.orgCode}-${item.value}`}
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              categories: toggleItem(d.categories, item.value),
                            }))
                          }
                          className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all ${
                            active
                              ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                              : "border-[#1f2937] bg-[#111827] text-slate-300 hover:border-slate-600 hover:text-white"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 6. Area / Comitato / Provincia */}
          <section>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Area / Comitato / Provincia
              </h3>
              <span className="text-[10px] font-semibold text-slate-500">
                {filterOptions.territories.length} territori
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={areaQuery}
                onChange={(e) => setAreaQuery(e.target.value)}
                placeholder="Cerca comitato o provincia (es. Milano, Modena, Roma)..."
                className="w-full rounded-2xl border border-[#1f2937] bg-[#090d16] py-2.5 pl-9 pr-8 text-xs font-medium text-[#f9fafb] placeholder:text-slate-500 focus:border-[#3b82f6] focus:bg-[#090d16] focus:outline-none"
              />
              {areaQuery && (
                <button
                  type="button"
                  onClick={() => setAreaQuery("")}
                  aria-label="Pulisci ricerca area"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Pillole selezionate */}
            {draft.territories.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {draft.territories.map((t) => (
                  <button
                    key={`sel-${t}`}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        territories: d.territories.filter((x) => x !== t),
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#3b82f6] bg-[#3b82f6] px-3 py-1 text-xs font-bold text-white"
                  >
                    <span>{t}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}

            {/* Pillole suggerite */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {filteredTerritories.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      territories: [...d.territories, t],
                    }))
                  }
                  className="rounded-full border border-[#1f2937] bg-[#090d16] px-3 py-1 text-xs font-semibold text-slate-300 transition-colors hover:border-[#3b82f6]/60 hover:text-white"
                >
                  {t}
                </button>
              ))}
              {filteredTerritories.length === 0 && (
                <p className="text-xs text-slate-500">
                  Nessun comitato corrispondente.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center gap-2.5 border-t border-[#1f2937] bg-[#0b101b] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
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

          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-1 rounded-2xl bg-[#3b82f6] px-4 py-3 text-center text-xs font-extrabold text-white shadow-lg shadow-[#3b82f6]/25 transition-colors hover:bg-[#2563eb]"
          >
            {counting
              ? "Calcolo partite..."
              : `Vedi ${(previewTotal ?? 0).toLocaleString("it-IT")} partite`}
          </button>
        </div>
      </div>
    </div>
  );
}
