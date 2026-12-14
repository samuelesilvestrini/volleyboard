"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, Shield, Users, X } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import type { TeamDirectoryItemDto } from "@/lib/types";
import { GenderBadge, OrgBadge } from "./OrgBadge";
import { TeamAvatar } from "./TeamAvatar";

const CIRCUITS = [
  { code: "", label: "Tutti" },
  { code: "CSI", label: "CSI" },
  { code: "FIPAV", label: "FIPAV" },
  { code: "LEGAVOLLEY", label: "Lega Volley" },
];

export function TeamsDirectoryView({
  initialTeams,
  initialTotal,
}: {
  initialTeams: TeamDirectoryItemDto[];
  initialTotal: number;
}) {
  const { isMyTeam, setMyTeam } = useFavorites();
  const [teams, setTeams] = useState<TeamDirectoryItemDto[]>(initialTeams);
  const [total, setTotal] = useState<number>(initialTotal);
  const [query, setQuery] = useState("");
  const [org, setOrg] = useState("");
  const [loading, setLoading] = useState(false);

  const isFirst = useRef(true);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ limit: "60" });
      if (query.trim()) params.set("q", query.trim());
      if (org) params.set("org", org);

      fetch(`/api/teams?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data.teams)) {
            setTeams(data.teams);
            setTotal(typeof data.total === "number" ? data.total : data.teams.length);
          }
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, org]);

  const handleToggleMyTeam = (team: TeamDirectoryItemDto) => {
    if (isMyTeam(team.id)) {
      setMyTeam(null);
    } else {
      setMyTeam({
        id: team.id,
        name: team.name,
        groupId: team.groupId,
        groupName: team.groupName,
        orgCode: team.organizationCode,
      });
    }
  };

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-2xl border border-[#1f2937] bg-[#111827] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#3b82f6]/15 text-[#60a5fa]">
              <Users className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-base font-extrabold text-[#f9fafb]">
                Squadre ({total.toLocaleString("it-IT")})
              </h1>
              <p className="text-xs text-slate-400">
                Cerca tra tutte le squadre italiane e imposta &quot;La mia squadra&quot;
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CIRCUITS.map((c) => {
              const active = org === c.code;
              return (
                <button
                  key={c.code || "all"}
                  type="button"
                  onClick={() => setOrg(c.code)}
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
            placeholder="Cerca nome squadra, società, categoria o comitato..."
            className="w-full rounded-full border border-[#1f2937] bg-[#090d16] py-2.5 pl-11 pr-9 text-sm font-medium text-[#f9fafb] placeholder:text-slate-500 focus:border-[#3b82f6] focus:bg-[#090d16] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Pulisci ricerca squadre"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center text-xs font-semibold text-slate-400">
          Ricerca squadre in corso...
        </div>
      ) : teams.length === 0 ? (
        <div className="rounded-2xl border border-[#1f2937] bg-[#111827] p-8 text-center">
          <p className="text-sm font-bold text-[#f9fafb]">Nessuna squadra trovata</p>
          <p className="mt-1 text-xs text-slate-400">
            Prova con un altro nome o rimuovi il filtro circuito.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((t) => {
            const mine = isMyTeam(t.id);
            return (
              <div
                key={t.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border bg-[#111827] p-4 transition-all ${
                  mine
                    ? "border-[#f59e0b]/60 ring-1 ring-[#f59e0b]/25"
                    : "border-[#1f2937] hover:border-[#3b82f6]/55"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <OrgBadge code={t.organizationCode} />
                      <GenderBadge gender={t.gender} />
                    </div>
                    <span className="truncate text-[11px] font-semibold text-slate-400">
                      {t.territory}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2.5">
                    <TeamAvatar name={t.name} size="sm" />
                    <div className="min-w-0">
                      <Link
                        href={`/squadre/${t.id}`}
                        className="block truncate text-sm font-extrabold text-[#f9fafb] hover:text-[#60a5fa]"
                      >
                        {t.name}
                      </Link>
                      <p className="truncate text-[11px] text-slate-400">
                        {t.category}
                        {t.groupName ? ` · ${t.groupName}` : ""}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#1f2937] pt-3">
                  <button
                    type="button"
                    onClick={() => handleToggleMyTeam(t)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-extrabold transition-colors ${
                      mine
                        ? "border-[#f59e0b] bg-[#f59e0b] text-[#090d16]"
                        : "border-[#f59e0b]/35 bg-[#f59e0b]/10 text-[#fbbf24] hover:border-[#f59e0b]"
                    }`}
                  >
                    <Shield className={`h-3.5 w-3.5 ${mine ? "fill-[#090d16]" : ""}`} />
                    <span>{mine ? "La mia squadra" : "Imposta mia squadra"}</span>
                  </button>

                  <Link
                    href={`/squadre/${t.id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#60a5fa] hover:underline"
                  >
                    <span>Scheda</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
