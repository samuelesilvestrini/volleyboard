"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  MoreVertical,
  Share2,
  Shield,
} from "lucide-react";
import { useFavorites } from "@/lib/favorites";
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
  const { isMyTeam, setMyTeam } = useFavorites();
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const homeIsMine = isMyTeam(match.homeTeam.id);
  const awayIsMine = match.awayTeam ? isMyTeam(match.awayTeam.id) : false;
  const involvesMyTeam = homeIsMine || awayIsMine;

  const isFinished = match.status === "FINISHED";
  const hasScore = match.homeSets !== null && match.awaySets !== null;
  const homeWon = isFinished && hasScore && match.homeSets! > match.awaySets!;
  const awayWon = isFinished && hasScore && match.awaySets! > match.homeSets!;

  const dateParts = extractDatePartsRome(match.matchDate);
  const gcalUrl = buildGoogleCalendarUrl(match);
  const venueUrls = match.venue ? buildVenueNavUrls(match.venue) : null;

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

  const handleSetMyTeam = (teamId: number, teamName: string) => {
    if (isMyTeam(teamId)) {
      setMyTeam(null);
    } else {
      setMyTeam({
        id: teamId,
        name: teamName,
        groupId: match.groupId,
        groupName: match.groupName,
        orgCode: match.organizationCode,
      });
    }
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

  const venueLocation = match.venue
    ? [match.venue.city, match.venue.province ? `(${match.venue.province})` : null]
        .filter(Boolean)
        .join(" ")
    : "";

  return (
    <article
      className={`relative rounded-2xl border bg-[#111827] px-3.5 py-3 transition-all ${
        involvesMyTeam
          ? "border-[#f59e0b]/60 ring-1 ring-[#f59e0b]/20"
          : "border-[#1f2937] hover:border-[#3b82f6]/55"
      }`}
    >
      {involvesMyTeam && (
        <div className="mb-2 inline-flex items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#fbbf24]">
          <Shield className="h-3 w-3 fill-[#f59e0b]/30" />
          <span>La mia squadra</span>
        </div>
      )}

      {/* Griglia pulita a 3 colonne */}
      <div className="flex items-stretch gap-3">
        {/* Colonna 1: Blocco Data / Ora fisso a sinistra */}
        <div className="flex w-[64px] shrink-0 flex-col items-center justify-center rounded-xl border border-[#1f2937] bg-[#090d16] px-1.5 py-2 text-center">
          {dateParts ? (
            <>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {dateParts.month}
              </span>
              <span className="my-0.5 text-xl font-black leading-none tabular-nums text-[#f9fafb]">
                {dateParts.day}
              </span>
              <span className="text-[10px] font-bold uppercase text-slate-500">
                {dateParts.weekday}
              </span>
              <span
                className={`mt-1 text-[11px] font-extrabold tabular-nums ${
                  match.status === "LIVE"
                    ? "text-[#fbbf24]"
                    : isFinished
                      ? "text-slate-400"
                      : "text-[#60a5fa]"
                }`}
              >
                {match.status === "LIVE" ? "LIVE" : dateParts.time}
              </span>
            </>
          ) : (
            <MatchStatusPill status={match.status} isBye={match.isBye} />
          )}
        </div>

        {/* Colonna 2: Squadre + Girone + Palestra/Città */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
          {match.isBye ? (
            <div className="flex items-center justify-between gap-2 py-1">
              <Link
                href={`/squadre/${match.homeTeam.id}`}
                className="truncate text-sm font-bold text-[#f9fafb] hover:text-[#60a5fa]"
              >
                {match.homeTeam.name}
              </Link>
              <MatchStatusPill status={match.status} isBye={true} />
            </div>
          ) : (
            <div className="space-y-1">
              {/* Casa */}
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/squadre/${match.homeTeam.id}`}
                  className={`flex min-w-0 items-center gap-1.5 truncate text-[14px] leading-snug transition-colors hover:text-[#60a5fa] ${
                    homeIsMine
                      ? "font-extrabold text-[#fbbf24]"
                      : homeWon
                        ? "font-extrabold text-[#f9fafb]"
                        : awayWon
                          ? "font-medium text-slate-400"
                          : "font-bold text-[#f9fafb]"
                  }`}
                >
                  {homeIsMine && (
                    <Shield className="h-3.5 w-3.5 shrink-0 fill-[#f59e0b]/25 text-[#f59e0b]" />
                  )}
                  <span className="truncate">{match.homeTeam.name}</span>
                </Link>

                {hasScore && (
                  <span
                    className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-black tabular-nums ${
                      homeWon
                        ? "bg-[#3b82f6] text-white"
                        : "bg-[#1f2937] text-slate-300"
                    }`}
                  >
                    {match.homeSets}
                  </span>
                )}
              </div>

              {/* Ospite */}
              {match.awayTeam && (
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/squadre/${match.awayTeam.id}`}
                    className={`flex min-w-0 items-center gap-1.5 truncate text-[14px] leading-snug transition-colors hover:text-[#60a5fa] ${
                      awayIsMine
                        ? "font-extrabold text-[#fbbf24]"
                        : awayWon
                          ? "font-extrabold text-[#f9fafb]"
                          : homeWon
                            ? "font-medium text-slate-400"
                            : "font-bold text-[#f9fafb]"
                    }`}
                  >
                    {awayIsMine && (
                      <Shield className="h-3.5 w-3.5 shrink-0 fill-[#f59e0b]/25 text-[#f59e0b]" />
                    )}
                    <span className="truncate">{match.awayTeam.name}</span>
                  </Link>

                  {hasScore && (
                    <span
                      className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-black tabular-nums ${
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

              {/* Parziali set */}
              {match.setScores.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {match.setScores.map((s, idx) => (
                    <span
                      key={`${match.id}-s-${idx}`}
                      className="rounded-md border border-[#1f2937] bg-[#090d16] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-300"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Metadati Girone + Palestra/Città */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] text-slate-400">
            {showGroupMeta && (
              <Link
                href={`/gironi/${match.groupId}`}
                className="truncate font-semibold text-slate-300 transition-colors hover:text-[#60a5fa] hover:underline"
              >
                {match.category} · {match.groupName}
                {match.territory ? ` · ${match.territory}` : ""}
              </Link>
            )}
            {match.venue && !match.isBye && (
              <div className="flex min-w-0 items-center gap-1">
                <VenueSheetPopover venue={match.venue} />
                {venueLocation && (
                  <span className="hidden truncate text-[11px] text-slate-500 sm:inline">
                    {venueLocation}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Colonna 3: Badge Circuito + Genere + Menu Rapido (...) */}
        <div
          ref={menuRef}
          className="relative flex shrink-0 flex-col items-end justify-between gap-2"
        >
          <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center">
            <OrgBadge code={match.organizationCode} />
            <GenderBadge gender={match.gender} />
          </div>

          <div className="flex items-center gap-1">
            {(match.status === "POSTPONED" || match.status === "LIVE") && (
              <MatchStatusPill status={match.status} isBye={false} />
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Azioni rapide partita"
              title="Azioni rapide"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#1f2937] bg-[#090d16] text-slate-300 transition-colors hover:border-[#3b82f6] hover:text-white"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </div>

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
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#111827] hover:text-white"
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
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#111827] hover:text-white"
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
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#111827] hover:text-white"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#60a5fa]" />
                  <span>Apri palestra su Google Maps</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 transition-colors hover:bg-[#111827] hover:text-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#3b82f6]" />
                    <span>Riepilogo copiato!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>Condividi / Copia</span>
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppMatchUrl(match)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#111827] hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                <span>Invia su WhatsApp</span>
              </a>

              <div className="my-1 border-t border-[#1f2937]" />

              <button
                type="button"
                onClick={() =>
                  handleSetMyTeam(match.homeTeam.id, match.homeTeam.name)
                }
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#fbbf24] transition-colors hover:bg-[#f59e0b]/15"
              >
                <Shield
                  className={`h-3.5 w-3.5 shrink-0 ${
                    homeIsMine ? "fill-[#f59e0b]" : ""
                  }`}
                />
                <span className="truncate">
                  {homeIsMine
                    ? `Rimuovi "${match.homeTeam.name}"`
                    : `Mia squadra: ${match.homeTeam.name}`}
                </span>
              </button>

              {match.awayTeam && (
                <button
                  type="button"
                  onClick={() =>
                    handleSetMyTeam(match.awayTeam!.id, match.awayTeam!.name)
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#fbbf24] transition-colors hover:bg-[#f59e0b]/15"
                >
                  <Shield
                    className={`h-3.5 w-3.5 shrink-0 ${
                      awayIsMine ? "fill-[#f59e0b]" : ""
                    }`}
                  />
                  <span className="truncate">
                    {awayIsMine
                      ? `Rimuovi "${match.awayTeam.name}"`
                      : `Mia squadra: ${match.awayTeam.name}`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
