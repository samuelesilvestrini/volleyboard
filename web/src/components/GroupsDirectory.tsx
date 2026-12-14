"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, Star, Trophy, X } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { GroupSummaryDto } from "@/lib/types";
import { GenderBadge, OrgBadge } from "./OrgBadge";

const CIRCUITS = [
  { code: "", label: "Tutti" },
  { code: "CSI", label: "CSI" },
  { code: "FIPAV", label: "FIPAV" },
  { code: "LEGAVOLLEY", label: "Lega Volley" },
];

export function GroupsDirectory({
  initialGroups,
}: {
  initialGroups: GroupSummaryDto[];
}) {
  const { isGroupFavorite, toggleGroup } = useFavorites();
  const [query, setQuery] = useState("");
  const [orgFilter, setOrgFilter] = useState("");
  const [territoryFilter, setTerritoryFilter] = useState("");

  const territories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of initialGroups) {
      if (orgFilter && g.organizationCode !== orgFilter) continue;
      if (g.territory) {
        counts.set(g.territory, (counts.get(g.territory) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "it"))
      .map(([name]) => name);
  }, [initialGroups, orgFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialGroups.filter((g) => {
      if (orgFilter && g.organizationCode !== orgFilter) return false;
      if (territoryFilter && g.territory !== territoryFilter) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.competitionName.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.territory.toLowerCase().includes(q)
      );
    });
  }, [initialGroups, query, orgFilter, territoryFilter]);

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#3b82f6]/15 text-[#60a5fa]">
              <Trophy className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-base font-extrabold text-[#f9fafb]">
                Classifiche &amp; Gironi ({filtered.length})
              </h1>
              <p className="text-xs text-slate-400">
                Seleziona circuito o comitato per aprire la classifica completa
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CIRCUITS.map((c) => {
              const active = orgFilter === c.code;
              return (
                <button
                  key={c.code || "all"}
                  type="button"
                  onClick={() => {
                    setOrgFilter(c.code);
                    setTerritoryFilter("");
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                      : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca campionato, categoria, comitato o girone..."
            className="w-full rounded-full border border-[#1f2937] bg-[#090d16] py-2.5 pl-11 pr-9 text-sm font-medium text-[#f9fafb] placeholder:text-slate-500 focus:border-[#3b82f6] focus:bg-[#090d16] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Pulisci ricerca"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Pillole Territori / Comitati (Zero tendine) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 vb-scroll">
          <button
            type="button"
            onClick={() => setTerritoryFilter("")}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
              territoryFilter === ""
                ? "border-[#3b82f6] bg-[#3b82f6]/20 text-[#60a5fa]"
                : "border-[#1f2937] bg-[#090d16] text-slate-400 hover:text-white"
            }`}
          >
            Tutta Italia ({territories.length})
          </button>
          {territories.slice(0, 24).map((t) => {
            const active = territoryFilter === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTerritoryFilter(active ? "" : t)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[#3b82f6] bg-[#3b82f6] text-white"
                    : "border-[#1f2937] bg-[#090d16] text-slate-300 hover:border-slate-600 hover:text-white"
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, 120).map((g) => {
          const fav = isGroupFavorite(g.id);
          return (
            <div
              key={g.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#1f2937] bg-[#111827] p-3.5 transition-colors hover:border-[#3b82f6]/60"
            >
              <Link href={`/gironi/${g.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <OrgBadge code={g.organizationCode} />
                  <GenderBadge gender={g.gender} />
                  <span className="text-[11px] font-semibold text-slate-400">
                    {g.territory}
                  </span>
                </div>
                <h2 className="mt-1.5 truncate text-sm font-extrabold text-[#f9fafb]">
                  {g.competitionName}
                </h2>
                <p className="text-xs font-bold text-[#60a5fa]">
                  {g.name} ·{" "}
                  <span className="font-normal text-slate-400">
                    {g.teamsCount} squadre · {g.matchesCount} gare
                  </span>
                </p>
              </Link>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    toggleGroup({
                      id: g.id,
                      name: g.name,
                      competitionName: g.competitionName,
                      orgCode: g.organizationCode,
                    })
                  }
                  aria-label={`Segui ${g.name}`}
                  className="rounded-xl border border-[#1f2937] bg-[#090d16] p-2 text-slate-400 hover:border-[#f59e0b] hover:text-[#fbbf24]"
                >
                  <Star
                    className={`h-4 w-4 ${
                      fav ? "fill-[#f59e0b] text-[#f59e0b]" : ""
                    }`}
                  />
                </button>
                <Link
                  href={`/gironi/${g.id}`}
                  aria-label={`Apri ${g.name}`}
                  className="rounded-xl border border-[#1f2937] bg-[#090d16] p-2 text-slate-300 hover:border-[#3b82f6] hover:text-[#60a5fa]"
                >
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length > 120 && (
        <p className="text-center text-xs text-slate-400">
          Mostrati i primi 120 di {filtered.length} gironi. Usa la ricerca o seleziona un comitato per restringere i risultati.
        </p>
      )}
    </div>
  );
}
