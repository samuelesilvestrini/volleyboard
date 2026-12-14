"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  History,
  Share2,
  Star,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { buildWhatsAppStandingsUrl } from "@/lib/links";
import type { GroupDetailDto, MatchDto, RoundMatchesDto } from "@/lib/types";
import { MatchCard } from "./MatchCard";
import { GenderBadge, OrgBadge } from "./OrgBadge";
import { StandingsTable } from "./StandingsTable";

type GroupStatusFilter = "all" | "upcoming" | "finished" | "postponed";

const STATUS_TABS: { key: GroupStatusFilter; label: string }[] = [
  { key: "all", label: "Tutte" },
  { key: "upcoming", label: "In programma" },
  { key: "finished", label: "Risultati" },
  { key: "postponed", label: "Rinviate" },
];

const SELECT_CLASSES =
  "w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-500";
const OPTION_CLASSES =
  "bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100";

function matchesStatusFilter(
  match: MatchDto,
  filter: GroupStatusFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "upcoming") {
    return (
      !match.isBye &&
      (match.status === "SCHEDULED" ||
        match.status === "LIVE" ||
        match.status === "TBD")
    );
  }
  if (filter === "finished") {
    return match.status === "FINISHED";
  }
  if (filter === "postponed") {
    return match.status === "POSTPONED" || match.status === "CANCELLED";
  }
  return true;
}

function findCurrentRoundIndex(rounds: RoundMatchesDto[]): number {
  if (rounds.length === 0) return -1;
  const nowTs = Date.now();

  // 1) Prima giornata con una gara LIVE o futura in programma
  const upcomingIdx = rounds.findIndex((r) =>
    r.matches.some(
      (m) =>
        !m.isBye &&
        (m.status === "LIVE" ||
          (m.status === "SCHEDULED" &&
            (!m.matchDate || new Date(m.matchDate).getTime() >= nowTs - 12 * 3600_000)))
    )
  );
  if (upcomingIdx !== -1) return upcomingIdx;

  // 2) Altrimenti prima giornata con almeno una gara SCHEDULED o POSTPONED
  const pendingIdx = rounds.findIndex((r) =>
    r.matches.some(
      (m) => !m.isBye && (m.status === "SCHEDULED" || m.status === "POSTPONED")
    )
  );
  if (pendingIdx !== -1) return pendingIdx;

  // 3) Se tutte concluse, l'ultima giornata
  return rounds.length - 1;
}

