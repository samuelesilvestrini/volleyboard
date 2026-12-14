"use client";

import Link from "next/link";
import { ArrowLeft, CalendarPlus, Star } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { TeamDetailDto } from "@/lib/types";
import { MatchCard } from "./MatchCard";
import { GenderBadge, OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

export function TeamDetailView({ detail }: { detail: TeamDetailDto }) {
  const { team, standing, matches } = detail;
  const { isTeamFavorite, toggleTeam } = useFavorites();
  const fav = isTeamFavorite(team.id);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-[68px] lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          {team.groupId ? (
            <Link
              href={`/gironi/${team.groupId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Girone {team.groupName || ""}</span>
            </Link>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Tutte le partite</span>
            </Link>
          )}
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <TeamAvatar name={team.name} size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <OrgBadge code={team.organizationCode} />
                <GenderBadge gender={team.gender} />
              </div>
              <h1 className="mt-1 text-lg font-extrabold leading-tight text-slate-900 dark:text-slate-100">
                {team.name}
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {team.competitionName}
              </p>
              {team.clubName && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Società: {team.clubName}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              toggleTeam({
                id: team.id,
                name: team.name,
                groupId: team.groupId,
                groupName: team.groupName,
                orgCode: team.organizationCode,
              })
            }
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors ${
              fav
                ? "border-orange-300 bg-orange-50 text-orange-600 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-400"
                : "border-slate-200 bg-white text-slate-700 hover:border-orange-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            }`}
          >
            <Star
              className={`h-4 w-4 ${fav ? "fill-orange-500 text-orange-500" : ""}`}
            />
            <span>{fav ? "Preferita" : "Segui"}</span>
          </button>
        </div>

        {standing && (
          <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-950">
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Pos
              </span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {standing.rank}°
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Punti
              </span>
              <span className="text-sm font-extrabold text-blue-700 dark:text-blue-400">
                {standing.points}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                V / P
              </span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {standing.won}/{standing.lost}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Set
              </span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {standing.setsWon}:{standing.setsLost}
              </span>
            </div>
          </div>
        )}

        <div className="mt-3.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <a
            href={`/api/calendar/team/${team.id}.ics`}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Sottoscrivi calendario squadra (.ics)</span>
          </a>
        </div>
      </section>

      <section className="space-y-2.5 lg:col-span-8">
        <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Calendario squadra ({matches.length})
        </h2>
        <div className="space-y-2">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} showDate />
          ))}
        </div>
      </section>
    </div>
  );
}
