"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Layers,
  Star,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { GroupSummaryDto } from "@/lib/types";
import { OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

const DEFAULT_ORGS = [
  { code: "CSI", fallbackLabel: "Centro Sportivo Italiano" },
  { code: "FIPAV", fallbackLabel: "Federazione Italiana Pallavolo" },
  { code: "LEGAVOLLEY", fallbackLabel: "Lega Pallavolo Serie A" },
];

function formatOrgDisplayLabel(
  code: string,
  groups: GroupSummaryDto[],
  fallback: string
): string {
  if (code === "CSI") {
    const territories = Array.from(new Set(groups.map((g) => g.territory).filter(Boolean)));
    if (territories.length === 1) {
      return `Comitato di ${territories[0]}`;
    }
    return fallback;
  }
  if (code === "FIPAV") {
    return "Federazione Italiana Pallavolo";
  }
  if (code === "LEGAVOLLEY") {
    return "Lega Pallavolo Serie A";
  }
  return fallback;
}

export function LeftSidebar({
  groups,
  selectedOrg,
  onSelectOrg,
}: {
  groups: GroupSummaryDto[];
  selectedOrg: string;
  onSelectOrg: (orgCode: string) => void;
}) {
  const { favorites, hydrated, totalCount, toggleGroup, toggleTeam } =
    useFavorites();
  const [expandedOrgs, setExpandedOrgs] = useState<Record<string, boolean>>({
    CSI: true,
    FIPAV: false,
    LEGAVOLLEY: true,
  });

  const orgTree = useMemo(() => {
    const byCode = new Map<string, GroupSummaryDto[]>();
    for (const def of DEFAULT_ORGS) {
      byCode.set(def.code, []);
    }
    for (const g of groups) {
      const code = g.organizationCode.toUpperCase();
      const list = byCode.get(code) ?? [];
      list.push(g);
      byCode.set(code, list);
    }
    return Array.from(byCode.entries()).map(([code, items]) => {
      const def = DEFAULT_ORGS.find((d) => d.code === code);
      return {
        code,
        label: formatOrgDisplayLabel(code, items, def?.fallbackLabel ?? code),
        groups: items,
      };
    });
  }, [groups]);

  const toggleExpand = (code: string) => {
    setExpandedOrgs((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  return (
    <aside className="vb-scroll hidden lg:sticky lg:top-[68px] lg:flex lg:w-72 lg:shrink-0 lg:max-h-[calc(100vh-88px)] lg:flex-col lg:gap-4 lg:self-start lg:overflow-y-auto lg:pr-0.5">
      {/* 1. I miei Preferiti in cima */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              I miei Preferiti
            </h2>
          </div>
          {hydrated && totalCount > 0 && (
            <Link
              href="/preferiti"
              className="text-[11px] font-bold text-blue-700 hover:underline dark:text-blue-400"
            >
              Gestisci ({totalCount})
            </Link>
          )}
        </div>

        {!hydrated ? (
          <p className="text-xs text-slate-400">Caricamento...</p>
        ) : totalCount === 0 ? (
          <div className="rounded-xl border border-dashed border-orange-300 bg-orange-50/50 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-orange-900 dark:bg-slate-950 dark:text-slate-400">
            Tocca <span className="font-bold text-orange-500">★</span> su squadre
            o gironi per averli sempre qui in cima.
          </div>
        ) : (
          <div className="space-y-2.5">
            {favorites.groups.length > 0 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500">
                  Gironi
                </span>
                {favorites.groups.map((g) => (
                  <div
                    key={`sb-g-${g.id}`}
                    className="group/fav flex items-center justify-between gap-1.5 rounded-lg bg-slate-100 px-2 py-1.5 dark:bg-slate-950"
                  >
                    <Link
                      href={`/gironi/${g.id}`}
                      className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
                    >
                      {g.competitionName} · {g.name}
                    </Link>
                    <a
                      href={`/api/calendar/group/${g.id}.ics`}
                      title="Calendario .ics"
                      className="shrink-0 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleGroup(g)}
                      aria-label={`Rimuovi ${g.name}`}
                      title="Rimuovi dai preferiti"
                      className="shrink-0 text-orange-500 opacity-0 transition-opacity group-hover/fav:opacity-100 focus-visible:opacity-100"
                    >
                      <Star className="h-3.5 w-3.5 fill-orange-500" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {favorites.teams.length > 0 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500">
                  Squadre
                </span>
                {favorites.teams.map((t) => (
                  <div
                    key={`sb-t-${t.id}`}
                    className="group/fav flex items-center justify-between gap-1.5 rounded-lg bg-slate-100 px-2 py-1.5 dark:bg-slate-950"
                  >
                    <Link
                      href={`/squadre/${t.id}`}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
                    >
                      <TeamAvatar name={t.name} size="xs" />
                      <span className="truncate">{t.name}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleTeam(t)}
                      aria-label={`Rimuovi ${t.name}`}
                      title="Rimuovi dai preferiti"
                      className="shrink-0 text-orange-500 opacity-0 transition-opacity group-hover/fav:opacity-100 focus-visible:opacity-100"
                    >
                      <Star className="h-3.5 w-3.5 fill-orange-500" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Albero Enti & Campionati sotto */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Enti e Campionati
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onSelectOrg("")}
          className={`mb-2.5 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            selectedOrg === ""
              ? "bg-blue-700 text-white dark:bg-blue-600"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <span>Tutti i campionati</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              selectedOrg === ""
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {groups.length}
          </span>
        </button>

        <div className="space-y-2">
          {orgTree.map((node) => {
            const isSelected = selectedOrg === node.code;
            const isOpen = expandedOrgs[node.code] ?? false;

            return (
              <div
                key={node.code}
                className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectOrg(isSelected ? "" : node.code)}
                    className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 py-0.5 text-left text-xs font-bold transition-colors ${
                      isSelected
                        ? "text-blue-700 dark:text-blue-400"
                        : "text-slate-800 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
                    }`}
                  >
                    <OrgBadge code={node.code} />
                    <span className="truncate">{node.label}</span>
                  </button>

                  <span className="rounded-full border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    {node.groups.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleExpand(node.code)}
                    aria-label={`Espandi ${node.label}`}
                    className="rounded-md p-0.5 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-200"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-200 px-1.5 py-1.5 dark:border-slate-800">
                    {node.groups.length === 0 ? (
                      <p className="px-2 py-1 text-[11px] text-slate-400 dark:text-slate-500">
                        In arrivo in Fase 3
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {node.groups.slice(0, 12).map((g) => (
                          <li key={g.id}>
                            <Link
                              href={`/gironi/${g.id}`}
                              className="block truncate rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-white hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-blue-400"
                              title={`${g.competitionName} — ${g.name}`}
                            >
                              {g.category} · {g.name}
                            </Link>
                          </li>
                        ))}
                        {node.groups.length > 12 && (
                          <li>
                            <Link
                              href="/gironi"
                              className="block px-2 py-1 text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
                            >
                              Vedi tutti i gironi ({node.groups.length}) →
                            </Link>
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
