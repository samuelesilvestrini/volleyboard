"""Add production query indexes on matches, venues, standings, groups, and competitions.

Revision ID: 0002_add_query_indexes
Revises: 0001_initial_schema
Create Date: 2026-12-14 22:15:00
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0002_add_query_indexes"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "ix_competitions_org_season",
        "competitions",
        ["organization_id", "season_id"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_groups_competition_id",
        "groups",
        ["competition_id"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_venues_lat_lng",
        "venues",
        ["lat", "lng"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_matches_home_team_id",
        "matches",
        ["home_team_id"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_matches_away_team_id",
        "matches",
        ["away_team_id"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_matches_venue_id",
        "matches",
        ["venue_id"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_matches_status_match_date",
        "matches",
        ["status", "match_date"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_standings_team_id",
        "standings",
        ["team_id"],
        if_not_exists=True,
    )


def downgrade() -> None:
    op.drop_index("ix_standings_team_id", table_name="standings", if_exists=True)
    op.drop_index("ix_matches_status_match_date", table_name="matches", if_exists=True)
    op.drop_index("ix_matches_venue_id", table_name="matches", if_exists=True)
    op.drop_index("ix_matches_away_team_id", table_name="matches", if_exists=True)
    op.drop_index("ix_matches_home_team_id", table_name="matches", if_exists=True)
    op.drop_index("ix_venues_lat_lng", table_name="venues", if_exists=True)
    op.drop_index("ix_groups_competition_id", table_name="groups", if_exists=True)
    op.drop_index("ix_competitions_org_season", table_name="competitions", if_exists=True)
