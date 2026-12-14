"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, Star } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { GroupSummaryDto } from "@/lib/types";
import { GenderBadge, OrgBadge } from "./OrgBadge";

export function GroupsDirectory({
  initialGroups,
}: {
  initialGroups: GroupSummaryDto[];
}) {
  const { isGroupFavorite, toggleGroup } = useFavorites();
  const [query, setQuery] = useState("");
  const [orgFilter, setOrgFilter] = useState("");
  const [territoryFilter, setTerritoryFilter] = useState("");

  const orgCodes = useMemo(
    () => Array.from(new Set(initialGroups.map((g) => g.organizationCode))),
    [initialGroups]
  );

  const territories = useMemo(() => {
    const set = new Set<string>();
    for (const g of initialGroups) {
      if (orgFilter && g.organizationCode !== orgFilter) continue;
      if (g.territory) set.add(g.territory);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "it"));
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
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Campionati e Gironi ({filtered.length})
          </h1>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOrgFilter("");
                setTerritoryFilter("");
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                orgFilter === ""
                  ? "bg-blue-700 text-white dark:bg-blue-600"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              Tutti
            </button>
            {orgCodes.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setOrgFilter(code);
                  setTerritoryFilter("");
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  orgFilter === code
                    ? "bg-blue-700 text-white dark:bg-blue-600"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtra per campionato, categoria, territorio o girone..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
            />
          </div>
          <select
            aria-label="Filtra gironi per territorio o comitato"
            value={territoryFilter}
            onChange={(e) => setTerritoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-500"
          >
            <option
              value=""
              className="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100"
            >
              Tutti i territori ({territories.length})
            </option>
            {territories.map((t) => (
              <option
                key={t}
                value={t}
                className="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100"
              >
                {t}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((g) => {
          const fav = isGroupFavorite(g.id);
          return (
            <div
              key={g.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-colors hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
            >
              <Link href={`/gironi/${g.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <OrgBadge code={g.organizationCode} />
                  <GenderBadge gender={g.gender} />
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {g.territory}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {g.competitionName}
                </h2>
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {g.name} ·{" "}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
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
                  className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-orange-400 hover:text-orange-500 dark:border-slate-700"
                >
                  <Star
                    className={`h-4 w-4 ${
                      fav ? "fill-orange-500 text-orange-500" : ""
                    }`}
                  />
                </button>
                <Link
                  href={`/gironi/${g.id}`}
                  aria-label={`Apri ${g.name}`}
                  className="rounded-xl bg-slate-100 p-2 text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-blue-950 dark:hover:text-blue-400"
                >
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