export function GroupDetailView({ detail }: { detail: GroupDetailDto }) {
  const { group, standings, rounds } = detail;
  const { isGroupFavorite, toggleGroup } = useFavorites();

  const [mobileTab, setMobileTab] = useState<"matches" | "standings">("matches");
  const [copiedIcs, setCopiedIcs] = useState(false);

  // Filtri contestuali del girone
  const [teamFilter, setTeamFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<GroupStatusFilter>("all");
  const [phaseFilter, setPhaseFilter] = useState<string>("all");
  const [showPastRounds, setShowPastRounds] = useState(false);

  const fav = isGroupFavorite(group.id);
  const icsPath = `/api/calendar/group/${group.id}.ics`;
  const waStandingsUrl = buildWhatsAppStandingsUrl(group, standings);

  // Squadre del girone (da classifica + partite) ordinate alfabeticamente
  const groupTeams = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of standings) {
      map.set(s.teamId, s.teamName);
    }
    for (const m of detail.matches) {
      map.set(m.homeTeam.id, m.homeTeam.name);
      if (m.awayTeam) map.set(m.awayTeam.id, m.awayTeam.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "it"));
  }, [standings, detail.matches]);

  const hasAndata = useMemo(
    () => rounds.some((r) => r.roundLabel.toLowerCase().includes("andata")),
    [rounds]
  );
  const hasRitorno = useMemo(
    () => rounds.some((r) => r.roundLabel.toLowerCase().includes("ritorno")),
    [rounds]
  );

  const currentRoundIndex = useMemo(() => findCurrentRoundIndex(rounds), [rounds]);
  const currentRoundKey =
    currentRoundIndex >= 0 ? rounds[currentRoundIndex].roundKey : null;

  const hasActiveFilters =
    teamFilter !== "" || statusFilter !== "all" || phaseFilter !== "all";

  const filteredRounds = useMemo(() => {
    const selectedTeamId = teamFilter ? Number(teamFilter) : null;
    return rounds
      .filter((r) => {
        if (phaseFilter === "all") return true;
        if (phaseFilter === "phase:andata") {
          return r.roundLabel.toLowerCase().includes("andata");
        }
        if (phaseFilter === "phase:ritorno") {
          return r.roundLabel.toLowerCase().includes("ritorno");
        }
        return r.roundKey === phaseFilter;
      })
      .map((r) => ({
        ...r,
        matches: r.matches.filter((m) => {
          if (selectedTeamId !== null) {
            const involvesTeam =
              m.homeTeam.id === selectedTeamId ||
              m.awayTeam?.id === selectedTeamId;
            if (!involvesTeam) return false;
          }
          return matchesStatusFilter(m, statusFilter);
        }),
      }))
      .filter((r) => r.matches.length > 0);
  }, [rounds, teamFilter, statusFilter, phaseFilter]);

  // Senza filtri: evidenzia subito il turno attuale (+ 1 turno recente se presente) e comprime lo storico più vecchio
  const { pastRounds, visibleRounds } = useMemo(() => {
    if (hasActiveFilters || currentRoundIndex <= 1) {
      return { pastRounds: [] as RoundMatchesDto[], visibleRounds: filteredRounds };
    }
    // Mantiene visibile l'ultimo turno concluso + il turno attuale + tutti i successivi
    const currentRound = rounds[currentRoundIndex];
    const currentHasFinished = currentRound?.matches.some(
      (m) => m.status === "FINISHED"
    );
    const splitIdx = currentHasFinished
      ? currentRoundIndex
      : Math.max(0, currentRoundIndex - 1);

    if (splitIdx <= 0) {
      return { pastRounds: [] as RoundMatchesDto[], visibleRounds: filteredRounds };
    }
    return {
      pastRounds: filteredRounds.slice(0, splitIdx),
      visibleRounds: filteredRounds.slice(splitIdx),
    };
  }, [hasActiveFilters, currentRoundIndex, filteredRounds, rounds]);

  const totalFilteredMatches = useMemo(
    () => filteredRounds.reduce((acc, r) => acc + r.matches.length, 0),
    [filteredRounds]
  );

  const copyIcsUrl = () => {
    if (typeof window === "undefined") return;
    const fullUrl = `${window.location.origin}${icsPath}`;
    navigator.clipboard?.writeText(fullUrl).then(() => {
      setCopiedIcs(true);
      setTimeout(() => setCopiedIcs(false), 2000);
    });
  };

  const resetFilters = () => {
    setTeamFilter("");
    setStatusFilter("all");
    setPhaseFilter("all");
  };

  const renderRoundSection = (round: RoundMatchesDto) => {
    const isCurrent = round.roundKey === currentRoundKey && !hasActiveFilters;
    return (
      <section
        key={round.roundKey}
        className={`space-y-2 ${
          isCurrent
            ? "rounded-2xl border border-blue-200 bg-blue-50/40 p-2.5 dark:border-blue-900/70 dark:bg-blue-950/20"
            : ""
        }`}
      >
        <div
          className={`flex items-center justify-between rounded-xl px-3 py-1.5 ${
            isCurrent
              ? "bg-blue-700 text-white dark:bg-blue-600"
              : "bg-slate-200/80 text-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider">
              {round.roundLabel}
            </h2>
            {isCurrent && (
              <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                Turno attuale
              </span>
            )}
          </div>
          <span
            className={`text-[10px] font-bold ${
              isCurrent
                ? "text-blue-100"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {round.matches.length} gare
          </span>
        </div>
        <div className="space-y-2">
          {round.matches.map((m) => (
            <MatchCard key={m.id} match={m} showGroupMeta={false} showDate />
          ))}
        </div>
      </section>
    );
  };

  const calendarSection = (
    <div className="space-y-3.5">
      {/* Barra Filtri compatta nel Girone */}
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            aria-label="Filtra per squadra"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className={SELECT_CLASSES}
          >
            <option value="" className={OPTION_CLASSES}>
              Tutte le squadre ({groupTeams.length})
            </option>
            {groupTeams.map((t) => (
              <option key={t.id} value={String(t.id)} className={OPTION_CLASSES}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtra per fase o giornata"
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            className={SELECT_CLASSES}
          >
            <option value="all" className={OPTION_CLASSES}>
              Tutte le giornate ({rounds.length})
            </option>
            {hasAndata && (
              <option value="phase:andata" className={OPTION_CLASSES}>
                Fase: Solo Andata
              </option>
            )}
            {hasRitorno && (
              <option value="phase:ritorno" className={OPTION_CLASSES}>
                Fase: Solo Ritorno
              </option>
            )}
            {rounds.map((r) => (
              <option key={r.roundKey} value={r.roundKey} className={OPTION_CLASSES}>
                {r.roundLabel}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-blue-700 text-white dark:bg-blue-600"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              Reimposta
            </button>
          )}
        </div>
      </section>

      {/* Storico giornate precedenti comprimibile (zero duplicazioni) */}
      {pastRounds.length > 0 && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowPastRounds((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-400"
          >
            <span className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {showPastRounds
                  ? `Nascondi ${pastRounds.length} giornate precedenti`
                  : `Mostra ${pastRounds.length} giornate precedenti (${pastRounds[0].roundLabel} – ${pastRounds[pastRounds.length - 1].roundLabel})`}
              </span>
            </span>
            {showPastRounds ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showPastRounds && (
            <div className="space-y-4">
              {pastRounds.map((round) => renderRoundSection(round))}
            </div>
          )}
        </div>
      )}

      {/* Giornate attuali e future (o tutte quelle filtrate) */}
      {visibleRounds.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Nessuna partita trovata con questi filtri.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRounds.map((round) => renderRoundSection(round))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header Girone */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center justify-between">
          <Link
            href="/gironi"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Tutti i gironi</span>
          </Link>
          <a
            href={group.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
          >
            <span>Portale ufficiale</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <OrgBadge code={group.organizationCode} />
              <GenderBadge gender={group.gender} />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {group.territory} · {group.seasonLabel}
              </span>
            </div>
            <h1 className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {group.competitionName}
            </h1>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
              {group.name}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              toggleGroup({
                id: group.id,
                name: group.name,
                competitionName: group.competitionName,
                orgCode: group.organizationCode,
              })
            }
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              fav
                ? "border-orange-300 bg-orange-50 text-orange-600 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-400"
                : "border-slate-200 bg-white text-slate-700 hover:border-orange-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            }`}
          >
            <Star
              className={`h-4 w-4 ${fav ? "fill-orange-500 text-orange-500" : ""}`}
            />
            <span>{fav ? "Seguito" : "Segui girone"}</span>
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <a
            href={icsPath}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Sottoscrivi calendario (.ics)</span>
          </a>

          <button
            type="button"
            onClick={copyIcsUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-blue-500"
          >
            {copiedIcs ? (
              <>
                <Check className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                <span>Link .ics copiato</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copia URL feed</span>
              </>
            )}
          </button>

          {standings.length > 0 && (
            <a
              href={waStandingsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-orange-500 hover:text-orange-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <Share2 className="h-3.5 w-3.5 text-orange-500" />
              <span>Condividi classifica</span>
            </a>
          )}
        </div>
      </section>

      {/* Mobile Tabs: Partite | Classifica */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setMobileTab("matches")}
          className={`rounded-xl py-2 text-xs font-bold transition-colors ${
            mobileTab === "matches"
              ? "bg-blue-700 text-white shadow-sm dark:bg-blue-600"
              : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          Partite ({totalFilteredMatches})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("standings")}
          className={`rounded-xl py-2 text-xs font-bold transition-colors ${
            mobileTab === "standings"
              ? "bg-blue-700 text-white shadow-sm dark:bg-blue-600"
              : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          Classifica ({standings.length})
        </button>
      </div>

      {/* Vista Mobile */}
      <div className="lg:hidden">
        {mobileTab === "matches" ? (
          calendarSection
        ) : (
          <StandingsTable
            standings={standings}
            groupName={group.name}
            orgCode={group.organizationCode}
          />
        )}
      </div>

      {/* Vista Desktop: Calendario a sinistra + Classifica completa a destra */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="space-y-2.5 lg:col-span-7">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Calendario e Risultati ({totalFilteredMatches} gare)
          </h2>
          {calendarSection}
        </div>
        <div className="sticky top-[68px] space-y-2.5 lg:col-span-5">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Classifica ({standings.length} squadre)
          </h2>
          <StandingsTable
            standings={standings}
            groupName={group.name}
            orgCode={group.organizationCode}
          />
        </div>
      </div>
    </div>
  );
}
