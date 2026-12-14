"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  Check,
  Download,
  ExternalLink,
  MapPin,
  MoreVertical,
  Share2,
  Star,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { formatCleanCompetitionTitle } from "@/lib/geo";
import {
  buildGoogleCalendarUrl,
  buildMatchShareText,
  buildVenueNavUrls,
  buildWhatsAppMatchUrl,
  formatItalianTime,
} from "@/lib/links";
import type { MatchDto } from "@/lib/types";
import { GenderBadge, MatchStatusPill, OrgBadge } from "./OrgBadge";
import { VenueSheetPopover } from "./VenueSheetPopover";

function extractDatePartsRome(iso: string | null): {
  month: string;
  day: string;
  weekday: string;
  time: string;
} | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const month = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    month: "short",
  })
    .format(d)
    .replace(".", "")
    .toUpperCase();
  const day = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    day: "2-digit",
  }).format(d);
  const weekday = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    weekday: "short",
  })
    .format(d)
    .replace(".", "")
    .toUpperCase();
  const time = formatItalianTime(iso);
  return { month, day, weekday, time };
}

export function MatchCard({
  match,
  showGroupMeta = true,
}: {
  match: MatchDto;
  showGroupMeta?: boolean;
  showDate?: boolean;
}) {
  const { isTeamFavorite, toggleTeam } = useFavorites();
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const homeFav = isTeamFavorite(match.homeTeam.id);
  const awayFav = match.awayTeam ? isTeamFavorite(match.awayTeam.id) : false;
  const involvesFav = homeFav || awayFav;

  const isFinished = match.status === "FINISHED";
  const hasScore = match.homeSets !== null && match.awaySets !== null;
  const homeWon = isFinished && hasScore && match.homeSets! > match.awaySets!;
  const awayWon = isFinished && hasScore && match.awaySets! > match.homeSets!;

  const dateParts = extractDatePartsRome(match.matchDate);
  const gcalUrl = buildGoogleCalendarUrl(match);
  const venueUrls = match.venue ? buildVenueNavUrls(match.venue) : null;

  const { title: cleanComp, subtitle: cleanGroup } = formatCleanCompetitionTitle(
    match.competitionName,
    match.category,
    match.groupName
  );
  // Rimuove eventuali ripetizioni del genere/circuito già presenti nei badge
  const compactGroupLabel = [cleanComp, cleanGroup]
    .filter(Boolean)
    .join(" · ")
    .replace(/\b(?:Femminile|Maschile|Misto|Mista)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s*·\s*$/, "")
    .trim();

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const handleToggleFavTeam = (teamId: number, teamName: string) => {
    toggleTeam({
      id: teamId,
      name: teamName,
      groupId: match.groupId,
      groupName: match.groupName,
      orgCode: match.organizationCode,
    });
    setMenuOpen(false);
  };

  const handleShare = async () => {
    const text = buildMatchShareText(match);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${match.homeTeam.name} vs ${match.awayTeam?.name ?? "Riposa"}`,
          text,
        });
        setMenuOpen(false);
        return;
      } catch {
        // Fallback copia
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setMenuOpen(false);
      }, 1100);
    }
  };

  return (
    <article
      className={`relative flex flex-col justify-between gap-2.5 rounded-2xl border bg-[#111827] p-3.5 transition-all ${
        involvesFav
          ? "border-[#f59e0b]/55 ring-1 ring-[#f59e0b]/15"
          : "border-[#1f2937] hover:border-[#3b82f6]/55"
      }`}
    >
      {/* Corpo principale: Data/Ora sinistra | Squadre centro | Badge & Menu destra */}
      <div className="flex items-stretch gap-3">
        {/* Blocco Data / Ora (orario in testo chiaro neutro, NON blu) */}
        <div className="flex w-[58px] shrink-0 flex-col items-center justify-center rounded-xl border border-[#1f2937] bg-[#090d16] px-1 py-2 text-center">
          {dateParts ? (
            <>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                {dateParts.month}
              </span>
              <span className="my-0.5 text-lg font-black leading-none tabular-nums text-[#f9fafb]">
                {dateParts.day}
              </span>
              <span className="text-[9px] font-bold uppercase text-slate-500">
                {dateParts.weekday}
              </span>
              <span
                className={`mt-1 text-[11px] font-bold tabular-nums ${
                  match.status === "LIVE"
                    ? "text-[#fbbf24]"
                    : "text-slate-200"
                }`}
              >
                {match.status === "LIVE" ? "LIVE" : dateParts.time}
              </span>
            </>
          ) : (
            <MatchStatusPill status={match.status} isBye={match.isBye} />
          )}
        </div>

        {/* Squadre Casa / Trasferta + Punteggi */}
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
          {match.isBye ? (
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/squadre/${match.homeTeam.id}`}
                className="truncate text-sm font-bold text-[#f9fafb] hover:text-[#60a5fa]"
              >
                {match.homeTeam.name}
              </Link>
              <MatchStatusPill status={match.status} isBye={true} />
            </div>
          ) : (
            <>
              {/* Casa */}
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/squadre/${match.homeTeam.id}`}
                  className={`flex min-w-0 items-center gap-1.5 truncate text-[13.5px] leading-snug transition-colors hover:text-[#60a5fa] ${
                    homeFav
                      ? "font-extrabold text-[#fbbf24]"
                      : homeWon
                        ? "font-extrabold text-[#f9fafb]"
                        : awayWon
                          ? "font-medium text-slate-400"
                          : "font-bold text-[#f9fafb]"
                  }`}
                >
                  {homeFav && (
                    <Star className="h-3 w-3 shrink-0 fill-[#f59e0b] text-[#f59e0b]" />
                  )}
                  <span className="truncate">{match.homeTeam.name}</span>
                </Link>

                {hasScore && (
                  <span
                    className={`inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-black tabular-nums ${
                      homeWon
                        ? "bg-[#3b82f6] text-white"
                        : "bg-[#1f2937] text-slate-300"
                    }`}
                  >
                    {match.homeSets}
                  </span>
                )}
              </div>

              {/* Trasferta */}
              {match.awayTeam && (
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/squadre/${match.awayTeam.id}`}
                    className={`flex min-w-0 items-center gap-1.5 truncate text-[13.5px] leading-snug transition-colors hover:text-[#60a5fa] ${
                      awayFav
                        ? "font-extrabold text-[#fbbf24]"
                        : awayWon
                          ? "font-extrabold text-[#f9fafb]"
                          : homeWon
                            ? "font-medium text-slate-400"
                            : "font-bold text-[#f9fafb]"
                    }`}
                  >
                    {awayFav && (
                      <Star className="h-3 w-3 shrink-0 fill-[#f59e0b] text-[#f59e0b]" />
                    )}
                    <span className="truncate">{match.awayTeam.name}</span>
                  </Link>

                  {hasScore && (
                    <span
                      className={`inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-black tabular-nums ${
                        awayWon
                          ? "bg-[#3b82f6] text-white"
                          : "bg-[#1f2937] text-slate-300"
                      }`}
                    >
                      {match.awaySets}
                    </span>
                  )}
                </div>
              )}

              {/* Parziali set compatti */}
              {match.setScores.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {match.setScores.map((s, idx) => (
                    <span
                      key={`${match.id}-s-${idx}`}
                      className="rounded border border-[#1f2937] bg-[#090d16] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-400"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Badge Circuito + Genere + Menu Rapido (...) */}
        <div
          ref={menuRef}
          className="relative flex shrink-0 flex-col items-end justify-between gap-2"
        >
          <div className="flex items-center gap-1">
            <OrgBadge code={match.organizationCode} />
            <GenderBadge gender={match.gender} />
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Azioni rapide partita"
            title="Azioni rapide"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#1f2937] bg-[#090d16] text-slate-400 transition-colors hover:border-[#3b82f6] hover:text-white"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-40 mt-1.5 w-60 overflow-hidden rounded-2xl border border-[#1f2937] bg-[#0b101b] p-1.5 shadow-2xl"
            >
              {!match.isBye && match.matchDate && (
                <>
                  <a
                    href={`/api/calendar/match/${match.id}.ics`}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#111827] hover:text-white"
                  >
                    <Download className="h-3.5 w-3.5 text-[#3b82f6]" />
                    <span>Scarica calendario (.ics)</span>
                  </a>
                  {gcalUrl && (
                    <a
                      href={gcalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#111827] hover:text-white"
                    >
                      <CalendarPlus className="h-3.5 w-3.5 text-[#3b82f6]" />
                      <span>Google Calendar</span>
                    </a>
                  )}
                </>
              )}

              {venueUrls && (
                <a
                  href={venueUrls.googleMaps}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#111827] hover:text-white"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#60a5fa]" />
                  <span>Apri su Google Maps</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-[#111827] hover:text-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#3b82f6]" />
                    <span>Copiato!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>Condividi partita</span>
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppMatchUrl(match)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#111827] hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                <span>WhatsApp</span>
              </a>

              <div className="my-1 border-t border-[#1f2937]" />

              <button
                type="button"
                onClick={() =>
                  handleToggleFavTeam(match.homeTeam.id, match.homeTeam.name)
                }
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#fbbf24] hover:bg-[#f59e0b]/15"
              >
                <Star
                  className={`h-3.5 w-3.5 shrink-0 ${
                    homeFav ? "fill-[#f59e0b]" : ""
                  }`}
                />
                <span className="truncate">
                  {homeFav
                    ? `Rimuovi ${match.homeTeam.name}`
                    : `Segui ${match.homeTeam.name}`}
                </span>
              </button>

              {match.awayTeam && (
                <button
                  type="button"
                  onClick={() =>
                    handleToggleFavTeam(match.awayTeam!.id, match.awayTeam!.name)
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#fbbf24] hover:bg-[#f59e0b]/15"
                >
                  <Star
                    className={`h-3.5 w-3.5 shrink-0 ${
                      awayFav ? "fill-[#f59e0b]" : ""
                    }`}
                  />
                  <span className="truncate">
                    {awayFav
                      ? `Rimuovi ${match.awayTeam.name}`
                      : `Segui ${match.awayTeam.name}`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Riga unica inferiore: Girone + Palestra/Città (senza ripetere circuito/genere) */}
      {!match.isBye && (showGroupMeta || match.venue) && (
        <div className="flex items-center justify-between gap-2 border-t border-[#1f2937]/80 pt-2 text-[11px] text-slate-400">
          {showGroupMeta ? (
            <Link
              href={`/gironi/${match.groupId}`}
              className="min-w-0 truncate font-medium text-slate-400 transition-colors hover:text-[#f9fafb]"
              title={`${cleanComp}${cleanGroup ? ` · ${cleanGroup}` : ""}`}
            >
              {compactGroupLabel || match.groupName}
            </Link>
          ) : (
            <span />
          )}

          {match.venue ? (
            <div className="max-w-[55%] shrink-0">
              <VenueSheetPopover venue={match.venue} />
            </div>
          ) : (
            <span className="shrink-0 text-[10px] text-slate-500">
              {match.territory}
            </span>
          )}
        </div>
      )}
    </article>
  );
}
