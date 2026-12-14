import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Schema Drizzle in sola lettura per il frontend Next.js.
 * Le migrazioni DDL restano esclusivamente in capo ad Alembic (/scraper/alembic).
 */

export const organizations = pgTable(
  "organizations",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    territory: varchar("territory", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_organizations_code_territory").on(table.code, table.territory),
  ]
);

export const seasons = pgTable(
  "seasons",
  {
    id: serial("id").primaryKey(),
    label: varchar("label", { length: 32 }).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("seasons_label_key").on(table.label)]
);

export const competitions = pgTable(
  "competitions",
  {
    id: serial("id").primaryKey(),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    category: varchar("category", { length: 120 }).notNull(),
    gender: varchar("gender", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_competitions_org_season_name").on(
      table.organizationId,
      table.seasonId,
      table.name
    ),
    index("ix_competitions_org_season").on(table.organizationId, table.seasonId),
  ]
);

export const groups = pgTable(
  "groups",
  {
    id: serial("id").primaryKey(),
    competitionId: integer("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    sourceUrl: text("source_url").notNull(),
    lastScrapedAt: timestamp("last_scraped_at", { withTimezone: true }),
    lastContentHash: varchar("last_content_hash", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_groups_comp_name").on(table.competitionId, table.name),
    uniqueIndex("groups_source_url_key").on(table.sourceUrl),
    index("ix_groups_competition_id").on(table.competitionId),
  ]
);

export const venues = pgTable(
  "venues",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    normalizedName: varchar("normalized_name", { length: 255 }).notNull(),
    address: varchar("address", { length: 255 }),
    city: varchar("city", { length: 120 }),
    province: varchar("province", { length: 16 }),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    geocodedAt: timestamp("geocoded_at", { withTimezone: true }),
    geocodeStatus: varchar("geocode_status", { length: 24 })
      .default("PENDING")
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ix_venues_normalized_name").on(table.normalizedName),
    index("ix_venues_geocode_status").on(table.geocodeStatus),
    index("ix_venues_lat_lng").on(table.lat, table.lng),
  ]
);

export const teams = pgTable(
  "teams",
  {
    id: serial("id").primaryKey(),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    competitionId: integer("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    normalizedName: varchar("normalized_name", { length: 200 }).notNull(),
    clubName: varchar("club_name", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_teams_comp_norm_name").on(
      table.competitionId,
      table.normalizedName
    ),
    index("ix_teams_org_season").on(table.organizationId, table.seasonId),
    index("ix_teams_normalized_name").on(table.normalizedName),
  ]
);

export const matches = pgTable(
  "matches",
  {
    id: serial("id").primaryKey(),
    groupId: integer("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number"),
    roundLabel: varchar("round_label", { length: 80 }),
    matchNumber: varchar("match_number", { length: 64 }),
    matchDate: timestamp("match_date", { withTimezone: true }),
    homeTeamId: integer("home_team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    awayTeamId: integer("away_team_id").references(() => teams.id, {
      onDelete: "cascade",
    }),
    venueId: integer("venue_id").references(() => venues.id, {
      onDelete: "set null",
    }),
    isBye: boolean("is_bye").default(false).notNull(),
    status: varchar("status", { length: 24 }).default("SCHEDULED").notNull(),
    homeSets: integer("home_sets"),
    awaySets: integer("away_sets"),
    setScores: jsonb("set_scores").$type<string[]>().notNull(),
    sourceMatchId: varchar("source_match_id", { length: 128 }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_matches_group_source_id").on(table.groupId, table.sourceMatchId),
    index("ix_matches_group_id").on(table.groupId),
    index("ix_matches_match_date").on(table.matchDate),
    index("ix_matches_status").on(table.status),
    index("ix_matches_home_team_id").on(table.homeTeamId),
    index("ix_matches_away_team_id").on(table.awayTeamId),
    index("ix_matches_venue_id").on(table.venueId),
    index("ix_matches_status_match_date").on(table.status, table.matchDate),
  ]
);

export const standings = pgTable(
  "standings",
  {
    id: serial("id").primaryKey(),
    groupId: integer("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
    points: integer("points").notNull(),
    played: integer("played").notNull(),
    won: integer("won").notNull(),
    lost: integer("lost").notNull(),
    setsWon: integer("sets_won").notNull(),
    setsLost: integer("sets_lost").notNull(),
    pointsWon: integer("points_won").default(0).notNull(),
    pointsLost: integer("points_lost").default(0).notNull(),
    penaltyPoints: integer("penalty_points").default(0).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_standings_group_team").on(table.groupId, table.teamId),
    index("ix_standings_group_id").on(table.groupId),
    index("ix_standings_team_id").on(table.teamId),
  ]
);

export const matchEvents = pgTable(
  "match_events",
  {
    id: serial("id").primaryKey(),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    eventType: varchar("event_type", { length: 32 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ix_match_events_match_id").on(table.matchId),
    index("ix_match_events_created_at").on(table.createdAt),
  ]
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    favoriteTeamIds: jsonb("favorite_team_ids").$type<number[]>().notNull(),
    favoriteGroupIds: jsonb("favorite_group_ids").$type<number[]>().notNull(),
    telegramChatId: varchar("telegram_chat_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("push_subscriptions_endpoint_key").on(table.endpoint)]
);

export const feedback = pgTable(
  "feedback",
  {
    id: serial("id").primaryKey(),
    category: varchar("category", { length: 32 }).default("SUGGESTION").notNull(),
    message: text("message").notNull(),
    pageUrl: varchar("page_url", { length: 500 }),
    contact: varchar("contact", { length: 200 }),
    userAgent: varchar("user_agent", { length: 300 }),
    status: varchar("status", { length: 24 }).default("NEW").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ix_feedback_created_at").on(table.createdAt),
    index("ix_feedback_status").on(table.status),
  ]
);
