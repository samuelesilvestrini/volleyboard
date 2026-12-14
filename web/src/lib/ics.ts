import type { MatchDto, VenueDto } from "./types";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function formatIcsUtcTimestamp(date: Date): string {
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

function foldIcsLine(line: string): string {
  const maxLen = 74;
  if (line.length <= maxLen) return line;
  const parts: string[] = [];
  let i = 0;
  while (i < line.length) {
    parts.push((i === 0 ? "" : " ") + line.slice(i, i + maxLen));
    i += maxLen;
  }
  return parts.join("\r\n");
}

export function formatVenueLocation(venue: VenueDto | null): string {
  if (!venue) return "";
  return [venue.name, venue.address, venue.city, venue.province]
    .filter((p): p is string => Boolean(p && p.trim()))
    .join(", ");
}

function buildVenueMapLink(venue: VenueDto | null): string {
  if (!venue) return "";
  if (venue.lat !== null && venue.lng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${venue.lat.toFixed(6)},${venue.lng.toFixed(6)}`;
  }
  const q = encodeURIComponent(formatVenueLocation(venue));
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function buildIcsFeed(options: {
  calendarName: string;
  matches: MatchDto[];
  matchDurationMinutes?: number;
}): string {
  const durationMin = options.matchDurationMinutes ?? 120;
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VolleyBoard//Calendario Pallavolo//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    foldIcsLine(`X-WR-CALNAME:${escapeIcsText(options.calendarName)}`),
    "X-WR-TIMEZONE:Europe/Rome",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];

  for (const match of options.matches) {
    if (match.isBye || !match.matchDate) {
      continue;
    }
    const start = new Date(match.matchDate);
    if (Number.isNaN(start.getTime())) continue;
    const end = new Date(start.getTime() + durationMin * 60_000);
    const updated = new Date(match.updatedAt || match.matchDate);

    const awayName = match.awayTeam?.name ?? "Avversario TBD";
    const statusPrefix =
      match.status === "POSTPONED"
        ? "[RINVIATA] "
        : match.status === "CANCELLED"
          ? "[ANNULLATA] "
          : "";
    const scorePart =
      match.status === "FINISHED" &&
      match.homeSets !== null &&
      match.awaySets !== null
        ? ` (${match.homeSets}-${match.awaySets})`
        : "";

    const summary = `${statusPrefix}${match.homeTeam.name} vs ${awayName}${scorePart}`;
    const location = formatVenueLocation(match.venue);
    const descParts = [
      `${match.organizationName} · ${match.competitionName} (${match.groupName})`,
      match.roundLabel ? `Turno: ${match.roundLabel}` : null,
      match.setScores.length > 0 ? `Parziali: ${match.setScores.join(", ")}` : null,
      match.venue ? `Mappa: ${buildVenueMapLink(match.venue)}` : null,
    ].filter((x): x is string => Boolean(x));

    const icsStatus =
      match.status === "CANCELLED" || match.status === "POSTPONED"
        ? "CANCELLED"
        : "CONFIRMED";

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:volleyboard-match-${match.id}@volleyboard.it`);
    lines.push(`DTSTAMP:${formatIcsUtcTimestamp(updated)}`);
    lines.push(`LAST-MODIFIED:${formatIcsUtcTimestamp(updated)}`);
    lines.push(`DTSTART:${formatIcsUtcTimestamp(start)}`);
    lines.push(`DTEND:${formatIcsUtcTimestamp(end)}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`));
    if (location) {
      lines.push(foldIcsLine(`LOCATION:${escapeIcsText(location)}`));
    }
    if (match.venue?.lat !== null && match.venue?.lat !== undefined && match.venue?.lng !== null && match.venue?.lng !== undefined) {
      lines.push(`GEO:${match.venue.lat.toFixed(6)};${match.venue.lng.toFixed(6)}`);
    }
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`));
    lines.push(`STATUS:${icsStatus}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
