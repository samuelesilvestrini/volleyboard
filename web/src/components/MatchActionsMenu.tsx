"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Send,
  Share2,
} from "lucide-react";
import {
  buildEmailMatchUrl,
  buildGoogleCalendarUrl,
  buildMatchShareText,
  buildTelegramMatchUrl,
  buildWhatsAppMatchUrl,
} from "@/lib/links";
import type { MatchDto } from "@/lib/types";

export function CalendarActionButton({ match }: { match: MatchDto }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!match.matchDate) return null;
  const gcalUrl = buildGoogleCalendarUrl(match);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Aggiungi al calendario"
        aria-label="Aggiungi al calendario"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-950 dark:text-blue-400 dark:hover:border-blue-500 dark:hover:bg-slate-800"
      >
        <CalendarPlus className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 z-50 mb-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          {gcalUrl && (
            <a
              href={gcalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-400"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              <span>Google Calendar</span>
            </a>
          )}
          <a
            href={`/api/calendar/match/${match.id}.ics?download=1`}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>Scarica file .ics</span>
          </a>
        </div>
      )}
    </div>
  );
}

export function ShareActionButton({ match }: { match: MatchDto }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const shareText = buildMatchShareText(match);
  const awayName = match.awayTeam?.name ?? "Riposa";
  const shareTitle = `${match.homeTeam.name} vs ${awayName}`;

  const handleTriggerClick = async () => {
    const canNativeShare =
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function";

    if (canNativeShare) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: `${window.location.origin}/gironi/${match.groupId}`,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        // Fallback al popover se il browser rifiuta la share nativa
      }
    }

    setOpen((prev) => !prev);
  };

  const handleCopyMessage = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(shareText).then(() => {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 1400);
    });
  };

  const pageUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/gironi/${match.groupId}`
      : undefined;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={handleTriggerClick}
        title="Condividi partita"
        aria-label="Condividi partita"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-orange-400 hover:bg-orange-50 hover:text-orange-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-orange-500 dark:hover:bg-slate-800 dark:hover:text-orange-400"
      >
        <Share2 className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 z-50 mb-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <button
            type="button"
            onClick={handleCopyMessage}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="text-blue-700 dark:text-blue-400">
                  Copiato!
                </span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Copia messaggio</span>
              </>
            )}
          </button>

          <a
            href={buildWhatsAppMatchUrl(match)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <MessageCircle className="h-3.5 w-3.5 text-orange-500" />
            <span>WhatsApp</span>
          </a>

          <a
            href={buildTelegramMatchUrl(match, pageUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Send className="h-3.5 w-3.5 text-sky-500" />
            <span>Telegram</span>
          </a>

          <a
            href={buildEmailMatchUrl(match)}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Mail className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Email</span>
          </a>
        </div>
      )}
    </div>
  );
}
