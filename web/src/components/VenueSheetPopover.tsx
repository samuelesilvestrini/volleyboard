"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, MapPin, Navigation, X } from "lucide-react";
import { buildVenueNavUrls, formatVenueFullAddress } from "@/lib/links";
import type { VenueDto } from "@/lib/types";

export function VenueSheetPopover({ venue }: { venue: VenueDto }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const navUrls = buildVenueNavUrls(venue);
  const fullAddress = formatVenueFullAddress(venue);
  const subtitle = [venue.address, venue.city, venue.province]
    .filter(Boolean)
    .join(" · ");

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        const target = event.target as HTMLElement | null;
        if (target?.closest("[data-venue-sheet='true']")) return;
        setOpen(false);
      }
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const handleCopyAddress = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(fullAddress).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const mobileSheet =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            data-venue-sheet="true"
            className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={`Indicazioni per ${venue.name}`}
          >
            {/* Backdrop */}
            <button
              type="button"
              aria-label="Chiudi scheda palestra"
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            />

            {/* iOS-style Bottom Sheet */}
            <div className="relative z-10 w-full max-w-lg rounded-t-3xl border-t border-slate-200 bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-500">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Palestra</span>
                  </div>
                  <h3 className="mt-1 text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {venue.name}
                  </h3>
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Chiudi"
                  className="rounded-xl bg-slate-100 p-1.5 text-slate-500 hover:text-slate-800 dark:bg-slate-800 dark:text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyAddress}
                className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Indirizzo copiato!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <span>Copia indirizzo</span>
                  </>
                )}
              </button>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <a
                  href={navUrls.googleMaps}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl bg-blue-700 px-2 py-2.5 text-center text-xs font-bold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Navigation className="h-4 w-4" />
                  <span>Google Maps</span>
                </a>
                <a
                  href={navUrls.appleMaps}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-center text-xs font-bold text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <MapPin className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                  <span>Apple Maps</span>
                </a>
                <a
                  href={navUrls.waze}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-center text-xs font-bold text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Navigation className="h-4 w-4 text-orange-500" />
                  <span>Waze</span>
                </a>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={`Indicazioni per ${venue.name}`}
        className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-blue-950/70 dark:hover:text-blue-400"
      >
        <MapPin className="h-3 w-3 shrink-0 text-orange-500" />
        <span className="truncate">{venue.name}</span>
      </button>

      {/* Desktop Floating Popover (lg+) */}
      {open && (
        <div
          role="dialog"
          aria-label={`Indicazioni per ${venue.name}`}
          className="absolute bottom-full left-0 z-50 mb-2 hidden w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl lg:block dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {venue.name}
              </p>
              {subtitle && (
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Chiudi popover palestra"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyAddress}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-blue-500"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Indirizzo copiato!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copia indirizzo</span>
              </>
            )}
          </button>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <a
              href={navUrls.googleMaps}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Maps
            </a>
            <a
              href={navUrls.appleMaps}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Apple
            </a>
            <a
              href={navUrls.waze}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-orange-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Waze
            </a>
          </div>
        </div>
      )}

      {mobileSheet}
    </div>
  );
}
