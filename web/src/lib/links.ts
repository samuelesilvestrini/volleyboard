import type { GroupSummaryDto, MatchDto, StandingDto, VenueDto } from "./types";

export function formatItalianDate(iso: string | null): string {
  if (!iso) return "Da definire";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Da definire";
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

export function formatItalianTime(iso: string | null): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatItalianDateTime(iso: string | null): string {
  if (!iso) return "Data da definire";
  return `${formatItalianDate(iso)} · ${formatItalianTime(iso)}`;
}

export function formatVenueFullAddress(venue: VenueDto | null): string {
  if (!venue) return "";
  return [venue.name, venue.address, venue.city, venue.province]
    .filter((p): p is string => Boolean(p && p.trim()))
    .join(", ");
}

export function buildVenueNavUrls(venue: VenueDto): {
  googleMaps: string;
  appleMaps: string;
  waze: string;
} {
  if (venue.lat !== null && venue.lng !== null) {
    const coords = `${venue.lat.toFixed(6)},${venue.lng.toFixed(6)}`;
    const label = encodeURIComponent(venue.name);
    return {
      googleMaps: `https://www.google.com/maps/search/?api=1&query=${coords}`,
      appleMaps: `https://maps.apple.com/?ll=${coords}&q=${label}`,
      waze: `https://waze.com/ul?ll=${coords}&navigate=yes`,
    };
  }

  const query = encodeURIComponent(
    [venue.name, venue.address, venue.city, venue.province]
      .filter((p): p is string => Boolean(p && p.trim()))
      .join(" ")
  );

  return {
    googleMaps: `https://www.google.com/maps/search/?api=1&query=${query}`,
    appleMaps: `https://maps.apple.com/?q=${query}`,
    waze: `https://waze.com/ul?q=${query}&navigate=yes`,
  };
}

function toGcalTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

export function buildGoogleCalendarUrl(match: MatchDto): string | null {
  if (match.isBye || !match.matchDate) return null;
  const start = new Date(match.matchDate);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + 120 * 60_000);

  const awayName = match.awayTeam?.name ?? "Avversario TBD";
  const title = `${match.homeTeam.name} vs ${awayName}`;
  const location = formatVenueFullAddress(match.venue);
  const detailsParts = [
    `${match.organizationName} · ${match.competitionName} (${match.groupName})`,
    match.roundLabel ? `Turno: ${match.roundLabel}` : null,
    match.venue ? `Mappa: ${buildVenueNavUrls(match.venue).googleMaps}` : null,
  ].filter((x): x is string => Boolean(x));

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${toGcalTimestamp(start)}/${toGcalTimestamp(end)}`,
    details: detailsParts.join("\n"),
  });
  if (location) {
    params.set("location", location);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildMatchShareText(match: MatchDto): string {
  const awayName = match.awayTeam?.name ?? "Riposa";
  const lines: string[] = [
    `🏐 ${match.homeTeam.name} vs ${awayName}`,
    `🏆 ${match.organizationCode} · ${match.competitionName} (${match.groupName})`,
  ];

  if (match.status === "FINISHED" && match.homeSets !== null && match.awaySets !== null) {
    const setsPart =
      match.setScores.length > 0 ? ` (${match.setScores.join(" · ")})` : "";
    lines.push(`📊 Risultato: ${match.homeSets}-${match.awaySets}${setsPart}`);
  } else if (match.status === "POSTPONED") {
    lines.push(`⚠️ Partita RINVIATA`);
  } else if (match.isBye) {
    lines.push(`⏸️ Turno di riposo`);
  } else {
    lines.push(`📅 ${formatItalianDateTime(match.matchDate)}`);
  }

  if (match.venue && !match.isBye) {
    lines.push(`📍 ${formatVenueFullAddress(match.venue)}`);
    lines.push(`🗺️ ${buildVenueNavUrls(match.venue).googleMaps}`);
  }

  return lines.join("\n");
}

export function buildWhatsAppMatchUrl(match: MatchDto): string {
  return `https://wa.me/?text=${encodeURIComponent(buildMatchShareText(match))}`;
}

export function buildTelegramMatchUrl(match: MatchDto, pageUrl?: string): string {
  const params = new URLSearchParams({ text: buildMatchShareText(match) });
  if (pageUrl) {
    params.set("url", pageUrl);
  }
  return `https://t.me/share/url?${params.toString()}`;
}

export function buildEmailMatchUrl(match: MatchDto): string {
  const awayName = match.awayTeam?.name ?? "Riposa";
  const subject = `VolleyBoard: ${match.homeTeam.name} vs ${awayName}`;
  const body = buildMatchShareText(match);
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppStandingsUrl(
  group: GroupSummaryDto,
  standings: StandingDto[]
): string {
  const header = `🏐 *Classifica ${group.competitionName} — ${group.name}* (${group.organizationCode})`;
  const rows = standings.slice(0, 12).map((row) => {
    const pen = row.penaltyPoints > 0 ? ` (-${row.penaltyPoints} pen.)` : "";
    return `${row.rank}. ${row.teamName} — *${row.points} pt* (${row.played}G, ${row.setsWon}/${row.setsLost} set)${pen}`;
  });
  return `https://wa.me/?text=${encodeURIComponent([header, "", ...rows].join("\n"))}`;
}
