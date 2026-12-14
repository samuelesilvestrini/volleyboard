"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { buildVenueNavUrls, formatVenueFullAddress } from "@/lib/links";
import type { MapVenueDto } from "@/lib/types";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pinColors(orgCode: string): { fill: string; label: string } {
  const upper = orgCode.toUpperCase();
  if (upper === "CSI") return { fill: "#d97706", label: "CSI" };
  if (upper === "LEGAVOLLEY") return { fill: "#4f46e5", label: "Lega A" };
  return { fill: "#1d4ed8", label: "FIPAV" };
}

function createPinIcon(orgCode: string, selected: boolean): L.DivIcon {
  const { fill } = pinColors(orgCode);
  const size = selected ? 30 : 22;
  const ring = selected
    ? "box-shadow:0 0 0 3px #f97316,0 4px 10px rgba(15,23,42,0.45);"
    : "box-shadow:0 2px 6px rgba(15,23,42,0.4);";
  const innerDot = selected ? 10 : 7;

  return L.divIcon({
    className: "vb-leaflet-pin",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${fill};border:2.5px solid #ffffff;${ring}display:flex;align-items:center;justify-content:center;transition:transform 150ms ease;"><span style="width:${innerDot}px;height:${innerDot}px;border-radius:9999px;background:#ffffff;opacity:0.9;"></span></div>`,
  });
}

function buildPopupHtml(venue: MapVenueDto): string {
  const { label } = pinColors(venue.primaryOrgCode);
  const addr = formatVenueFullAddress(venue);
  const nav = buildVenueNavUrls(venue);
  const upcomingLabel =
    venue.upcomingMatchesCount === 1
      ? "1 prossima partita"
      : `${venue.upcomingMatchesCount} prossime partite`;

  return `
    <div style="min-width:190px;max-width:240px;font-family:inherit;">
      <div style="font-size:10px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:#f97316;margin-bottom:2px;">
        ${escapeHtml(label)} · ${escapeHtml(upcomingLabel)}
      </div>
      <div style="font-size:13px;font-weight:800;line-height:1.25;margin-bottom:4px;">
        ${escapeHtml(venue.name)}
      </div>
      ${
        addr
          ? `<div style="font-size:11px;opacity:0.8;line-height:1.3;margin-bottom:8px;">${escapeHtml(addr)}</div>`
          : ""
      }
      <a href="${escapeHtml(nav.googleMaps)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;font-size:11px;font-weight:700;color:#2563eb;text-decoration:none;">
        Apri in Google Maps →
      </a>
    </div>
  `;
}

export default function LeafletVenueMap({
  venues,
  selectedVenueId,
  onSelectVenue,
}: {
  venues: MapVenueDto[];
  selectedVenueId: number | null;
  onSelectVenue: (venueId: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<number, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectVenue);
  const lastFitKeyRef = useRef<string>("");

  onSelectRef.current = onSelectVenue;

  const venuesKey = useMemo(
    () => venues.map((v) => v.id).join(","),
    [venues]
  );

  // Inizializza la mappa Leaflet con tile standard gratuite OpenStreetMap
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [44.647, 10.925],
      zoom: 8,
      zoomControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      markerMapRef.current.clear();
    };
  }, []);

  // Aggiorna i marker delle palestre filtrate
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    const coords: [number, number][] = [];
    for (const venue of venues) {
      const marker = L.marker([venue.lat, venue.lng], {
        icon: createPinIcon(venue.primaryOrgCode, venue.id === selectedVenueId),
        zIndexOffset: venue.id === selectedVenueId ? 500 : 0,
      });
      marker.bindPopup(buildPopupHtml(venue), { maxWidth: 260 });
      marker.on("click", () => {
        onSelectRef.current(venue.id);
      });
      marker.addTo(layer);
      markerMapRef.current.set(venue.id, marker);
      coords.push([venue.lat, venue.lng]);
    }

    if (coords.length > 0 && lastFitKeyRef.current !== venuesKey) {
      lastFitKeyRef.current = venuesKey;
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    } else if (coords.length === 0) {
      lastFitKeyRef.current = "";
    }
  }, [venues, venuesKey, selectedVenueId]);

  // Vola sulla palestra selezionata e apre il popup
  useEffect(() => {
    const map = mapRef.current;
    if (!map || selectedVenueId === null) return;

    const venue = venues.find((v) => v.id === selectedVenueId);
    const marker = markerMapRef.current.get(selectedVenueId);
    if (!venue || !marker) return;

    map.flyTo([venue.lat, venue.lng], Math.max(map.getZoom(), 13), {
      duration: 0.45,
    });
    marker.openPopup();
  }, [selectedVenueId, venues]);

  return (
    <div
      ref={containerRef}
      className="relative z-0 isolate h-full w-full"
      aria-label="Mappa interattiva palestre"
    />
  );
}
