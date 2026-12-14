"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import {
  buildVenueNavUrls,
  formatItalianDateTime,
  formatVenueFullAddress,
} from "@/lib/links";
import type {
  MapVenueDto,
  MapVenuesResponseDto,
  MatchFilterOptionsDto,
} from "@/lib/types";
import { OrgBadge } from "./OrgBadge";

const LeafletVenueMap = dynamic(() => import("./LeafletVenueMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs font-semibold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
      Caricamento mappa OpenStreetMap...
    </div>
  ),
});

const SELECT_CLASSES =
  "rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-500";
const OPTION_CLASSES =
  "bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100";

function VenueDetailPanel({
  venue,
  onClose,
}: {
  venue: MapVenueDto;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const navUrls = buildVenueNavUrls(venue);
  const fullAddress = formatVenueFullAddress(venue);
  const subtitle = [venue.address, venue.city, venue.province]
    .filter(Boolean)
    .join(" · ");

  const handleCopy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(fullAddress).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/60"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Tutte le palestre</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi scheda palestra"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 space-y-3 overflow-y-auto pr-0.5 vb-scroll">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {venue.organizationCodes.map((code) => (
              <OrgBadge key={code} code={code} />
            ))}
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {venue.totalMatchesCount} partite totali
            </span>
          </div>
          <h2 className="mt-1.5 text-base font-extrabold leading-snug text-slate-900 dark:text-slate-100">
            {venue.name}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Indirizzo copiato!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Copia indirizzo</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-3 gap-2">
          <a
            href={navUrls.googleMaps}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-blue-700 px-2 py-2 text-center text-[11px] font-bold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>Google Maps</span>
          </a>
          <a
            href={navUrls.appleMaps}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-[11px] font-bold text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <MapPin className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
            <span>Apple Maps</span>
          </a>
          <a
            href={navUrls.waze}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-[11px] font-bold text-slate-800 hover:border-orange-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Navigation className="h-3.5 w-3.5 text-orange-500" />
            <span>Waze</span>
          </a>
        </div>

        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <CalendarClock className="h-3.5 w-3.5 text-orange-500" />
              <span>Prossime partite ({venue.upcomingMatchesCount})</span>
            </h3>
          </div>

          {venue.upcomingMatches.length > 0 ? (
            <ul className="space-y-2">
              {venue.upcomingMatches.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/gironi/${m.groupId}`}
                    className="block rounded-xl border border-slate-200 bg-slate-50 p-2.5 transition-colors hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-600"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <OrgBadge code={m.organizationCode} />
                      <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400">
                        {formatItalianDateTime(m.matchDate)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                      {m.homeTeamName} vs {m.awayTeamName ?? "TBD"}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {m.category} · {m.groupName}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-2">
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                Nessuna gara in programma al momento in questa palestra.
              </p>
              {venue.recentMatches.length > 0 && (
                <>
                  <p className="pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Ultimi risultati recenti
                  </p>
                  <ul className="space-y-1.5">
                    {venue.recentMatches.map((m) => (
                      <li key={m.id}>
                        <Link
                          href={`/gironi/${m.groupId}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950"
                        >
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                            {m.homeTeamName} - {m.awayTeamName ?? "TBD"}
                          </span>
                          <span className="shrink-0 font-extrabold tabular-nums text-blue-700 dark:text-blue-400">
                            {m.homeSets ?? "-"}-{m.awaySets ?? "-"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function VenuesMapView({
  initialData,
  filterOptions,
}: {
  initialData: MapVenuesResponseDto;
  filterOptions: MatchFilterOptionsDto;
}) {
  const [data, setData] = useState<MapVenuesResponseDto>(initialData);
  const [loading, setLoading] = useState(false);

  const [org, setOrg] = useState("");
  const [territory, setTerritory] = useState("");
  const [groupId, setGroupId] = useState("");
  const [query, setQuery] = useState("");
  const [selectedVenueId, setSelectedVenueId] = useState<number | null>(null);
  const [mobileMode, setMobileMode] = useState<"map" | "list">("map");

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      if (org) params.set("org", org);
      if (territory) params.set("territory", territory);
      if (groupId) params.set("groupId", groupId);
      if (query.trim()) params.set("q", query.trim());

      fetch(`/api/venues?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((next: MapVenuesResponseDto) => {
          if (Array.isArray(next.venues)) {
            setData(next);
            setSelectedVenueId((prev) =>
              prev && next.venues.some((v) => v.id === prev) ? prev : null
            );
          }
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [org, territory, groupId, query]);

  const selectedVenue = useMemo(
    () => data.venues.find((v) => v.id === selectedVenueId) ?? null,
    [data.venues, selectedVenueId]
  );

  const handleOrgChange = (nextOrg: string) => {
    setOrg(nextOrg);
    setGroupId("");
  };

  const handleTerritoryChange = (nextTerritory: string) => {
    setTerritory(nextTerritory);
    setGroupId("");
  };

  const resetFilters = () => {
    setOrg("");
    setTerritory("");
    setGroupId("");
    setQuery("");
  };

  const handleSelectVenue = (id: number) => {
    setSelectedVenueId(id);
    setMobileMode("map");
  };

  return (
    <div className="space-y-4">
      {/* Intestazione e Barra Filtri */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Mappa Palestre
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading
                ? "Aggiornamento palestre..."
                : `${data.totalGeocoded} palestre geolocalizzate su ${data.totalVenues} impianti`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
              CSI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-700" />
              FIPAV
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
              Lega A
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca palestra, indirizzo o città..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Pulisci ricerca palestra"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filtra palestre per ente"
            value={org}
            onChange={(e) => handleOrgChange(e.target.value)}
            className={SELECT_CLASSES}
          >
            <option value="" className={OPTION_CLASSES}>
              Tutti gli enti
            </option>
            {filterOptions.organizations.map((o) => (
              <option key={o.code} value={o.code} className={OPTION_CLASSES}>
                {o.code === "LEGAVOLLEY" ? "Lega Volley" : o.code} — {o.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtra palestre per territorio o comitato"
            value={territory}
            onChange={(e) => handleTerritoryChange(e.target.value)}
            className={SELECT_CLASSES}
          >
            <option value="" className={OPTION_CLASSES}>
              Tutti i territori ({filterOptions.territories.length})
            </option>
            {filterOptions.territories.map((t) => (
              <option key={t} value={t} className={OPTION_CLASSES}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtra palestre per girone"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className={SELECT_CLASSES}
          >
            <option value="" className={OPTION_CLASSES}>
              Tutti i gironi ({data.groups.length})
            </option>
            {data.groups.map((g) => (
              <option key={g.id} value={String(g.id)} className={OPTION_CLASSES}>
                [{g.organizationCode === "LEGAVOLLEY" ? "Lega A" : g.organizationCode}]{" "}
                {g.competitionName} · {g.name}
              </option>
            ))}
          </select>
        </div>

        {(org || territory || groupId || query) && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              Reimposta filtri mappa
            </button>
          </div>
        )}
      </section>

      {/* Switch Mobile Mappa | Elenco */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setMobileMode("map")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
            mobileMode === "map"
              ? "bg-blue-700 text-white dark:bg-blue-600"
              : "text-slate-600 dark:text-slate-300"
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          <span>Mappa</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMode("list")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
            mobileMode === "list"
              ? "bg-blue-700 text-white dark:bg-blue-600"
              : "text-slate-600 dark:text-slate-300"
          }`}
        >
          <List className="h-3.5 w-3.5" />
          <span>Elenco ({data.venues.length})</span>
        </button>
      </div>

      {/* Layout Principale: Mappa a sinistra + Pannello Dettaglio/Elenco a destra */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
        <div
          className={`relative z-0 isolate h-[56vh] min-h-[360px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:h-[calc(100vh-250px)] lg:min-h-[520px] lg:flex-1 dark:border-slate-800 dark:bg-slate-900 ${
            mobileMode === "list" ? "hidden lg:block" : "block"
          }`}
        >
          <LeafletVenueMap
            venues={data.venues}
            selectedVenueId={selectedVenueId}
            onSelectVenue={handleSelectVenue}
          />
        </div>

        {/* Scheda Palestra / Lista Palestre */}
        <aside
          className={`lg:h-[calc(100vh-250px)] lg:min-h-[520px] lg:w-96 lg:shrink-0 ${
            mobileMode === "map" && !selectedVenue ? "hidden lg:block" : "block"
          }`}
        >
          {selectedVenue ? (
            <VenueDetailPanel
              venue={selectedVenue}
              onClose={() => setSelectedVenueId(null)}
            />
          ) : (
            <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Palestre sulla mappa ({data.venues.length})
                </h2>
                <span className="text-[11px] font-semibold text-orange-500">
                  Tocca un pin
                </span>
              </div>

              {data.venues.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                  <MapPin className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                    Nessuna palestra geolocalizzata trovata
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Prova a cambiare filtro o esegui il geocoding dallo scraper.
                  </p>
                </div>
              ) : (
                <ul className="flex-1 space-y-2 overflow-y-auto pr-0.5 vb-scroll">
                  {data.venues.map((v) => {
                    const addr = [v.address, v.city].filter(Boolean).join(" · ");
                    return (
                      <li key={v.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectVenue(v.id)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-600 dark:hover:bg-blue-950/30"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {v.organizationCodes.map((code) => (
                                <OrgBadge key={code} code={code} />
                              ))}
                            </div>
                            <span className="text-[11px] font-bold text-orange-500">
                              {v.upcomingMatchesCount} gare
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                            {v.name}
                          </p>
                          {addr && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {addr}
                            </p>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
