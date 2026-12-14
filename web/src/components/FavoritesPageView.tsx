"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarPlus,
  Search,
  Star,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { MatchDto, TeamDirectoryItemDto } from "@/lib/types";
import { MatchCard } from "./MatchCard";
import { GenderBadge, OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

export function FavoritesPageView() {
  const {
    favorites,
    savedSearches,
    hydrated,
    totalCount,
    toggleTeam,
    toggleGroup,
    deleteSavedSearch,
    clearFavorites,
  } = useFavorites();

  const [matches, setMatches] = useState<MatchDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"upcoming" | "recent">("upcoming");

  // Ricerca rapida per aggiungere una squadra ai Preferiti
  const [teamQuery, setTeamQuery] = useState("");
  const [teamResults, setTeamResults] = useState<TeamDirectoryItemDto[]>([]);
  const [searchingTeams, setSearchingTeams] = useState(false);

  useEffect(() => {
    if (!hydrated || totalCount === 0) {
      setMatches([]);
      return;
    }
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      status: tab,
      limit: "60",
    });
    if (favorites.teams.length > 0) {
      params.set("teamIds", favorites.teams.map((t) => t.id).join(","));
    }
    if (favorites.groups.length > 0) {
      params.set("groupIds", favorites.groups.map((g) => g.id).join(","));
    }

    fetch(`/api/matches?${params.toString()}`)
      .then((r) => r.json())
      .then((mData) => {
        if (!active) return;
        setMatches(Array.isArray(mData.matches) ? mData.matches : []);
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
  }, [hydrated, totalCount, favorites, tab]);

  useEffect(() => {
    const q = teamQuery.trim();
    if (q.length < 2) {
      setTeamResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearchingTeams(true);
      fetch(`/api/teams?q=${encodeURIComponent(q)}&limit=12`, {
        signal: controller.signal,
      })
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data.teams)) setTeamResults(data.teams);
        })
        .catch(() => undefined)
        .finally(() => setSearchingTeams(false));
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [teamQuery]);

  const savedTeamIds = useMemo(
    () => new Set(favorites.teams.map((t) => t.id)),
    [favorites.teams]
  );

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs text-slate-400">
        Caricamento preferiti...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Ricerca rapida squadra da aggiungere */}
      <section className="space-y-3 rounded-2xl border border-[#1f2937] bg-[#111827] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#f59e0b]/15 text-[#fbbf24]">
              <Star className="h-4 w-4 fill-[#f59e0b]" />
            </span>
            <div>
              <h1 className="text-base font-extrabold text-[#f9fafb]">
                Preferiti
              </h1>
              <p className="text-xs text-slate-400">
                Squadre seguite, gironi salvati e ricerche rapide sul tuo dispositivo
              </p>
            </div>
          </div>

          {totalCount > 0 && (
            <button
              type="button"
              onClick={clearFavorites}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1f2937] bg-[#090d16] px-3 py-1.5 text-xs font-bold text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Svuota preferiti</span>
            </button>
          )}
        </div>

        {/* Barra ricerca rapida per aggiungere una squadra */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={teamQuery}
            onChange={(e) => setTeamQuery(e.target.value)}
            placeholder="Aggiungi una squadra ai preferiti (es. Modena, Milano, Volley...)..."
            className="w-full rounded-full border border-[#1f2937] bg-[#090d16] py-2.5 pl-11 pr-9 text-sm font-medium text-[#f9fafb] placeholder:text-slate-500 focus:border-[#f59e0b] focus:bg-[#090d16] focus:outline-none"
          />
          {teamQuery && (
            <button
              type="button"
              onClick={() => setTeamQuery("")}
              aria-label="Pulisci ricerca"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {teamQuery.trim().length >= 2 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {searchingTeams ? (
              <p className="col-span-full py-2 text-xs text-slate-400">
                Ricerca squadre...
              </p>
            ) : teamResults.length === 0 ? (
              <p className="col-span-full py-2 text-xs text-slate-400">
                Nessuna squadra trovata per &quot;{teamQuery}&quot;.
              </p>
            ) : (
              teamResults.map((t) => {
                const isFav = savedTeamIds.has(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      toggleTeam({
                        id: t.id,
                        name: t.name,
                        groupId: t.groupId,
                        groupName: t.groupName,
                        orgCode: t.organizationCode,
                      });
                    }}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                      isFav
                        ? "border-[#f59e0b]/60 bg-[#f59e0b]/10"
                        : "border-[#1f2937] bg-[#090d16] hover:border-[#3b82f6]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamAvatar name={t.name} size="xs" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#f9fafb]">
                          {t.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {t.category} · {t.territory}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <GenderBadge gender={t.gender} />
                      <Star
                        className={`h-4 w-4 ${
                          isFav
                            ? "fill-[#f59e0b] text-[#f59e0b]"
                            : "text-slate-500"
                        }`}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* 3 Colonne compatte: Squadre seguite | Gironi salvati | Ricerche salvate */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Squadre seguite */}
        <section className="rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Squadre seguite ({favorites.teams.length})
            </h2>
          </div>
          {favorites.teams.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#1f2937] bg-[#090d16] p-4 text-xs text-slate-400">
              Usa la ricerca qui sopra o il menu <span className="font-bold text-slate-200">···</span> su qualsiasi partita per seguire una squadra.
            </p>
          ) : (
            <ul className="space-y-2">
              {favorites.teams.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#1f2937] bg-[#090d16] p-2.5"
                >
                  <Link
                    href={`/squadre/${t.id}`}
                    className="flex min-w-0 flex-1 items-center gap-2"
                  >
                    <TeamAvatar name={t.name} size="xs" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#f9fafb] hover:text-[#60a5fa]">
                        {t.name}
                      </p>
                      {t.groupName && (
                        <p className="truncate text-[10px] text-slate-400">
                          {t.groupName}
                        </p>
                      )}
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={`/api/calendar/team/${t.id}.ics`}
                      title="Sincronizza calendario .ics"
                      className="rounded-lg border border-[#1f2937] bg-[#111827] p-1.5 text-[#60a5fa] hover:border-[#3b82f6]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleTeam(t)}
                      aria-label={`Rimuovi ${t.name}`}
                      className="rounded-lg p-1.5 text-[#f59e0b] hover:bg-[#1f2937]"
                    >
                      <Star className="h-4 w-4 fill-[#f59e0b]" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Gironi salvati */}
        <section className="rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <Trophy className="h-3.5 w-3.5 text-[#3b82f6]" />
              <span>Gironi salvati ({favorites.groups.length})</span>
            </h2>
            <Link
              href="/gironi"
              className="text-[11px] font-bold text-[#60a5fa] hover:underline"
            >
              Sfoglia →
            </Link>
          </div>
          {favorites.groups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#1f2937] bg-[#090d16] p-4 text-xs text-slate-400">
              Tocca la stellina <span className="font-bold text-[#fbbf24]">☆</span> in <span className="font-bold text-slate-200">Classifiche</span> per fissare i tuoi campionati in cima.
            </p>
          ) : (
            <ul className="space-y-2">
              {favorites.groups.map((g) => (
                <li
                  key={g.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#1f2937] bg-[#090d16] p-2.5"
                >
                  <Link href={`/gironi/${g.id}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <OrgBadge code={g.orgCode} />
                      <span className="truncate text-xs font-bold text-[#f9fafb] hover:text-[#60a5fa]">
                        {g.competitionName}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {g.name}
                    </p>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={`/api/calendar/group/${g.id}.ics`}
                      title="Calendario .ics girone"
                      className="rounded-lg border border-[#1f2937] bg-[#111827] p-1.5 text-[#60a5fa] hover:border-[#3b82f6]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleGroup(g)}
                      aria-label={`Rimuovi ${g.name}`}
                      className="rounded-lg p-1.5 text-[#f59e0b] hover:bg-[#1f2937]"
                    >
                      <Star className="h-4 w-4 fill-[#f59e0b]" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Ricerche salvate */}
        <section className="rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <Bookmark className="h-3.5 w-3.5 text-[#f59e0b]" />
              <span>Ricerche salvate ({savedSearches.length})</span>
            </h2>
          </div>
          {savedSearches.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#1f2937] bg-[#090d16] p-4 text-xs text-slate-400">
              Dal pannello <span className="font-bold text-slate-200">Filtri</span> premi <span className="font-bold text-[#fbbf24]">Salva ricerca</span> per richiamare i tuoi filtri in un tap.
            </p>
          ) : (
            <ul className="space-y-2">
              {savedSearches.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2.5"
                >
                  <Link
                    href={`/?saved=${encodeURIComponent(s.id)}`}
                    className="truncate text-xs font-bold text-[#f9fafb] hover:text-[#60a5fa]"
                  >
                    {s.name}
                  </Link>
                  <button
                    type="button"
                    onClick={() => deleteSavedSearch(s.id)}
                    aria-label={`Elimina ${s.name}`}
                    className="rounded-lg p-1 text-slate-500 hover:bg-[#1f2937] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Prossime gare & Risultati dei Preferiti */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-[#1f2937] bg-[#111827] p-0.5">
            <button
              type="button"
              onClick={() => setTab("upcoming")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                tab === "upcoming"
                  ? "bg-[#3b82f6] text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Prossime gare
            </button>
            <button
              type="button"
              onClick={() => setTab("recent")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                tab === "recent"
                  ? "bg-[#3b82f6] text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Giocate
            </button>
          </div>
          {totalCount > 0 && !loading && (
            <span className="text-xs font-bold tabular-nums text-slate-400">
              {matches.length} {matches.length === 1 ? "gara" : "gare"}
            </span>
          )}
        </div>

        {totalCount === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1f2937] bg-[#111827] p-10 text-center text-xs text-slate-400">
            Segui almeno una squadra o un girone per vedere subito qui calendario e risultati.
          </div>
        ) : loading ? (
          <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs text-slate-400">
            Caricamento partite...
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs text-slate-400">
            Nessuna gara trovata in questa scheda per i tuoi preferiti.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {matches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
