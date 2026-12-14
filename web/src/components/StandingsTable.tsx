"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { StandingDto } from "@/lib/types";
import { TeamAvatar } from "./TeamAvatar";

export function StandingsTable({
  standings,
  groupName,
  orgCode,
  compact = false,
}: {
  standings: StandingDto[];
  groupName: string;
  orgCode: string;
  compact?: boolean;
}) {
  const { isTeamFavorite, toggleTeam } = useFavorites();

  if (standings.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Classifica non ancora disponibile per questo girone.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <table className="w-full table-fixed border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <th className="w-7 py-2 pl-2.5 pr-1 text-center">#</th>
            <th className="py-2 px-1.5">Squadra</th>
            <th className="w-9 py-2 px-1 text-center text-blue-700 dark:text-blue-400">
              Pt
            </th>
            <th className="w-7 py-2 px-1 text-center">G</th>
            {!compact && <th className="w-10 py-2 px-1 text-center">V/P</th>}
            <th className="w-11 py-2 pl-1 pr-2.5 text-center">Set</th>
            {!compact && (
              <th className="hidden w-16 py-2 pr-3 text-right sm:table-cell">
                Punti
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {standings.map((row) => {
            const fav = isTeamFavorite(row.teamId);
            return (
              <tr
                key={row.id}
                className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                  fav ? "bg-orange-50/50 dark:bg-orange-950/30" : ""
                }`}
              >
                <td className="py-2 pl-2.5 pr-1 text-center font-bold tabular-nums text-slate-500 dark:text-slate-400">
                  {row.rank === 1 ? (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-blue-700 text-[10px] font-extrabold text-white dark:bg-blue-500">
                      1
                    </span>
                  ) : (
                    row.rank
                  )}
                </td>
                <td className="py-2 px-1.5">
                  <div className="flex items-center gap-1.5">
                    {!compact && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleTeam({
                            id: row.teamId,
                            name: row.teamName,
                            groupId: row.groupId,
                            groupName,
                            orgCode,
                          })
                        }
                        aria-label={`Segui ${row.teamName}`}
                        className="shrink-0 text-slate-300 hover:text-orange-500 dark:text-slate-600"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            fav ? "fill-orange-500 text-orange-500" : ""
                          }`}
                        />
                      </button>
                    )}
                    <TeamAvatar name={row.teamName} size="xs" />
                    <Link
                      href={`/squadre/${row.teamId}`}
                      className="truncate font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
                    >
                      {row.teamName}
                    </Link>
                  </div>
                </td>
                <td className="py-2 px-1 text-center font-extrabold tabular-nums text-blue-700 dark:text-blue-400">
                  <span>{row.points}</span>
                  {row.penaltyPoints > 0 && (
                    <span
                      title={`${row.penaltyPoints} punto/i di penalità`}
                      className="ml-0.5 text-[9px] font-bold text-orange-500"
                    >
                      (-{row.penaltyPoints})
                    </span>
                  )}
                </td>
                <td className="py-2 px-1 text-center tabular-nums text-slate-600 dark:text-slate-300">
                  {row.played}
                </td>
                {!compact && (
                  <td className="py-2 px-1 text-center tabular-nums text-slate-600 dark:text-slate-300">
                    {row.won}/{row.lost}
                  </td>
                )}
                <td className="py-2 pl-1 pr-2.5 text-center tabular-nums text-slate-700 dark:text-slate-300">
                  {row.setsWon}:{row.setsLost}
                </td>
                {!compact && (
                  <td className="hidden py-2 pr-3 text-right tabular-nums text-slate-500 sm:table-cell dark:text-slate-400">
                    {row.pointsWon}:{row.pointsLost}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
