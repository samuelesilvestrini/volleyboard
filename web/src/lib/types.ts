export type GenderType = "M" | "F" | "MIXED";

export type MatchStatusType =
  | "SCHEDULED"
  | "TBD"
  | "LIVE"
  | "FINISHED"
  | "POSTPONED"
  | "CANCELLED";

export interface VenueDto {
  id: number;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  lat: number | null;
  lng: number | null;
}

export interface TeamSummaryDto {
  id: number;
  name: string;
  clubName: string | null;
}

export interface GroupContextDto {
  id: number;
  name: string;
  competitionId: number;
  competitionName: string;
  category: string;
  gender: GenderType;
  organizationId: number;
  organizationCode: string;
  organizationName: string;
  territory: string;
  seasonLabel: string;
}

export interface MatchDto {
  id: number;
  groupId: number;
  groupName: string;
  competitionName: string;
  category: string;
  gender: GenderType;
  organizationCode: string;
  organizationName: string;
  territory: string;
  roundNumber: number | null;
  roundLabel: string | null;
  matchNumber: string | null;
  matchDate: string | null;
  homeTeam: TeamSummaryDto;
  awayTeam: TeamSummaryDto | null;
  venue: VenueDto | null;
  isBye: boolean;
  status: MatchStatusType;
  homeSets: number | null;
  awaySets: number | null;
  setScores: string[];
  sourceMatchId: string;
  updatedAt: string;
}

export interface StandingDto {
  id: number;
  groupId: number;
  teamId: number;
  teamName: string;
  clubName: string | null;
  rank: number;
  points: number;
  played: number;
  won: number;
  lost: number;
  setsWon: number;
  setsLost: number;
  pointsWon: number;
  pointsLost: number;
  penaltyPoints: number;
}

export interface GroupSummaryDto extends GroupContextDto {
  sourceUrl: string;
  lastScrapedAt: string | null;
  matchesCount: number;
  teamsCount: number;
}

export interface RoundMatchesDto {
  roundKey: string;
  roundLabel: string;
  roundNumber: number | null;
  matches: MatchDto[];
}

export interface GroupDetailDto {
  group: GroupSummaryDto;
  standings: StandingDto[];
  matches: MatchDto[];
  rounds: RoundMatchesDto[];
}

export interface TeamDetailDto {
  team: {
    id: number;
    name: string;
    clubName: string | null;
    organizationCode: string;
    organizationName: string;
    territory: string;
    seasonLabel: string;
    competitionId: number;
    competitionName: string;
    category: string;
    gender: GenderType;
    groupId: number | null;
    groupName: string | null;
  };
  standing: StandingDto | null;
  matches: MatchDto[];
}

export interface MatchFilterOptionsDto {
  organizations: { code: string; name: string }[];
  categories: string[];
  categoriesByOrg: Record<string, string[]>;
  territories: string[];
  genders: GenderType[];
}

export interface MatchCountsDto {
  all: number;
  today: number;
  upcoming: number;
  recent: number;
  postponedTbd: number;
  weekend: number;
}

export interface MatchesResponseDto {
  matches: MatchDto[];
  total: number;
  counts: MatchCountsDto;
  filterOptions: MatchFilterOptionsDto;
}

export interface MapVenueMatchDto {
  id: number;
  groupId: number;
  groupName: string;
  competitionName: string;
  category: string;
  organizationCode: string;
  matchDate: string | null;
  status: MatchStatusType;
  homeTeamName: string;
  awayTeamName: string | null;
  homeSets: number | null;
  awaySets: number | null;
}

export interface MapVenueDto extends VenueDto {
  lat: number;
  lng: number;
  organizationCodes: string[];
  primaryOrgCode: string;
  groupIds: number[];
  upcomingMatchesCount: number;
  totalMatchesCount: number;
  upcomingMatches: MapVenueMatchDto[];
  recentMatches: MapVenueMatchDto[];
}

export interface MapVenuesResponseDto {
  venues: MapVenueDto[];
  totalGeocoded: number;
  totalVenues: number;
  groups: {
    id: number;
    name: string;
    competitionName: string;
    organizationCode: string;
  }[];
}

export interface SearchResultDto {
  query: string;
  teams: {
    id: number;
    name: string;
    clubName: string | null;
    competitionName: string;
    organizationCode: string;
    groupId: number | null;
    groupName: string | null;
  }[];
  groups: GroupSummaryDto[];
  venues: VenueDto[];
  organizations: {
    id: number;
    code: string;
    name: string;
    territory: string;
  }[];
}

export interface NotificationEventDto {
  id: number;
  matchId: number;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
  title: string;
  subtitle: string;
  groupId: number;
  groupName: string;
  organizationCode: string;
  homeTeamId: number;
  awayTeamId: number | null;
}

export interface FavoriteTeamRef {
  id: number;
  name: string;
  groupId: number | null;
  groupName: string | null;
  orgCode: string;
}

export interface FavoriteGroupRef {
  id: number;
  name: string;
  competitionName: string;
  orgCode: string;
}

export interface TeamDirectoryItemDto {
  id: number;
  name: string;
  clubName: string | null;
  organizationCode: string;
  organizationName: string;
  territory: string;
  competitionName: string;
  category: string;
  gender: GenderType;
  groupId: number | null;
  groupName: string | null;
}

export interface SavedSearchFilters {
  status: "upcoming" | "recent" | "all";
  period: "all" | "this_week" | "next_week" | "custom";
  dateFrom: string;
  dateTo: string;
  orgs: string[];
  gender: string;
  categories: string[];
  regions: string[];
  territories: string[];
  cities: string[];
  q: string;
}

export interface FacetOptionDto {
  value: string;
  label: string;
  count: number;
  orgCode?: string;
  region?: string;
  territory?: string;
}

export interface FilterFacetsResponseDto {
  total: number;
  orgs: FacetOptionDto[];
  genders: FacetOptionDto[];
  categories: FacetOptionDto[];
  regions: FacetOptionDto[];
  territories: FacetOptionDto[];
  cities: FacetOptionDto[];
}

export interface SavedSearchItem {
  id: string;
  name: string;
  createdAt: string;
  filters: SavedSearchFilters;
}
