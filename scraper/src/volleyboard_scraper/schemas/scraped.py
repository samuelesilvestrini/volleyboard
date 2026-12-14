from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

GenderType = Literal["M", "F", "MIXED"]
MatchStatusType = Literal["SCHEDULED", "TBD", "LIVE", "FINISHED", "POSTPONED", "CANCELLED"]


class ScrapedVenue(BaseModel):
    name: str
    address: str | None = None
    city: str | None = None
    province: str | None = None
    lat: float | None = None
    lng: float | None = None


class ScrapedGroup(BaseModel):
    organization_code: str
    organization_name: str
    territory: str
    season_label: str
    competition_name: str
    category: str
    gender: GenderType
    group_name: str
    source_url: str
    external_id: str | None = None


class ScrapedMatch(BaseModel):
    source_match_id: str
    round_number: int | None = None
    round_label: str | None = None
    match_number: str | None = None
    match_date: datetime | None = None
    home_team: str
    away_team: str | None = None
    venue: ScrapedVenue | None = None
    is_bye: bool = False
    status: MatchStatusType = "SCHEDULED"
    home_sets: int | None = None
    away_sets: int | None = None
    set_scores: list[str] = Field(default_factory=list)


class ScrapedStanding(BaseModel):
    team_name: str
    rank: int
    points: int
    played: int
    won: int
    lost: int
    sets_won: int
    sets_lost: int
    points_won: int = 0
    points_lost: int = 0
    penalty_points: int = 0


class GroupScrapeResult(BaseModel):
    group: ScrapedGroup
    content_hash: str
    matches: list[ScrapedMatch] = Field(default_factory=list)
    standings: list[ScrapedStanding] = Field(default_factory=list)
