from __future__ import annotations

from pathlib import Path

import httpx

from volleyboard_scraper.adapters.fipav import (
    FipavModenaScraper,
    FipavOnlineScraper,
    FipavSerieBScraper,
)
from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.core.normalizer import sort_standings_official
from volleyboard_scraper.schemas.scraped import ScrapedStanding

FIXTURES_DIR = Path(__file__).parent / "fixtures" / "fipav"


def _offline_client() -> RateLimitedHttpClient:
    transport = httpx.MockTransport(lambda req: httpx.Response(500, text="offline"))
    return RateLimitedHttpClient(
        user_agent="VolleyBoardTest/1.0",
        min_delay_seconds=1.5,
        transport=transport,
    )


def test_fipav_serie_b_parser_offline() -> None:
    scraper = FipavSerieBScraper(_offline_client())
    groups = scraper.fetch_groups()
    assert len(groups) == 4
    cal_json = (FIXTURES_DIR / "serie_b_cal.json").read_text(encoding="utf-8")
    cls_json = (FIXTURES_DIR / "serie_b_classifica.json").read_text(encoding="utf-8")

    matches = scraper.parse_matches(cal_json, groups[0])
    assert len(matches) > 50
    played = next(m for m in matches if m.status == "FINISHED")
    assert played.home_sets is not None
    assert played.away_sets is not None
    assert len(played.set_scores) >= 3
    assert played.venue is not None
    assert played.venue.city == "TREVISO"

    standings = scraper.parse_standings(cls_json, groups[0])
    assert len(standings) == 14
    assert standings[0].rank == 1
    assert standings[0].points >= standings[1].points


def test_fipav_online_parma_parser_offline() -> None:
    scraper = FipavOnlineScraper(_offline_client(), committee_id="08038", territory="Parma")
    groups_json = (FIXTURES_DIR / "parma_groups.json").read_text(encoding="utf-8")
    cal_json = (FIXTURES_DIR / "parma_cal.json").read_text(encoding="utf-8")
    tbl_json = (FIXTURES_DIR / "parma_tables.json").read_text(encoding="utf-8")

    groups = scraper.fetch_groups(raw_json=groups_json)
    assert len(groups) == 30
    assert groups[0].organization_code == "FIPAV"
    assert groups[0].territory == "Parma"

    matches = scraper.parse_matches(cal_json, groups[0])
    assert len(matches) > 20
    played = next(m for m in matches if m.status == "FINISHED")
    assert len(played.set_scores) >= 3
    assert played.venue is not None
    assert played.venue.lat is not None and played.venue.lng is not None

    standings = scraper.parse_standings(tbl_json, groups[0])
    assert len(standings) >= 6
    assert standings[0].rank == 1


def test_fipav_modena_web_manager_parser_offline() -> None:
    scraper = FipavModenaScraper(_offline_client())
    ris_html = (FIXTURES_DIR / "modena_risultati.html").read_text(encoding="utf-8")
    cal_html = (FIXTURES_DIR / "modena_1df_a.html").read_text(encoding="utf-8")

    groups = scraper.fetch_groups(raw_html=ris_html)
    assert len(groups) >= 15
    first_df = next(g for g in groups if g.external_id == "1DF-A")
    assert first_df.gender == "F"
    assert first_df.territory == "Modena"

    standings = scraper.parse_standings(cal_html, first_df)
    assert len(standings) == 12
    assert standings[0].team_name == "A.S. CORLO T.S.T. IMPIANTI"
    assert standings[0].points == 23

    matches = scraper.parse_matches(cal_html, first_df)
    assert len(matches) == 132
    assert matches[0].status == "FINISHED"
    assert matches[0].home_sets == 3 and matches[0].away_sets == 2
    assert matches[0].set_scores == ["25-17", "13-25", "23-25", "26-24", "15-11"]
    assert matches[-1].status == "SCHEDULED"


def test_official_volleyball_standings_tiebreakers() -> None:
    # A parità di punti (20): vince chi ha più vittorie;
    # a parità di vittorie: miglior quoziente set;
    # a parità di quoziente set: miglior quoziente punti.
    raw = [
        ScrapedStanding(
            team_name="D",
            rank=1,
            points=20,
            played=10,
            won=6,
            lost=4,
            sets_won=24,
            sets_lost=12,
            points_won=800,
            points_lost=700,
        ),
        ScrapedStanding(
            team_name="C",
            rank=2,
            points=20,
            played=10,
            won=7,
            lost=3,
            sets_won=21,
            sets_lost=14,  # QS = 1.5
            points_won=800,
            points_lost=780,  # QP = 1.025
        ),
        ScrapedStanding(
            team_name="B",
            rank=3,
            points=20,
            played=10,
            won=7,
            lost=3,
            sets_won=21,
            sets_lost=14,  # QS = 1.5
            points_won=820,
            points_lost=750,  # QP = 1.093
        ),
        ScrapedStanding(
            team_name="A",
            rank=4,
            points=20,
            played=10,
            won=7,
            lost=3,
            sets_won=24,
            sets_lost=12,  # QS = 2.0
            points_won=790,
            points_lost=770,
        ),
    ]
    sorted_rows = sort_standings_official(raw)
    assert [r.team_name for r in sorted_rows] == ["A", "B", "C", "D"]
    assert [r.rank for r in sorted_rows] == [1, 2, 3, 4]
