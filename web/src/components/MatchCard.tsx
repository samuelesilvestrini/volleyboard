"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { formatItalianDate, formatItalianTime } from "@/lib/links";
import type { MatchDto } from "@/lib/types";
import { CalendarActionButton, ShareActionButton } from "./MatchActionsMenu";
import { GenderBadge, MatchStatusPill, OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";
import { VenueSheetPopover } from "./VenueSheetPopover";

export function MatchCard({
  match,
  showGroupMeta = true,
  showDate = false,
}: {
  match: MatchDto;
  showGroupMeta?: boolean;
  showDate?: boolean;
}) {
  const { isTeamFavorite, toggleTeam } = useFavorites();

  const homeFav = isTeamFavorite(match.homeTeam.id);
  const awayFav = match.awayTeam ? isTeamFavorite(match.awayTeam.id) : false;

  const isFinished = match.status === "FINISHED";
  const hasScore = match.homeSets !== null && match.awaySets !== null;
  const homeWon = isFinished && hasScore && match.homeSets! > match.awaySets!;
  const awayWon = isFinished && hasScore && match.awaySets! > match.homeSets!;

  const handleToggleTeam = (teamId: number, teamName: string) => {
    toggleTeam({
      id: teamId,
      name: teamName,
      groupId: match.groupId,
      groupName: match.groupName,
      orgCode: match.organizationCode,
    });
  };

  return (
    <article className="relative rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600/60">
      {showGroupMeta && (
        <div className="mb-1.5 flex items-center gap-1.5">
          <OrgBadge code={match.organizationCode} />
          <GenderBadge gender={match.gender} />
          <Link
            href={`/gironi/${match.groupId}`}
            className="truncate text-[11px] font-semibold text-slate-600 transition-colors hover:text-blue-700 hover:underline dark:text-slate-400 dark:hover:text-blue-400"
          >
            {match.category} · {match.groupName}
          </Link>
        </div>
      )}

      {match.isBye ? (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-100 px-2.5 py-2 dark:bg-slate-950">
          <div className="group/team flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleToggleTeam(match.homeTeam.id, match.homeTeam.name)
              }
              aria-label={`Segui ${match.homeTeam.name}`}
              className={`shrink-0 transition-opacity ${
                homeFav
                  ? "opacity-100 text-orange-500"
                  : "opacity-30 text-slate-400 group-hover/team:opacity-80 hover:!opacity-100 hover:text-orange-500 dark:text-slate-500"
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  homeFav ? "fill-orange-500 text-orange-500" : ""
                }`}
              />
            </button>
            <TeamAvatar name={match.homeTeam.name} size="xs" />
            <Link
              href={`/squadre/${match.homeTeam.id}`}
              className="truncate text-xs font-semibold text-slate-800 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
            >
              {match.homeTeam.name}
            </Link>
          </div>
          <MatchStatusPill status={match.status} isBye={true} />
        </div>
      ) : (
        <div className="flex items-stretch gap-2.5">
          {/* Colonna sinistra: solo orario + stato (senza ripetere data) */}
          <div className="flex w-14 shrink-0 flex-col items-center justify-center border-r border-slate-200 pr-2 text-center dark:border-slate-800">
            {match.status === "LIVE" ||
            match.status === "POSTPONED" ||
            match.status === "TBD" ||
            match.status === "CANCELLED" ? (
              <MatchStatusPill status={match.status} isBye={false} />
            ) : (
              <>
                <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatItalianTime(match.matchDate)}
                </span>
                {showDate && match.matchDate && (
                  <span className="text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                    {formatItalianDate(match.matchDate).replace(/^[a-zA-Z]{3}\s*/, "")}
                  </span>
                )}
              </>
            )}
            {isFinished && (
              <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                FINALE
              </span>
            )}
          </div>

          {/* Squadre + Box Punteggio */}
          <div className="min-w-0 flex-1 space-y-1">
            {/* Casa */}
            <div className="group/team flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    handleToggleTeam(match.homeTeam.id, match.homeTeam.name)
                  }
                  aria-label={`Segui ${match.homeTeam.name}`}
                  className={`shrink-0 transition-opacity ${
                    homeFav
                      ? "opacity-100 text-orange-500"
                      : "opacity-30 text-slate-400 group-hover/team:opacity-80 hover:!opacity-100 hover:text-orange-500 dark:text-slate-500"
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      homeFav ? "fill-orange-500 text-orange-500" : ""
                    }`}
                  />
                </button>
                <TeamAvatar name={match.homeTeam.name} size="xs" />
                <Link
                  href={`/squadre/${match.homeTeam.id}`}
                  className={`truncate text-[13px] leading-tight transition-colors hover:text-blue-700 dark:hover:text-blue-400 ${
                    homeWon
                      ? "font-bold text-slate-900 dark:text-slate-100"
                      : awayWon
                        ? "font-medium text-slate-500 dark:text-slate-400"
                        : "font-semibold text-slate-900 dark:text-slate-100"
                  }`}
                >
                  {match.homeTeam.name}
                </Link>
              </div>

              <span
                className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-extrabold tabular-nums ${
                  homeWon
                    ? "bg-blue-700 text-white dark:bg-blue-500 dark:text-white"
                    : hasScore
                      ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      : "bg-slate-100 text-slate-400 dark:bg-slate-950 dark:text-slate-500"
                }`}
              >
                {match.homeSets !== null ? match.homeSets : "–"}
              </span>
            </div>

            {/* Ospite */}
            {match.awayTeam && (
              <div className="group/team flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleTeam(match.awayTeam!.id, match.awayTeam!.name)
                    }
                    aria-label={`Segui ${match.awayTeam.name}`}
                    className={`shrink-0 transition-opacity ${
                      awayFav
                        ? "opacity-100 text-orange-500"
                        : "opacity-30 text-slate-400 group-hover/team:opacity-80 hover:!opacity-100 hover:text-orange-500 dark:text-slate-500"
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        awayFav ? "fill-orange-500 text-orange-500" : ""
                      }`}
                    />
                  </button>
                  <TeamAvatar name={match.awayTeam.name} size="xs" />
                  <Link
                    href={`/squadre/${match.awayTeam.id}`}
                    className={`truncate text-[13px] leading-tight transition-colors hover:text-blue-700 dark:hover:text-blue-400 ${
                      awayWon
                        ? "font-bold text-slate-900 dark:text-slate-100"
                        : homeWon
                          ? "font-medium text-slate-500 dark:text-slate-400"
                          : "font-semibold text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {match.awayTeam.name}
                  </Link>
                </div>

                <span
                  className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-extrabold tabular-nums ${
                    awayWon
                      ? "bg-blue-700 text-white dark:bg-blue-500 dark:text-white"
                      : hasScore
                        ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        : "bg-slate-100 text-slate-400 dark:bg-slate-950 dark:text-slate-500"
                  }`}
                >
                  {match.awaySets !== null ? match.awaySets : "–"}
                </span>
              </div>
            )}

            {/* Parziali set */}
            {match.setScores.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pl-5 pt-0.5">
                {match.setScores.map((setScore, idx) => (
                  <span
                    key={`${match.id}-set-${idx}`}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {setScore}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer ultra-pulito: Palestra (Bottom Sheet / Popover) + Icone compatte Calendario & Condividi */}
      {!match.isBye && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            {match.venue ? (
              <VenueSheetPopover venue={match.venue} />
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Palestra da definire
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <CalendarActionButton match={match} />
            <ShareActionButton match={match} />
          </div>
        </div>
      )}
    </article>
  );
}
