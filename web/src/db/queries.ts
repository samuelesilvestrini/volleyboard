import { getDbClient, getDbInfo, type DbDialect } from "./client";
import {
  CATEGORY_BUCKET_META,
  classifyCategoryBucket,
  getRegionForTerritory,
  getTerritoriesForRegions,
} from "@/lib/geo";
import type {
  FacetOptionDto,
  FilterFacetsResponseDto,
  GenderType,
  GroupDetailDto,
  GroupSummaryDto,
  MapVenueDto,
  MapVenueMatchDto,
  MapVenuesResponseDto,
  MatchCountsDto,
  MatchDto,
  MatchFilterOptionsDto,
  MatchesResponseDto,
  MatchStatusType,
  NotificationEventDto,
  RoundMatchesDto,
  SearchResultDto,
  StandingDto,
  TeamDetailDto,
  TeamDirectoryItemDto,
  VenueDto,
} from "@/lib/types";

function toBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

function toNum(value: unknown): number {
  if (typeof value === "number") return value;
  return Number(value ?? 0);
}

function toNullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

function toIsoString(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  const raw = String(value).trim();
  if (!raw) return null;
  // SQLite / SQLAlchemy format: "2026-12-14 19:00:00.000000" -> ISO UTC
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw)) {
    return raw.replace(" ", "T") + "Z";
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString();
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

const MATCH_SELECT = `
  SELECT
    m.id,
    m.group_id,
    g.name AS group_name,
    c.name AS competition_name,
    c.category,
    c.gender,
    o.code AS organization_code,
    o.name AS organization_name,
    o.territory,
    m.round_number,
    m.round_label,
    m.match_number,
    m.match_date,
    m.home_team_id,
    ht.name AS home_team_name,
    ht.club_name AS home_club_name,
    m.away_team_id,
    at.name AS away_team_name,
    at.club_name AS away_club_name,
    m.venue_id,
    v.name AS venue_name,
    v.address AS venue_address,
    v.city AS venue_city,
    v.province AS venue_province,
    v.lat AS venue_lat,
    v.lng AS venue_lng,
    m.is_bye,
    m.status,
    m.home_sets,
    m.away_sets,
    m.set_scores,
    m.source_match_id,
    m.updated_at
  FROM matches m
  JOIN groups g ON g.id = m.group_id
  JOIN competitions c ON c.id = g.competition_id
  JOIN organizations o ON o.id = c.organization_id
  JOIN seasons s ON s.id = c.season_id
  JOIN teams ht ON ht.id = m.home_team_id
  LEFT JOIN teams at ON at.id = m.away_team_id
  LEFT JOIN venues v ON v.id = m.venue_id
`;

function mapMatchRow(row: Record<string, unknown>): MatchDto {
  const venueId = toNullableNum(row.venue_id);
  const awayTeamId = toNullableNum(row.away_team_id);

  return {
    id: toNum(row.id),
    groupId: toNum(row.group_id),
    groupName: String(row.group_name),
    competitionName: String(row.competition_name),
    category: String(row.category),
    gender: String(row.gender) as GenderType,
    organizationCode: String(row.organization_code),
    organizationName: String(row.organization_name),
    territory: String(row.territory),
    roundNumber: toNullableNum(row.round_number),
    roundLabel: row.round_label ? String(row.round_label) : null,
    matchNumber: row.match_number ? String(row.match_number) : null,
    matchDate: toIsoString(row.match_date),
    homeTeam: {
      id: toNum(row.home_team_id),
      name: String(row.home_team_name),
      clubName: row.home_club_name ? String(row.home_club_name) : null,
    },
    awayTeam:
      awayTeamId !== null && row.away_team_name
        ? {
            id: awayTeamId,
            name: String(row.away_team_name),
            clubName: row.away_club_name ? String(row.away_club_name) : null,
          }
        : null,
    venue:
      venueId !== null && row.venue_name
        ? {
            id: venueId,
            name: String(row.venue_name),
            address: row.venue_address ? String(row.venue_address) : null,
            city: row.venue_city ? String(row.venue_city) : null,
            province: row.venue_province ? String(row.venue_province) : null,
            lat: toNullableNum(row.venue_lat),
            lng: toNullableNum(row.venue_lng),
          }
        : null,
    isBye: toBool(row.is_bye),
    status: String(row.status) as MatchStatusType,
    homeSets: toNullableNum(row.home_sets),
    awaySets: toNullableNum(row.away_sets),
    setScores: parseJsonArray(row.set_scores),
    sourceMatchId: String(row.source_match_id),
    updatedAt: toIsoString(row.updated_at) ?? new Date().toISOString(),
  };
}

function mapStandingRow(row: Record<string, unknown>): StandingDto {
  return {
    id: toNum(row.id),
    groupId: toNum(row.group_id),
    teamId: toNum(row.team_id),
    teamName: String(row.team_name),
    clubName: row.club_name ? String(row.club_name) : null,
    rank: toNum(row.rank),
    points: toNum(row.points),
    played: toNum(row.played),
    won: toNum(row.won),
    lost: toNum(row.lost),
    setsWon: toNum(row.sets_won),
    setsLost: toNum(row.sets_lost),
    pointsWon: toNum(row.points_won),
    pointsLost: toNum(row.points_lost),
    penaltyPoints: toNum(row.penalty_points),
  };
}

function mapGroupRow(row: Record<string, unknown>): GroupSummaryDto {
  return {
    id: toNum(row.id),
    name: String(row.name),
    competitionId: toNum(row.competition_id),
    competitionName: String(row.competition_name),
    category: String(row.category),
    gender: String(row.gender) as GenderType,
    organizationId: toNum(row.organization_id),
    organizationCode: String(row.organization_code),
    organizationName: String(row.organization_name),
    territory: String(row.territory),
    seasonLabel: String(row.season_label),
    sourceUrl: String(row.source_url),
    lastScrapedAt: toIsoString(row.last_scraped_at),
    matchesCount: toNum(row.matches_count),
    teamsCount: toNum(row.teams_count),
  };
}

function romeDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getRomeOffsetMs(utcDate: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(utcDate);
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? "0");
  const hour = get("hour") === 24 ? 0 : get("hour");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour,
    get("minute"),
    get("second")
  );
  return asUtc - utcDate.getTime();
}

function romeMidnightUtc(dateKeyYmd: string): Date {
  const [y, m, d] = dateKeyYmd.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const offset = getRomeOffsetMs(guess);
  const adjusted = new Date(guess.getTime() - offset);
  const offset2 = getRomeOffsetMs(adjusted);
  return new Date(guess.getTime() - offset2);
}

function addDaysYmd(dateKeyYmd: string, days: number): string {
  const [y, m, d] = dateKeyYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return romeDateKey(dt);
}

function formatDbTimestamp(date: Date, dialect: DbDialect): Date | string {
  if (dialect === "postgresql") return date;
  return date.toISOString().replace("T", " ").replace("Z", "000");
}

function getWeekRangeRome(weekOffset: number): { startKey: string; endKey: string } {
  const now = new Date();
  const weekdayStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    weekday: "short",
  }).format(now);
  const map: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const dowFromMon = map[weekdayStr] ?? 0;
  const todayKey = romeDateKey(now);
  const mondayKey = addDaysYmd(todayKey, -dowFromMon + weekOffset * 7);
  const sundayKey = addDaysYmd(mondayKey, 6);
  return { startKey: mondayKey, endKey: sundayKey };
}

function getNextWeekendRange(): { startKey: string; endKey: string } {
  const now = new Date();
  const weekdayStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    weekday: "short",
  }).format(now);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dow = map[weekdayStr] ?? now.getDay();
  // Se oggi è sabato o domenica, considera questo weekend (da ven a lun); altrimenti prossimo sab-dom
  const daysToFri = dow === 0 ? -2 : dow === 6 ? -1 : 5 - dow;
  const start = new Date(now.getTime() + daysToFri * 86400_000);
  const end = new Date(start.getTime() + 3 * 86400_000);
  return { startKey: romeDateKey(start), endKey: romeDateKey(end) };
}

