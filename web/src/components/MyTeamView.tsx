"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarPlus,
  Search,
  Shield,
  Trophy,
  X,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { TeamDetailDto, TeamDirectoryItemDto } from "@/lib/types";
import { MatchCard } from "./MatchCard";
import { GenderBadge, OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

export function MyTeamView() {
  const {
    myTeam,
    setMyTeam,
    favorites,
    savedSearches,
    deleteSavedSearch,
    hydrated,
  } = useFavorites();

  const [detail, setDetail] = useState<TeamDetailDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [tab, setTab] = useState<"upcoming" | "recent">("upcoming");

  // Ricerca rapida per scegliere / cambiare "La mia squadra"
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TeamDirectoryItemDto[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!hydrated || !myTeam) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetch(`/api/teams/${myTeam.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TeamDetailDto | null) => {
        if (active) setDetail(data);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [hydrated, myTeam]);

  useEffect(() => {
    if (myTeam && !pickerOpen) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      const params = new URLSearchParams({ limit: "24" });
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      fetch(`/api/teams?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data.teams)) setSearchResults(data.teams);
        })
        .catch(() => undefined)
        .finally(() => setSearching(false));
    }, 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [myTeam, pickerOpen, searchQuery]);

  const upcomingMatches = useMemo(() => {
    if (!detail) return [];
    return detail.matches.filter(
      (m) => m.status === "SCHEDULED" || m.status === "LIVE" || m.status === "POSTPONED" || m.status === "TBD"
    );
  }, [detail]);

  const recentMatches = useMemo(() => {
    if (!detail) return [];
    return [...detail.matches]
      .filter((m) => m.status === "FINISHED")
      .reverse();
  }, [detail]);

  const selectTeam = (t: TeamDirectoryItemDto) => {
    setMyTeam({
      id: t.id,
      name: t.name,
      groupId: t.groupId,
      groupName: t.groupName,
      orgCode: t.organizationCode,
    });
    setPickerOpen(false);
    setSearchQuery("");
  };

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs text-slate-400">
        Caricamento...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Se nessuna squadra impostata o picker aperto */}
      {!myTeam || pickerOpen ? (
        <section className="space-y-4 rounded-2xl border border-[#f59e0b]/40 bg-[#111827] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f59e0b]/15 text-[#fbbf24]">
                <Shield className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-base font-extrabold text-[#f9fafb]">
                  {myTeam ? "Cambia La mia squadra" : "Imposta La mia squadra"}
                </h1>
                <p className="text-xs text-slate-400">
                  Salvata sul tuo dispositivo per filtro rapido, calendario .ics e partite in evidenza.
                </p>
              </div>
            </div>
            {myTeam && (
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-[#1f2937] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Scrivi il nome della tua squadra o del tuo comitato..."
              className="w-full rounded-full border border-[#1f2937] bg-[#090d16] py-3 pl-11 pr-9 text-sm font-medium text-[#f9fafb] placeholder:text-slate-500 focus:border-[#f59e0b] focus:bg-[#090d16] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {searching ? (
              <p className="col-span-full py-4 text-center text-xs text-slate-400">
                Ricerca squadre...
              </p>
            ) : (
              searchResults.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTeam(t)}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#1f2937] bg-[#090d16] p-3 text-left transition-colors hover:border-[#f59e0b]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <TeamAvatar name={t.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#f9fafb]">
                        {t.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {t.category} · {t.territory}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <OrgBadge code={t.organizationCode} />
                    <GenderBadge gender={t.gender} />
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Hero Card "La mia squadra" con accento Ambra/Oro */}
          <section className="rounded-2xl border border-[#f59e0b]/45 bg-[#111827] p-5 shadow-lg shadow-[#f59e0b]/5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <TeamAvatar name={myTeam.name} size="md" />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#fbbf24]">
                      <Shield className="h-3 w-3 fill-[#f59e0b]/30" />
                      La mia squadra
                    </span>
                    <OrgBadge code={myTeam.orgCode} />
                    {detail && <GenderBadge gender={detail.team.gender} />}
                  </div>
                  <h1 className="mt-1.5 text-xl font-black text-[#f9fafb]">
                    {myTeam.name}
                  </h1>
                  <p className="text-xs text-slate-400">
                    {detail
                      ? `${detail.team.category} · ${detail.team.groupName ?? ""} · ${detail.team.territory}`
                      : myTeam.groupName ?? ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/calendar/team/${myTeam.id}.ics`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3b82f6] px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[#2563eb]"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Sincronizza .ics</span>
                </a>
                {detail?.team.groupId && (
                  <Link
                    href={`/gironi/${detail.team.groupId}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#1f2937] bg-[#090d16] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#3b82f6]"
                  >
                    <Trophy className="h-3.5 w-3.5 text-[#f59e0b]" />
                    <span>Classifica</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="rounded-full border border-[#1f2937] bg-[#090d16] px-3.5 py-2 text-xs font-bold text-slate-300 hover:border-[#f59e0b] hover:text-[#fbbf24]"
                >
                  Cambia
                </button>
              </div>
            </div>

            {detail?.standing && (
              <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#1f2937] pt-4">
                <div className="rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    Posizione
                  </span>
                  <span className="text-lg font-black tabular-nums text-[#fbbf24]">
                    {detail.standing.rank}°
                  </span>
                </div>
                <div className="rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    Punti
                  </span>
                  <span className="text-lg font-black tabular-nums text-[#60a5fa]">
                    {detail.standing.points}
                  </span>
                </div>
                <div className="rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    V / P
                  </span>
                  <span className="text-lg font-black tabular-nums text-[#f9fafb]">
                    {detail.standing.won}/{detail.standing.lost}
                  </span>
                </div>
                <div className="rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    Set
                  </span>
                  <span className="text-lg font-black tabular-nums text-slate-200">
                    {detail.standing.setsWon}-{detail.standing.setsLost}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Tab Prossime | Giocate */}
          <section className="space-y-3">
            <div className="inline-flex rounded-full border border-[#1f2937] bg-[#111827] p-1">
              <button
                type="button"
                onClick={() => setTab("upcoming")}
                className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition-colors ${
                  tab === "upcoming"
                    ? "bg-[#3b82f6] text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Prossime ({upcomingMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("recent")}
                className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition-colors ${
                  tab === "recent"
                    ? "bg-[#3b82f6] text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Giocate ({recentMatches.length})
              </button>
            </div>

            {loadingDetail ? (
              <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs text-slate-400">
                Caricamento calendario...
              </div>
            ) : (tab === "upcoming" ? upcomingMatches : recentMatches).length === 0 ? (
              <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs text-slate-400">
                Nessuna partita in questa sezione.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(tab === "upcoming" ? upcomingMatches : recentMatches).map((m) => (
                  <MatchCard key={m.id} match={m} showGroupMeta={false} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Ricerche salvate e Gironi seguiti */}
      {(savedSearches.length > 0 || favorites.groups.length > 0) && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {savedSearches.length > 0 && (
            <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
              <h2 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                <Bookmark className="h-3.5 w-3.5 text-[#f59e0b]" />
                <span>Ricerche salvate ({savedSearches.length})</span>
              </h2>
              <ul className="space-y-2">
                {savedSearches.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2"
                  >
                    <Link
                      href="/"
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
            </div>
          )}

          {favorites.groups.length > 0 && (
            <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
              <h2 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                <Trophy className="h-3.5 w-3.5 text-[#3b82f6]" />
                <span>Gironi preferiti ({favorites.groups.length})</span>
              </h2>
              <ul className="space-y-2">
                {favorites.groups.map((g) => (
                  <li key={g.id}>
                    <Link
                      href={`/gironi/${g.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#1f2937] bg-[#090d16] px-3 py-2 hover:border-[#3b82f6]"
                    >
                      <span className="truncate text-xs font-bold text-[#f9fafb]">
                        {g.competitionName} · {g.name}
                      </span>
                      <OrgBadge code={g.orgCode} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