export async function getHealthStats(): Promise<{
  dialect: DbDialect;
  dbReady: boolean;
  location: string;
  counts: { groups: number; matches: number; teams: number; venues: number };
}> {
  const info = getDbInfo();
  if (!info.ready) {
    return {
      dialect: info.dialect,
      dbReady: false,
      location: info.location,
      counts: { groups: 0, matches: 0, teams: 0, venues: 0 },
    };
  }
  try {
    const db = await getDbClient();
    const rows = await db.query<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM groups) AS groups_count,
        (SELECT COUNT(*) FROM matches) AS matches_count,
        (SELECT COUNT(*) FROM teams) AS teams_count,
        (SELECT COUNT(*) FROM venues) AS venues_count
    `);
    const r = rows[0] ?? {};
    return {
      dialect: db.dialect,
      dbReady: true,
      location: info.location,
      counts: {
        groups: toNum(r.groups_count),
        matches: toNum(r.matches_count),
        teams: toNum(r.teams_count),
        venues: toNum(r.venues_count),
      },
    };
  } catch {
    return {
      dialect: info.dialect,
      dbReady: false,
      location: info.location,
      counts: { groups: 0, matches: 0, teams: 0, venues: 0 },
    };
  }
}

const DEFAULT_FEDERATIONS: { code: string; name: string }[] = [
  { code: "CSI", name: "Centro Sportivo Italiano" },
  { code: "FIPAV", name: "Federazione Italiana Pallavolo" },
  { code: "LEGAVOLLEY", name: "Lega Pallavolo Serie A" },
];

export async function getMatchFilterOptions(): Promise<MatchFilterOptionsDto> {
  const db = await getDbClient();
  const [orgs, comps] = await Promise.all([
    db.query<Record<string, unknown>>(
      `SELECT DISTINCT code, name, territory FROM organizations ORDER BY code, name`
    ),
    db.query<Record<string, unknown>>(
      `
      SELECT DISTINCT o.code AS organization_code, c.category, c.gender
      FROM competitions c
      JOIN organizations o ON o.id = c.organization_id
      ORDER BY o.code, c.category
      `
    ),
  ]);

  const orgMap = new Map<string, string>(
    DEFAULT_FEDERATIONS.map((f) => [f.code, f.name])
  );
  const territorySet = new Set<string>();
  for (const row of orgs) {
    const code = String(row.code).toUpperCase();
    if (!orgMap.has(code)) {
      orgMap.set(code, String(row.name));
    }
    territorySet.add(String(row.territory));
  }

  const categorySet = new Set<string>();
  const categoriesByOrgMap = new Map<string, Set<string>>();
  const genderSet = new Set<GenderType>();
  for (const row of comps) {
    const orgCode = String(row.organization_code).toUpperCase();
    const cat = String(row.category);
    categorySet.add(cat);
    if (!categoriesByOrgMap.has(orgCode)) {
      categoriesByOrgMap.set(orgCode, new Set());
    }
    categoriesByOrgMap.get(orgCode)!.add(cat);
    genderSet.add(String(row.gender) as GenderType);
  }

  const categoriesByOrg: Record<string, string[]> = {};
  for (const [orgCode, set] of categoriesByOrgMap.entries()) {
    categoriesByOrg[orgCode] = Array.from(set).sort((a, b) =>
      a.localeCompare(b, "it")
    );
  }

  return {
    organizations: Array.from(orgMap.entries()).map(([code, name]) => ({
      code,
      name,
    })),
    categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b, "it")),
    categoriesByOrg,
    territories: Array.from(territorySet).sort((a, b) =>
      a.localeCompare(b, "it")
    ),
    genders: Array.from(genderSet),
  };
}

export interface MatchQueryFilters {
  org?: string;
  orgs?: string[];
  category?: string;
  categories?: string[];
  gender?: string;
  region?: string;
  regions?: string[];
  territory?: string;
  territories?: string[];
  city?: string;
  cities?: string[];
  status?: string;
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  groupIds?: number[];
  teamIds?: number[];
  q?: string;
  limit?: number;
}

export async function listMatches(
  filters: MatchQueryFilters = {}
): Promise<MatchesResponseDto> {
  const db = await getDbClient();
  const clauses: string[] = ["s.is_active = $1"];
  const params: unknown[] = [true];

  const pushParam = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  const orgList = Array.from(
    new Set(
      [
        ...(filters.orgs ?? []),
        ...(filters.org ? [filters.org] : []),
      ]
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  );
  if (orgList.length === 1) {
    clauses.push(`UPPER(o.code) = ${pushParam(orgList[0])}`);
  } else if (orgList.length > 1) {
    const placeholders = orgList.map((code) => pushParam(code)).join(", ");
    clauses.push(`UPPER(o.code) IN (${placeholders})`);
  }

  const categoryList = Array.from(
    new Set(
      [
        ...(filters.categories ?? []),
        ...(filters.category ? [filters.category] : []),
      ]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  if (categoryList.length > 0) {
    const catParts: string[] = [];
    for (const cat of categoryList) {
      const lower = cat.toLowerCase();
      if (lower === "__giovanili__") {
        catParts.push(
          `(LOWER(c.category) LIKE '%under%' OR LOWER(c.category) LIKE '%u1%' OR LOWER(c.category) LIKE '%u2%' OR LOWER(c.category) LIKE '%giovan%' OR LOWER(c.category) LIKE '%ragazz%' OR LOWER(c.category) LIKE '%alliev%' OR LOWER(c.category) LIKE '%juniores%' OR LOWER(c.category) LIKE '%16 %' OR LOWER(c.category) LIKE '%18 %' OR LOWER(c.category) LIKE '%21 %')`
        );
      } else if (lower === "__serie_b__") {
        catParts.push(`LOWER(c.category) LIKE 'serie b%'`);
      } else if (lower === "__divisioni__") {
        catParts.push(`LOWER(c.category) LIKE '%divisione%'`);
      } else if (lower === "__open__") {
        catParts.push(
          `(UPPER(o.code) = 'CSI' AND NOT (LOWER(c.category) LIKE '%under%' OR LOWER(c.category) LIKE '%u1%' OR LOWER(c.category) LIKE '%u2%' OR LOWER(c.category) LIKE '%giovan%' OR LOWER(c.category) LIKE '%ragazz%' OR LOWER(c.category) LIKE '%alliev%' OR LOWER(c.category) LIKE '%junior%' OR LOWER(c.category) LIKE '%esordient%' OR LOWER(c.category) LIKE '%16 %' OR LOWER(c.category) LIKE '%18 %' OR LOWER(c.category) LIKE '%21 %'))`
        );
      } else if (lower === "__misto__") {
        catParts.push(`LOWER(c.category) LIKE '%mist%'`);
      } else {
        catParts.push(`LOWER(c.category) = LOWER(${pushParam(cat)})`);
      }
    }
    clauses.push(`(${catParts.join(" OR ")})`);
  }

  if (filters.gender) {
    clauses.push(`UPPER(c.gender) = UPPER(${pushParam(filters.gender)})`);
  }

  const regionList = Array.from(
    new Set(
      [...(filters.regions ?? []), ...(filters.region ? [filters.region] : [])]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  if (regionList.length > 0) {
    const regionTerritories = getTerritoriesForRegions(regionList);
    if (regionTerritories.length > 0) {
      const placeholders = regionTerritories
        .map((t) => `LOWER(${pushParam(t)})`)
        .join(", ");
      clauses.push(`LOWER(o.territory) IN (${placeholders})`);
    } else {
      clauses.push("1 = 0");
    }
  }

  const territoryList = Array.from(
    new Set(
      [
        ...(filters.territories ?? []),
        ...(filters.territory ? [filters.territory] : []),
      ]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  if (territoryList.length === 1) {
    clauses.push(`LOWER(o.territory) = LOWER(${pushParam(territoryList[0])})`);
  } else if (territoryList.length > 1) {
    const placeholders = territoryList
      .map((t) => `LOWER(${pushParam(t)})`)
      .join(", ");
    clauses.push(`LOWER(o.territory) IN (${placeholders})`);
  }

  const cityList = Array.from(
    new Set(
      [...(filters.cities ?? []), ...(filters.city ? [filters.city] : [])]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  if (cityList.length === 1) {
    clauses.push(`LOWER(COALESCE(v.city, '')) = LOWER(${pushParam(cityList[0])})`);
  } else if (cityList.length > 1) {
    const placeholders = cityList
      .map((ct) => `LOWER(${pushParam(ct)})`)
      .join(", ");
    clauses.push(`LOWER(COALESCE(v.city, '')) IN (${placeholders})`);
  }

  // Filtro periodo (this_week | next_week | custom)
  const periodKey = (filters.period || "all").toLowerCase();
  if (periodKey === "this_week") {
    const { startKey, endKey } = getWeekRangeRome(0);
    const p1 = pushParam(formatDbTimestamp(romeMidnightUtc(startKey), db.dialect));
    const p2 = pushParam(
      formatDbTimestamp(romeMidnightUtc(addDaysYmd(endKey, 1)), db.dialect)
    );
    clauses.push(`m.match_date >= ${p1} AND m.match_date < ${p2}`);
  } else if (periodKey === "next_week") {
    const { startKey, endKey } = getWeekRangeRome(1);
    const p1 = pushParam(formatDbTimestamp(romeMidnightUtc(startKey), db.dialect));
    const p2 = pushParam(
      formatDbTimestamp(romeMidnightUtc(addDaysYmd(endKey, 1)), db.dialect)
    );
    clauses.push(`m.match_date >= ${p1} AND m.match_date < ${p2}`);
  } else if (periodKey === "custom") {
    const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
    if (filters.dateFrom && ymdRe.test(filters.dateFrom)) {
      const p1 = pushParam(
        formatDbTimestamp(romeMidnightUtc(filters.dateFrom), db.dialect)
      );
      clauses.push(`m.match_date >= ${p1}`);
    }
    if (filters.dateTo && ymdRe.test(filters.dateTo)) {
      const p2 = pushParam(
        formatDbTimestamp(
          romeMidnightUtc(addDaysYmd(filters.dateTo, 1)),
          db.dialect
        )
      );
      clauses.push(`m.match_date < ${p2}`);
    }
  }

  const orFavoriteParts: string[] = [];
  if (filters.groupIds && filters.groupIds.length > 0) {
    const placeholders = filters.groupIds.map((id) => pushParam(id)).join(", ");
    orFavoriteParts.push(`m.group_id IN (${placeholders})`);
  }
  if (filters.teamIds && filters.teamIds.length > 0) {
    const placeholders = filters.teamIds.map((id) => pushParam(id)).join(", ");
    orFavoriteParts.push(
      `(m.home_team_id IN (${placeholders}) OR m.away_team_id IN (${placeholders}))`
    );
  }
  if (orFavoriteParts.length > 0) {
    clauses.push(`(${orFavoriteParts.join(" OR ")})`);
  }

  if (filters.q && filters.q.trim()) {
    const like = pushParam(`%${filters.q.trim().toLowerCase()}%`);
    clauses.push(`(
      LOWER(ht.name) LIKE ${like}
      OR LOWER(COALESCE(at.name, '')) LIKE ${like}
      OR LOWER(g.name) LIKE ${like}
      OR LOWER(c.name) LIKE ${like}
      OR LOWER(COALESCE(v.name, '')) LIKE ${like}
      OR LOWER(COALESCE(v.city, '')) LIKE ${like}
      OR LOWER(COALESCE(v.province, '')) LIKE ${like}
      OR LOWER(o.name) LIKE ${like}
      OR LOWER(o.territory) LIKE ${like}
    )`);
  }

  const todayKey = romeDateKey(new Date());
  const todayStart = formatDbTimestamp(romeMidnightUtc(todayKey), db.dialect);
  const todayEnd = formatDbTimestamp(
    romeMidnightUtc(addDaysYmd(todayKey, 1)),
    db.dialect
  );
  const { startKey: wkStartKey, endKey: wkEndKey } = getNextWeekendRange();
  const wkStart = formatDbTimestamp(romeMidnightUtc(wkStartKey), db.dialect);
  const wkEnd = formatDbTimestamp(
    romeMidnightUtc(addDaysYmd(wkEndKey, 1)),
    db.dialect
  );

  const baseWhere = clauses.join(" AND ");
  const baseJoins = `
    FROM matches m
    JOIN groups g ON g.id = m.group_id
    JOIN competitions c ON c.id = g.competition_id
    JOIN organizations o ON o.id = c.organization_id
    JOIN seasons s ON s.id = c.season_id
    JOIN teams ht ON ht.id = m.home_team_id
    LEFT JOIN teams at ON at.id = m.away_team_id
    LEFT JOIN venues v ON v.id = m.venue_id
  `;

  // 1. Aggregazione conteggi reali direttamente in SQL (senza caricare decine di migliaia di righe)
  const countParams = [...params];
  const pushCountParam = (val: unknown): string => {
    countParams.push(val);
    return `$${countParams.length}`;
  };
  const pTodayStart = pushCountParam(todayStart);
  const pTodayEnd = pushCountParam(todayEnd);
  const pWkStart = pushCountParam(wkStart);
  const pWkEnd = pushCountParam(wkEnd);
  const pTrue = pushCountParam(true);

  const countsSql = `
    SELECT
      COUNT(*) AS all_count,
      COALESCE(SUM(CASE WHEN m.match_date >= ${pTodayStart} AND m.match_date < ${pTodayEnd} THEN 1 ELSE 0 END), 0) AS today_count,
      COALESCE(SUM(CASE WHEN m.match_date >= ${pWkStart} AND m.match_date < ${pWkEnd} THEN 1 ELSE 0 END), 0) AS weekend_count,
      COALESCE(SUM(CASE WHEN m.status IN ('SCHEDULED', 'LIVE') THEN 1 ELSE 0 END), 0) AS upcoming_count,
      COALESCE(SUM(CASE WHEN m.status = 'FINISHED' THEN 1 ELSE 0 END), 0) AS recent_count,
      COALESCE(SUM(CASE WHEN m.status IN ('POSTPONED', 'TBD') OR m.is_bye = ${pTrue} THEN 1 ELSE 0 END), 0) AS postponed_tbd_count
    ${baseJoins}
    WHERE ${baseWhere}
  `;

  // 2. Query paginata con filtro stato + ORDER BY + LIMIT in SQL
  const listClauses = [...clauses];
  const listParams = [...params];
  const pushListParam = (val: unknown): string => {
    listParams.push(val);
    return `$${listParams.length}`;
  };

  const statusKey = (filters.status || "all").toLowerCase();
  if (statusKey === "today") {
    const s1 = pushListParam(todayStart);
    const s2 = pushListParam(todayEnd);
    listClauses.push(`m.match_date >= ${s1} AND m.match_date < ${s2}`);
  } else if (statusKey === "weekend") {
    const s1 = pushListParam(wkStart);
    const s2 = pushListParam(wkEnd);
    listClauses.push(`m.match_date >= ${s1} AND m.match_date < ${s2}`);
  } else if (statusKey === "recent") {
    listClauses.push(`m.status = 'FINISHED'`);
  } else if (statusKey === "upcoming") {
    listClauses.push(`m.status IN ('SCHEDULED', 'LIVE')`);
  } else if (statusKey === "postponed_tbd") {
    const tVal = pushListParam(true);
    listClauses.push(`(m.status IN ('POSTPONED', 'TBD') OR m.is_bye = ${tVal})`);
  } else if (statusKey !== "all") {
    listClauses.push(`m.status = ${pushListParam(statusKey.toUpperCase())}`);
  }

  let orderBySql: string;
  if (statusKey === "recent") {
    orderBySql = `
      CASE WHEN m.match_date IS NULL THEN 1 ELSE 0 END ASC,
      m.match_date DESC,
      m.id DESC
    `;
  } else if (statusKey === "all") {
    orderBySql = `
      CASE
        WHEN m.status = 'LIVE' THEN 0
        WHEN m.status = 'SCHEDULED' THEN 1
        WHEN m.status = 'FINISHED' THEN 2
        ELSE 3
      END ASC,
      CASE WHEN m.match_date IS NULL THEN 1 ELSE 0 END ASC,
      CASE WHEN m.status != 'FINISHED' THEN m.match_date END ASC,
      CASE WHEN m.status = 'FINISHED' THEN m.match_date END DESC,
      m.id ASC
    `;
  } else {
    orderBySql = `
      CASE WHEN m.status = 'LIVE' THEN 0 ELSE 1 END ASC,
      CASE WHEN m.match_date IS NULL THEN 1 ELSE 0 END ASC,
      m.match_date ASC,
      m.id ASC
    `;
  }

  const limit = filters.limit && filters.limit > 0 ? filters.limit : 100;
  const pLimit = pushListParam(limit);

  const listSql = `
    ${MATCH_SELECT}
    WHERE ${listClauses.join(" AND ")}
    ORDER BY ${orderBySql}
    LIMIT ${pLimit}
  `;

  const [countRows, rows, filterOptions] = await Promise.all([
    db.query<Record<string, unknown>>(countsSql, countParams),
    db.query<Record<string, unknown>>(listSql, listParams),
    getMatchFilterOptions(),
  ]);

  const cRow = countRows[0] ?? {};
  const counts: MatchCountsDto = {
    all: toNum(cRow.all_count),
    today: toNum(cRow.today_count),
    upcoming: toNum(cRow.upcoming_count),
    recent: toNum(cRow.recent_count),
    postponedTbd: toNum(cRow.postponed_tbd_count),
    weekend: toNum(cRow.weekend_count),
  };

  let total = counts.all;
  if (statusKey === "today") total = counts.today;
  else if (statusKey === "weekend") total = counts.weekend;
  else if (statusKey === "recent") total = counts.recent;
  else if (statusKey === "upcoming") total = counts.upcoming;
  else if (statusKey === "postponed_tbd") total = counts.postponedTbd;
  else if (statusKey !== "all") total = rows.length;

  return {
    matches: rows.map(mapMatchRow),
    total,
    counts,
    filterOptions,
  };
}

export async function listGroups(filters: {
  org?: string;
  gender?: string;
  territory?: string;
  q?: string;
} = {}): Promise<GroupSummaryDto[]> {
  const db = await getDbClient();
  const clauses: string[] = ["s.is_active = $1"];
  const params: unknown[] = [true];

  const pushParam = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.org) {
    clauses.push(`UPPER(o.code) = UPPER(${pushParam(filters.org)})`);
  }
  if (filters.gender) {
    clauses.push(`UPPER(c.gender) = UPPER(${pushParam(filters.gender)})`);
  }
  if (filters.territory) {
    clauses.push(`LOWER(o.territory) = LOWER(${pushParam(filters.territory)})`);
  }
  if (filters.q && filters.q.trim()) {
    const like = pushParam(`%${filters.q.trim().toLowerCase()}%`);
    clauses.push(`(
      LOWER(g.name) LIKE ${like}
      OR LOWER(c.name) LIKE ${like}
      OR LOWER(c.category) LIKE ${like}
      OR LOWER(o.name) LIKE ${like}
    )`);
  }

  const rows = await db.query<Record<string, unknown>>(
    `
    SELECT
      g.id,
      g.name,
      g.source_url,
      g.last_scraped_at,
      c.id AS competition_id,
      c.name AS competition_name,
      c.category,
      c.gender,
      o.id AS organization_id,
      o.code AS organization_code,
      o.name AS organization_name,
      o.territory,
      s.label AS season_label,
      COALESCE(mc.matches_count, 0) AS matches_count,
      COALESCE(sc.teams_count, 0) AS teams_count
    FROM groups g
    JOIN competitions c ON c.id = g.competition_id
    JOIN organizations o ON o.id = c.organization_id
    JOIN seasons s ON s.id = c.season_id
    LEFT JOIN (
      SELECT group_id, COUNT(*) AS matches_count
      FROM matches
      GROUP BY group_id
    ) mc ON mc.group_id = g.id
    LEFT JOIN (
      SELECT group_id, COUNT(*) AS teams_count
      FROM standings
      GROUP BY group_id
    ) sc ON sc.group_id = g.id
    WHERE ${clauses.join(" AND ")}
    ORDER BY o.code ASC, o.territory ASC, c.name ASC, g.name ASC
    `,
    params
  );

  return rows.map(mapGroupRow);
}

function inferPhaseOrder(roundLabel: string): number {
  const lower = roundLabel.toLowerCase();
  if (lower.includes("andata")) return 0;
  if (lower.includes("ritorno")) return 1;
  if (lower.includes("playoff") || lower.includes("finale")) return 2;
  return 0;
}

function groupMatchesByRound(matches: MatchDto[]): RoundMatchesDto[] {
  const buckets = new Map<
    string,
    RoundMatchesDto & { earliestTs: number; phaseOrder: number }
  >();

  for (const match of matches) {
    const key =
      match.roundLabel ||
      (match.roundNumber ? `Giornata ${match.roundNumber}` : "Calendario");
    const ts = match.matchDate
      ? new Date(match.matchDate).getTime()
      : Number.POSITIVE_INFINITY;
    const validTs = Number.isNaN(ts) ? Number.POSITIVE_INFINITY : ts;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        roundKey: key,
        roundLabel: key,
        roundNumber: match.roundNumber,
        matches: [],
        earliestTs: validTs,
        phaseOrder: inferPhaseOrder(key),
      };
      buckets.set(key, bucket);
    } else if (validTs < bucket.earliestTs) {
      bucket.earliestTs = validTs;
    }
    bucket.matches.push(match);
  }

  const ordered = Array.from(buckets.values()).sort((a, b) => {
    if (a.earliestTs !== b.earliestTs) {
      return a.earliestTs - b.earliestTs;
    }
    if (a.phaseOrder !== b.phaseOrder) {
      return a.phaseOrder - b.phaseOrder;
    }
    return (a.roundNumber ?? 999) - (b.roundNumber ?? 999);
  });

  return ordered.map(({ roundKey, roundLabel, roundNumber, matches: roundMatches }) => ({
    roundKey,
    roundLabel,
    roundNumber,
    matches: roundMatches,
  }));
}

function quotient(num: number, den: number): number {
  if (den === 0) return num > 0 ? Number.POSITIVE_INFINITY : 0;
  return num / den;
}

function sortStandingsOfficial(rows: StandingDto[]): StandingDto[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    const qsDiff = quotient(b.setsWon, b.setsLost) - quotient(a.setsWon, a.setsLost);
    if (qsDiff !== 0) return qsDiff;
    const qpDiff =
      quotient(b.pointsWon, b.pointsLost) - quotient(a.pointsWon, a.pointsLost);
    if (qpDiff !== 0) return qpDiff;
    return a.teamName.localeCompare(b.teamName, "it");
  });
  return sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export async function getGroupDetail(groupId: number): Promise<GroupDetailDto | null> {
  const db = await getDbClient();
  const groupRows = await db.query<Record<string, unknown>>(
    `
    SELECT
      g.id,
      g.name,
      g.source_url,
      g.last_scraped_at,
      c.id AS competition_id,
      c.name AS competition_name,
      c.category,
      c.gender,
      o.id AS organization_id,
      o.code AS organization_code,
      o.name AS organization_name,
      o.territory,
      s.label AS season_label,
      (SELECT COUNT(*) FROM matches m WHERE m.group_id = g.id) AS matches_count,
      (SELECT COUNT(*) FROM standings st WHERE st.group_id = g.id) AS teams_count
    FROM groups g
    JOIN competitions c ON c.id = g.competition_id
    JOIN organizations o ON o.id = c.organization_id
    JOIN seasons s ON s.id = c.season_id
    WHERE g.id = $1
    LIMIT 1
    `,
    [groupId]
  );

  if (groupRows.length === 0) return null;

  const [standingRows, matchRows] = await Promise.all([
    db.query<Record<string, unknown>>(
      `
      SELECT st.*, t.name AS team_name, t.club_name
      FROM standings st
      JOIN teams t ON t.id = st.team_id
      WHERE st.group_id = $1
      ORDER BY st.rank ASC, st.points DESC, st.sets_won DESC
      `,
      [groupId]
    ),
    db.query<Record<string, unknown>>(
      `
      ${MATCH_SELECT}
      WHERE m.group_id = $1
      ORDER BY
        CASE WHEN m.match_date IS NULL THEN 1 ELSE 0 END ASC,
        m.match_date ASC,
        m.id ASC
      `,
      [groupId]
    ),
  ]);

  const matches = matchRows.map(mapMatchRow);
  return {
    group: mapGroupRow(groupRows[0]),
    standings: sortStandingsOfficial(standingRows.map(mapStandingRow)),
    matches,
    rounds: groupMatchesByRound(matches),
  };
}

export async function getTeamDetail(teamId: number): Promise<TeamDetailDto | null> {
  const db = await getDbClient();
  const teamRows = await db.query<Record<string, unknown>>(
    `
    SELECT
      t.id,
      t.name,
      t.club_name,
      o.code AS organization_code,
      o.name AS organization_name,
      o.territory,
      s.label AS season_label,
      c.id AS competition_id,
      c.name AS competition_name,
      c.category,
      c.gender,
      (
        SELECT m.group_id
        FROM matches m
        WHERE m.home_team_id = t.id OR m.away_team_id = t.id
        LIMIT 1
      ) AS group_id
    FROM teams t
    JOIN organizations o ON o.id = t.organization_id
    JOIN seasons s ON s.id = t.season_id
    JOIN competitions c ON c.id = t.competition_id
    WHERE t.id = $1
    LIMIT 1
    `,
    [teamId]
  );

  if (teamRows.length === 0) return null;
  const t = teamRows[0];
  let groupId = toNullableNum(t.group_id);
  let groupName: string | null = null;

  const [standingRows, matchRows] = await Promise.all([
    db.query<Record<string, unknown>>(
      `
      SELECT st.*, t.name AS team_name, t.club_name, g.name AS group_name
      FROM standings st
      JOIN teams t ON t.id = st.team_id
      JOIN groups g ON g.id = st.group_id
      WHERE st.team_id = $1
      LIMIT 1
      `,
      [teamId]
    ),
    db.query<Record<string, unknown>>(
      `
      ${MATCH_SELECT}
      WHERE m.home_team_id = $1 OR m.away_team_id = $1
      ORDER BY m.match_date ASC, COALESCE(m.round_number, 999) ASC, m.id ASC
      `,
      [teamId]
    ),
  ]);

  if (standingRows.length > 0) {
    groupId = toNum(standingRows[0].group_id);
    groupName = String(standingRows[0].group_name);
  } else if (matchRows.length > 0) {
    groupId = toNum(matchRows[0].group_id);
    groupName = String(matchRows[0].group_name);
  }

  return {
    team: {
      id: toNum(t.id),
      name: String(t.name),
      clubName: t.club_name ? String(t.club_name) : null,
      organizationCode: String(t.organization_code),
      organizationName: String(t.organization_name),
      territory: String(t.territory),
      seasonLabel: String(t.season_label),
      competitionId: toNum(t.competition_id),
      competitionName: String(t.competition_name),
      category: String(t.category),
      gender: String(t.gender) as GenderType,
      groupId,
      groupName,
    },
    standing: standingRows.length > 0 ? mapStandingRow(standingRows[0]) : null,
    matches: matchRows.map(mapMatchRow),
  };
}

export async function getMatchById(matchId: number): Promise<MatchDto | null> {
  const db = await getDbClient();
  const rows = await db.query<Record<string, unknown>>(
    `${MATCH_SELECT} WHERE m.id = $1 LIMIT 1`,
    [matchId]
  );
  if (rows.length === 0) return null;
  return mapMatchRow(rows[0]);
}

export async function globalSearch(query: string): Promise<SearchResultDto> {
  const q = query.trim();
  if (!q) {
    return {
      query: "",
      teams: [],
      groups: [],
      venues: [],
      organizations: [],
    };
  }

  const db = await getDbClient();
  const like = `%${q.toLowerCase()}%`;

  const [teamRows, groups, venueRows, orgRows] = await Promise.all([
    db.query<Record<string, unknown>>(
      `
      SELECT
        t.id,
        t.name,
        t.club_name,
        c.name AS competition_name,
        o.code AS organization_code,
        (
          SELECT g.id FROM groups g
          JOIN matches m ON m.group_id = g.id
          WHERE m.home_team_id = t.id OR m.away_team_id = t.id
          LIMIT 1
        ) AS group_id,
        (
          SELECT g.name FROM groups g
          JOIN matches m ON m.group_id = g.id
          WHERE m.home_team_id = t.id OR m.away_team_id = t.id
          LIMIT 1
        ) AS group_name
      FROM teams t
      JOIN competitions c ON c.id = t.competition_id
      JOIN organizations o ON o.id = t.organization_id
      WHERE LOWER(t.name) LIKE $1 OR LOWER(COALESCE(t.club_name, '')) LIKE $1
      ORDER BY t.name ASC
      LIMIT 20
      `,
      [like]
    ),
    listGroups({ q }),
    db.query<Record<string, unknown>>(
      `
      SELECT id, name, address, city, province, lat, lng
      FROM venues
      WHERE LOWER(name) LIKE $1
         OR LOWER(COALESCE(address, '')) LIKE $1
         OR LOWER(COALESCE(city, '')) LIKE $1
      ORDER BY name ASC
      LIMIT 20
      `,
      [like]
    ),
    db.query<Record<string, unknown>>(
      `
      SELECT id, code, name, territory
      FROM organizations
      WHERE LOWER(name) LIKE $1 OR LOWER(code) LIKE $1 OR LOWER(territory) LIKE $1
      ORDER BY code, name
      LIMIT 15
      `,
      [like]
    ),
  ]);

  const venues: VenueDto[] = venueRows.map((v) => ({
    id: toNum(v.id),
    name: String(v.name),
    address: v.address ? String(v.address) : null,
    city: v.city ? String(v.city) : null,
    province: v.province ? String(v.province) : null,
    lat: toNullableNum(v.lat),
    lng: toNullableNum(v.lng),
  }));

  return {
    query: q,
    teams: teamRows.map((t) => ({
      id: toNum(t.id),
      name: String(t.name),
      clubName: t.club_name ? String(t.club_name) : null,
      competitionName: String(t.competition_name),
      organizationCode: String(t.organization_code),
      groupId: toNullableNum(t.group_id),
      groupName: t.group_name ? String(t.group_name) : null,
    })),
    groups: groups.slice(0, 20),
    venues,
    organizations: orgRows.map((o) => ({
      id: toNum(o.id),
      code: String(o.code),
      name: String(o.name),
      territory: String(o.territory),
    })),
  };
}

function buildEventSummary(row: Record<string, unknown>): {
  title: string;
  subtitle: string;
} {
  const eventType = String(row.event_type);
  const homeName = String(row.home_team_name);
  const awayName = row.away_team_name ? String(row.away_team_name) : "Riposa";
  const matchup = `${homeName} vs ${awayName}`;
  const payload = parseJsonObject(row.payload);

  if (eventType === "RESULT_PUBLISHED") {
    const homeSets = toNullableNum(row.home_sets);
    const awaySets = toNullableNum(row.away_sets);
    const score =
      homeSets !== null && awaySets !== null
        ? `${homeSets}-${awaySets}`
        : String(payload.new_score ?? "");
    return {
      title: `Risultato finale ${score}`.trim(),
      subtitle: matchup,
    };
  }
  if (eventType === "POSTPONED") {
    return {
      title: "Partita rinviata",
      subtitle: matchup,
    };
  }
  if (eventType === "TIME_CHANGED") {
    return {
      title: "Variazione data/orario",
      subtitle: matchup,
    };
  }
  if (eventType === "VENUE_CHANGED") {
    return {
      title: "Cambio palestra",
      subtitle: matchup,
    };
  }
  return {
    title: "Aggiornamento gara",
    subtitle: matchup,
  };
}

export async function listNotifications(options: {
  teamIds?: number[];
  groupIds?: number[];
  limit?: number;
} = {}): Promise<NotificationEventDto[]> {
  const db = await getDbClient();
  const clauses: string[] = [];
  const params: unknown[] = [];

  const pushParam = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  const favFilters: string[] = [];
  if (options.teamIds && options.teamIds.length > 0) {
    const placeholders = options.teamIds.map((id) => pushParam(id)).join(", ");
    favFilters.push(
      `(m.home_team_id IN (${placeholders}) OR m.away_team_id IN (${placeholders}))`
    );
  }
  if (options.groupIds && options.groupIds.length > 0) {
    const placeholders = options.groupIds.map((id) => pushParam(id)).join(", ");
    favFilters.push(`m.group_id IN (${placeholders})`);
  }
  if (favFilters.length > 0) {
    clauses.push(`(${favFilters.join(" OR ")})`);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const limit = options.limit && options.limit > 0 ? options.limit : 25;
  const limitParam = pushParam(limit);

  const rows = await db.query<Record<string, unknown>>(
    `
    SELECT
      me.id,
      me.match_id,
      me.event_type,
      me.payload,
      me.created_at,
      m.group_id,
      m.home_team_id,
      m.away_team_id,
      m.home_sets,
      m.away_sets,
      ht.name AS home_team_name,
      at.name AS away_team_name,
      g.name AS group_name,
      o.code AS organization_code
    FROM match_events me
    JOIN matches m ON m.id = me.match_id
    JOIN teams ht ON ht.id = m.home_team_id
    LEFT JOIN teams at ON at.id = m.away_team_id
    JOIN groups g ON g.id = m.group_id
    JOIN competitions c ON c.id = g.competition_id
    JOIN organizations o ON o.id = c.organization_id
    ${whereSql}
    ORDER BY me.created_at DESC, me.id DESC
    LIMIT ${limitParam}
    `,
    params
  );

  return rows.map((row) => {
    const { title, subtitle } = buildEventSummary(row);
    return {
      id: toNum(row.id),
      matchId: toNum(row.match_id),
      eventType: String(row.event_type),
      payload: parseJsonObject(row.payload),
      createdAt: toIsoString(row.created_at) ?? new Date().toISOString(),
      title,
      subtitle,
      groupId: toNum(row.group_id),
      groupName: String(row.group_name),
      organizationCode: String(row.organization_code),
      homeTeamId: toNum(row.home_team_id),
      awayTeamId: toNullableNum(row.away_team_id),
    };
  });
}

export async function listMapVenues(filters: {
  org?: string;
  territory?: string;
  groupId?: number;
  q?: string;
} = {}): Promise<MapVenuesResponseDto> {
  const db = await getDbClient();
  const clauses: string[] = ["s.is_active = $1", "m.venue_id IS NOT NULL"];
  const params: unknown[] = [true];

  const pushParam = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.org) {
    clauses.push(`UPPER(o.code) = UPPER(${pushParam(filters.org)})`);
  }
  if (filters.territory) {
    clauses.push(`LOWER(o.territory) = LOWER(${pushParam(filters.territory)})`);
  }
  if (filters.groupId && filters.groupId > 0) {
    clauses.push(`m.group_id = ${pushParam(filters.groupId)}`);
  }
  if (filters.q && filters.q.trim()) {
    const like = pushParam(`%${filters.q.trim().toLowerCase()}%`);
    clauses.push(`(
      LOWER(v.name) LIKE ${like}
      OR LOWER(COALESCE(v.city, '')) LIKE ${like}
      OR LOWER(COALESCE(v.address, '')) LIKE ${like}
      OR LOWER(COALESCE(v.province, '')) LIKE ${like}
      OR LOWER(o.territory) LIKE ${like}
    )`);
  }

  const baseWhere = clauses.join(" AND ");
  const [totalVenueRows, rows, groups] = await Promise.all([
    db.query<Record<string, unknown>>(
      `
      SELECT COUNT(DISTINCT m.venue_id) AS total_venues
      FROM matches m
      JOIN venues v ON v.id = m.venue_id
      JOIN groups g ON g.id = m.group_id
      JOIN competitions c ON c.id = g.competition_id
      JOIN organizations o ON o.id = c.organization_id
      JOIN seasons s ON s.id = c.season_id
      WHERE ${baseWhere}
      `,
      params
    ),
    db.query<Record<string, unknown>>(
      `
      SELECT
        v.id AS venue_id,
        v.name AS venue_name,
        v.address AS venue_address,
        v.city AS venue_city,
        v.province AS venue_province,
        v.lat AS venue_lat,
        v.lng AS venue_lng,
        m.id AS match_id,
        m.group_id,
        g.name AS group_name,
        c.name AS competition_name,
        c.category,
        o.code AS organization_code,
        m.match_date,
        m.status,
        ht.name AS home_team_name,
        at.name AS away_team_name,
        m.home_sets,
        m.away_sets
      FROM matches m
      JOIN venues v ON v.id = m.venue_id
      JOIN groups g ON g.id = m.group_id
      JOIN competitions c ON c.id = g.competition_id
      JOIN organizations o ON o.id = c.organization_id
      JOIN seasons s ON s.id = c.season_id
      JOIN teams ht ON ht.id = m.home_team_id
      LEFT JOIN teams at ON at.id = m.away_team_id
      WHERE ${baseWhere}
        AND v.lat IS NOT NULL
        AND v.lng IS NOT NULL
      ORDER BY
        CASE WHEN m.match_date IS NULL THEN 1 ELSE 0 END ASC,
        m.match_date ASC,
        m.id ASC
      `,
      params
    ),
    listGroups({ org: filters.org, territory: filters.territory }),
  ]);

  interface VenueAccumulator {
    venue: VenueDto;
    orgCounts: Map<string, number>;
    groupIdSet: Set<number>;
    upcomingMatches: MapVenueMatchDto[];
    recentMatches: MapVenueMatchDto[];
    totalMatchesCount: number;
  }

  const venueMap = new Map<number, VenueAccumulator>();

  for (const row of rows) {
    const venueId = toNum(row.venue_id);
    let acc = venueMap.get(venueId);
    if (!acc) {
      acc = {
        venue: {
          id: venueId,
          name: String(row.venue_name),
          address: row.venue_address ? String(row.venue_address) : null,
          city: row.venue_city ? String(row.venue_city) : null,
          province: row.venue_province ? String(row.venue_province) : null,
          lat: toNullableNum(row.venue_lat),
          lng: toNullableNum(row.venue_lng),
        },
        orgCounts: new Map(),
        groupIdSet: new Set(),
        upcomingMatches: [],
        recentMatches: [],
        totalMatchesCount: 0,
      };
      venueMap.set(venueId, acc);
    }

    const orgCode = String(row.organization_code).toUpperCase();
    acc.orgCounts.set(orgCode, (acc.orgCounts.get(orgCode) ?? 0) + 1);
    acc.groupIdSet.add(toNum(row.group_id));
    acc.totalMatchesCount++;

    const status = String(row.status) as MatchStatusType;
    const matchDto: MapVenueMatchDto = {
      id: toNum(row.match_id),
      groupId: toNum(row.group_id),
      groupName: String(row.group_name),
      competitionName: String(row.competition_name),
      category: String(row.category),
      organizationCode: orgCode,
      matchDate: toIsoString(row.match_date),
      status,
      homeTeamName: String(row.home_team_name),
      awayTeamName: row.away_team_name ? String(row.away_team_name) : null,
      homeSets: toNullableNum(row.home_sets),
      awaySets: toNullableNum(row.away_sets),
    };

    if (status === "LIVE" || status === "SCHEDULED") {
      acc.upcomingMatches.push(matchDto);
    } else if (status === "FINISHED") {
      acc.recentMatches.push(matchDto);
    }
  }

  const totalVenues = toNum(totalVenueRows[0]?.total_venues ?? venueMap.size);
  const mappedVenues: MapVenueDto[] = [];
  const activeOrgFilter = filters.org?.trim().toUpperCase();

  for (const acc of venueMap.values()) {
    if (acc.venue.lat === null || acc.venue.lng === null) {
      continue;
    }

    const sortedOrgs = Array.from(acc.orgCounts.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    });

    const primaryOrgCode =
      activeOrgFilter && acc.orgCounts.has(activeOrgFilter)
        ? activeOrgFilter
        : sortedOrgs[0]?.[0] ?? "CSI";

    const recentDesc = [...acc.recentMatches]
      .sort((a, b) => {
        const ta = a.matchDate ? new Date(a.matchDate).getTime() : 0;
        const tb = b.matchDate ? new Date(b.matchDate).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 3);

    mappedVenues.push({
      ...acc.venue,
      lat: acc.venue.lat,
      lng: acc.venue.lng,
      organizationCodes: sortedOrgs.map(([code]) => code),
      primaryOrgCode,
      groupIds: Array.from(acc.groupIdSet),
      upcomingMatchesCount: acc.upcomingMatches.length,
      totalMatchesCount: acc.totalMatchesCount,
      upcomingMatches: acc.upcomingMatches.slice(0, 6),
      recentMatches: recentDesc,
    });
  }

  mappedVenues.sort((a, b) => {
    if (b.upcomingMatchesCount !== a.upcomingMatchesCount) {
      return b.upcomingMatchesCount - a.upcomingMatchesCount;
    }
    if (b.totalMatchesCount !== a.totalMatchesCount) {
      return b.totalMatchesCount - a.totalMatchesCount;
    }
    return a.name.localeCompare(b.name, "it");
  });

  return {
    venues: mappedVenues,
    totalGeocoded: mappedVenues.length,
    totalVenues,
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      competitionName: g.competitionName,
      organizationCode: g.organizationCode,
    })),
  };
}

export async function createFeedback(input: {
  category: string;
  message: string;
  pageUrl: string | null;
  contact: string | null;
  userAgent: string | null;
}): Promise<{ id: number | null }> {
  const db = await getDbClient();
  if (db.dialect === "postgresql") {
    const res = await db.execute(
      `
      INSERT INTO feedback (category, message, page_url, contact, user_agent, status)
      VALUES ($1, $2, $3, $4, $5, 'NEW')
      RETURNING id
      `,
      [input.category, input.message, input.pageUrl, input.contact, input.userAgent]
    );
    return { id: res.lastInsertRowid ?? null };
  }

  const res = await db.execute(
    `
    INSERT INTO feedback (category, message, page_url, contact, user_agent, status)
    VALUES ($1, $2, $3, $4, $5, 'NEW')
    `,
    [input.category, input.message, input.pageUrl, input.contact, input.userAgent]
  );
  return { id: res.lastInsertRowid ?? null };
}

export async function listTeamsDirectory(filters: {
  q?: string;
  org?: string;
  territory?: string;
  limit?: number;
} = {}): Promise<{ teams: TeamDirectoryItemDto[]; total: number }> {
  const db = await getDbClient();
  const clauses: string[] = ["s.is_active = $1"];
  const params: unknown[] = [true];

  const pushParam = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.org) {
    clauses.push(`UPPER(o.code) = UPPER(${pushParam(filters.org)})`);
  }
  if (filters.territory) {
    clauses.push(`LOWER(o.territory) = LOWER(${pushParam(filters.territory)})`);
  }
  if (filters.q && filters.q.trim()) {
    const like = pushParam(`%${filters.q.trim().toLowerCase()}%`);
    clauses.push(`(
      LOWER(t.name) LIKE ${like}
      OR LOWER(COALESCE(t.club_name, '')) LIKE ${like}
      OR LOWER(c.name) LIKE ${like}
      OR LOWER(c.category) LIKE ${like}
      OR LOWER(o.territory) LIKE ${like}
    )`);
  }

  const baseWhere = clauses.join(" AND ");
  const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 120) : 60;
  const listParams = [...params, limit];
  const pLimit = `$${listParams.length}`;

  const [countRows, rows] = await Promise.all([
    db.query<Record<string, unknown>>(
      `
      SELECT COUNT(*) AS cnt
      FROM teams t
      JOIN organizations o ON o.id = t.organization_id
      JOIN seasons s ON s.id = t.season_id
      JOIN competitions c ON c.id = t.competition_id
      WHERE ${baseWhere}
      `,
      params
    ),
    db.query<Record<string, unknown>>(
      `
      SELECT
        t.id,
        t.name,
        t.club_name,
        o.code AS organization_code,
        o.name AS organization_name,
        o.territory,
        c.name AS competition_name,
        c.category,
        c.gender,
        sg.group_id,
        g.name AS group_name
      FROM teams t
      JOIN organizations o ON o.id = t.organization_id
      JOIN seasons s ON s.id = t.season_id
      JOIN competitions c ON c.id = t.competition_id
      LEFT JOIN (
        SELECT team_id, MIN(group_id) AS group_id
        FROM standings
        GROUP BY team_id
      ) sg ON sg.team_id = t.id
      LEFT JOIN groups g ON g.id = sg.group_id
      WHERE ${baseWhere}
      ORDER BY t.name ASC, o.territory ASC
      LIMIT ${pLimit}
      `,
      listParams
    ),
  ]);

  return {
    total: toNum(countRows[0]?.cnt ?? rows.length),
    teams: rows.map((row) => ({
      id: toNum(row.id),
      name: String(row.name),
      clubName: row.club_name ? String(row.club_name) : null,
      organizationCode: String(row.organization_code),
      organizationName: String(row.organization_name),
      territory: String(row.territory),
      competitionName: String(row.competition_name),
      category: String(row.category),
      gender: String(row.gender) as GenderType,
      groupId: toNullableNum(row.group_id),
      groupName: row.group_name ? String(row.group_name) : null,
    })),
  };
}

export async function getFilterFacets(options: {
  scope: "matches" | "groups";
  status?: string;
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  orgs?: string[];
  gender?: string;
  categories?: string[];
  regions?: string[];
  territories?: string[];
  cities?: string[];
  teamIds?: number[];
  q?: string;
}): Promise<FilterFacetsResponseDto> {
  const db = await getDbClient();
  const clauses: string[] = ["s.is_active = $1"];
  const params: unknown[] = [true];
  const pushParam = (val: unknown): string => {
    params.push(val);
    return `$${params.length}`;
  };

  if (options.scope === "matches") {
    const statusKey = (options.status || "upcoming").toLowerCase();
    if (statusKey === "upcoming") {
      clauses.push(`m.status IN ('SCHEDULED', 'LIVE')`);
    } else if (statusKey === "recent") {
      clauses.push(`m.status = 'FINISHED'`);
    } else if (statusKey === "postponed_tbd") {
      const tVal = pushParam(true);
      clauses.push(`(m.status IN ('POSTPONED', 'TBD') OR m.is_bye = ${tVal})`);
    }

    const periodKey = (options.period || "all").toLowerCase();
    if (periodKey === "this_week") {
      const { startKey, endKey } = getWeekRangeRome(0);
      const p1 = pushParam(formatDbTimestamp(romeMidnightUtc(startKey), db.dialect));
      const p2 = pushParam(
        formatDbTimestamp(romeMidnightUtc(addDaysYmd(endKey, 1)), db.dialect)
      );
      clauses.push(`m.match_date >= ${p1} AND m.match_date < ${p2}`);
    } else if (periodKey === "next_week") {
      const { startKey, endKey } = getWeekRangeRome(1);
      const p1 = pushParam(formatDbTimestamp(romeMidnightUtc(startKey), db.dialect));
      const p2 = pushParam(
        formatDbTimestamp(romeMidnightUtc(addDaysYmd(endKey, 1)), db.dialect)
      );
      clauses.push(`m.match_date >= ${p1} AND m.match_date < ${p2}`);
    } else if (periodKey === "custom") {
      const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
      if (options.dateFrom && ymdRe.test(options.dateFrom)) {
        const p1 = pushParam(
          formatDbTimestamp(romeMidnightUtc(options.dateFrom), db.dialect)
        );
        clauses.push(`m.match_date >= ${p1}`);
      }
      if (options.dateTo && ymdRe.test(options.dateTo)) {
        const p2 = pushParam(
          formatDbTimestamp(
            romeMidnightUtc(addDaysYmd(options.dateTo, 1)),
            db.dialect
          )
        );
        clauses.push(`m.match_date < ${p2}`);
      }
    }

    if (options.teamIds && options.teamIds.length > 0) {
      const ph = options.teamIds.map((id) => pushParam(id)).join(", ");
      clauses.push(`(m.home_team_id IN (${ph}) OR m.away_team_id IN (${ph}))`);
    }

    if (options.q && options.q.trim()) {
      const like = pushParam(`%${options.q.trim().toLowerCase()}%`);
      clauses.push(`(
        LOWER(ht.name) LIKE ${like}
        OR LOWER(COALESCE(at.name, '')) LIKE ${like}
        OR LOWER(g.name) LIKE ${like}
        OR LOWER(c.name) LIKE ${like}
        OR LOWER(COALESCE(v.name, '')) LIKE ${like}
        OR LOWER(COALESCE(v.city, '')) LIKE ${like}
        OR LOWER(o.territory) LIKE ${like}
      )`);
    }
  } else {
    if (options.q && options.q.trim()) {
      const like = pushParam(`%${options.q.trim().toLowerCase()}%`);
      clauses.push(`(
        LOWER(g.name) LIKE ${like}
        OR LOWER(c.name) LIKE ${like}
        OR LOWER(c.category) LIKE ${like}
        OR LOWER(o.territory) LIKE ${like}
        OR LOWER(o.name) LIKE ${like}
      )`);
    }
  }

  const sql =
    options.scope === "matches"
      ? `
      SELECT
        UPPER(o.code) AS org_code,
        o.territory AS territory,
        UPPER(c.gender) AS gender,
        c.category AS category,
        v.city AS city,
        COUNT(*) AS cnt
      FROM matches m
      JOIN groups g ON g.id = m.group_id
      JOIN competitions c ON c.id = g.competition_id
      JOIN organizations o ON o.id = c.organization_id
      JOIN seasons s ON s.id = c.season_id
      JOIN teams ht ON ht.id = m.home_team_id
      LEFT JOIN teams at ON at.id = m.away_team_id
      LEFT JOIN venues v ON v.id = m.venue_id
      WHERE ${clauses.join(" AND ")}
      GROUP BY UPPER(o.code), o.territory, UPPER(c.gender), c.category, v.city
      `
      : `
      SELECT
        UPPER(o.code) AS org_code,
        o.territory AS territory,
        UPPER(c.gender) AS gender,
        c.category AS category,
        NULL AS city,
        COUNT(*) AS cnt
      FROM groups g
      JOIN competitions c ON c.id = g.competition_id
      JOIN organizations o ON o.id = c.organization_id
      JOIN seasons s ON s.id = c.season_id
      WHERE ${clauses.join(" AND ")}
      GROUP BY UPPER(o.code), o.territory, UPPER(c.gender), c.category
      `;

  const rows = await db.query<Record<string, unknown>>(sql, params);

  const selOrgs = new Set((options.orgs ?? []).map((x) => x.toUpperCase()));
  const selGender = (options.gender ?? "").toUpperCase();
  const selCats = new Set(options.categories ?? []);
  const selRegions = new Set((options.regions ?? []).map((x) => x.toLowerCase()));
  const selTerrs = new Set((options.territories ?? []).map((x) => x.toLowerCase()));
  const selCities = new Set((options.cities ?? []).map((x) => x.toLowerCase()));

  const orgCounts = new Map<string, number>();
  const genderCounts = new Map<string, number>();
  const catCounts = new Map<string, number>();
  const regionCounts = new Map<string, number>();
  const terrCounts = new Map<string, { region: string; count: number }>();
  const cityCounts = new Map<string, { territory: string; region: string; count: number }>();
  let total = 0;

  for (const r of rows) {
    const orgCode = String(r.org_code || "").toUpperCase();
    const territory = String(r.territory || "").trim();
    const region = getRegionForTerritory(territory);
    const gender = String(r.gender || "MIXED").toUpperCase();
    const category = String(r.category || "");
    const catBucket = classifyCategoryBucket(category, orgCode);
    const cityRaw = r.city ? String(r.city).trim() : "";
    const cnt = toNum(r.cnt);

    const matchOrg = selOrgs.size === 0 || selOrgs.has(orgCode);
    const matchGender = !selGender || gender === selGender;
    const matchCat =
      selCats.size === 0 ||
      selCats.has(catBucket) ||
      selCats.has(category);
    const matchRegion =
      selRegions.size === 0 || selRegions.has(region.toLowerCase());
    const matchTerr =
      selTerrs.size === 0 || selTerrs.has(territory.toLowerCase());
    const matchCity =
      selCities.size === 0 || (cityRaw !== "" && selCities.has(cityRaw.toLowerCase()));

    if (matchOrg && matchGender && matchCat && matchRegion && matchTerr && matchCity) {
      total += cnt;
    }
    if (matchGender && matchCat && matchRegion && matchTerr && matchCity) {
      orgCounts.set(orgCode, (orgCounts.get(orgCode) ?? 0) + cnt);
    }
    if (matchOrg && matchCat && matchRegion && matchTerr && matchCity) {
      genderCounts.set(gender, (genderCounts.get(gender) ?? 0) + cnt);
    }
    if (matchOrg && matchGender && matchRegion && matchTerr && matchCity) {
      catCounts.set(catBucket, (catCounts.get(catBucket) ?? 0) + cnt);
    }
    if (matchOrg && matchGender && matchCat) {
      regionCounts.set(region, (regionCounts.get(region) ?? 0) + cnt);
    }
    if (matchOrg && matchGender && matchCat && matchRegion) {
      if (territory) {
        const prev = terrCounts.get(territory);
        terrCounts.set(territory, {
          region,
          count: (prev?.count ?? 0) + cnt,
        });
      }
    }
    if (matchOrg && matchGender && matchCat && matchRegion && matchTerr && cityRaw) {
      const normalizedCity = cityRaw
        .toLowerCase()
        .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
      const prev = cityCounts.get(normalizedCity);
      cityCounts.set(normalizedCity, {
        territory,
        region,
        count: (prev?.count ?? 0) + cnt,
      });
    }
  }

  const orgLabels: Record<string, string> = {
    CSI: "CSI",
    FIPAV: "FIPAV",
    LEGAVOLLEY: "Lega Volley",
  };
  const orgs: FacetOptionDto[] = ["CSI", "FIPAV", "LEGAVOLLEY"]
    .map((code) => ({
      value: code,
      label: orgLabels[code] ?? code,
      count: orgCounts.get(code) ?? 0,
    }))
    .filter((o) => o.count > 0 || selOrgs.has(o.value));

  const genders: FacetOptionDto[] = [
    { value: "M", label: "Maschile", count: genderCounts.get("M") ?? 0 },
    { value: "F", label: "Femminile", count: genderCounts.get("F") ?? 0 },
    { value: "MIXED", label: "Misto", count: genderCounts.get("MIXED") ?? 0 },
  ].filter((g) => g.count > 0 || selGender === g.value);

  const categories: FacetOptionDto[] = CATEGORY_BUCKET_META.map((meta) => ({
    value: meta.value,
    label: meta.label,
    orgCode: meta.orgCode,
    count: catCounts.get(meta.value) ?? 0,
  })).filter((c) => c.count > 0 || selCats.has(c.value));

  const regions: FacetOptionDto[] = Array.from(regionCounts.entries())
    .map(([value, count]) => ({ value, label: value, count }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"));

  const territories: FacetOptionDto[] = Array.from(terrCounts.entries())
    .map(([value, info]) => ({
      value,
      label: value,
      region: info.region,
      count: info.count,
    }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"));

  const cities: FacetOptionDto[] = Array.from(cityCounts.entries())
    .map(([value, info]) => ({
      value,
      label: value,
      territory: info.territory,
      region: info.region,
      count: info.count,
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "it"));

  return {
    total,
    orgs,
    genders,
    categories,
    regions,
    territories,
    cities,
  };
}
