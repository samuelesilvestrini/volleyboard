from __future__ import annotations

from pathlib import Path

import httpx

from volleyboard_scraper.adapters.csi_live import CsiLiveScraper
from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.schemas.scraped import ScrapedGroup

FIXTURES_DIR = Path(__file__).parent / "fixtures" / "csi_live"


def _make_offline_scraper() -> CsiLiveScraper:
    transport = httpx.MockTransport(lambda req: httpx.Response(500, text="offline"))
    client = RateLimitedHttpClient(
        user_agent="VolleyBoardTest/1.0",
        min_delay_seconds=1.5,
        transport=transport,
    )
    return CsiLiveScraper(client, committee_slug="Modena", region_slug="Emilia-Romagna")


def test_fetch_groups_from_real_modena_fixture() -> None:
    html = (FIXTURES_DIR / "modena_groups.html").read_text(encoding="utf-8")
    scraper = _make_offline_scraper()
    groups = scraper.fetch_groups(raw_html=html)

    assert len(groups) >= 40
    open_femm = next(g for g in groups if "Open Femm" in g.competition_name)
    assert open_femm.gender == "F"
    sample = next(g for g in groups if "G285516-a-b-arancio" in g.source_url)
    assert sample.organization_code == "CSI"
    assert sample.organization_name == "CSI Modena"
    assert sample.territory == "Modena"
    assert sample.season_label == "2026-2027"
    assert sample.gender == "MIXED"
    assert sample.group_name == "A/B Arancio"
    assert "?j=" not in sample.source_url
    assert sample.external_id == "C36269/G285516"


def test_parse_real_modena_group_matches_and_standings() -> None:
    html = (FIXTURES_DIR / "modena_group_arancio.html").read_text(encoding="utf-8")
    scraper = _make_offline_scraper()
    group = ScrapedGroup(
        organization_code="CSI",
        organization_name="CSI Modena",
        territory="Modena",
        season_label="2026-2027",
        competition_name="Pallavolo e Carpi N / Open Misto",
        category="Open Misto",
        gender="MIXED",
        group_name="A/B Arancio",
        source_url="https://live.centrosportivoitaliano.it/26/Pallavolo/Emilia-Romagna/Modena/C36269/G285516-a-b-arancio/",
    )

    matches = scraper.parse_matches(html, group)
    assert len(matches) == 21

    first = matches[0]
    assert first.source_match_id == "P26118A1"
    assert first.round_number == 1
    assert first.round_label == "Andata giornata 1"
    assert first.match_number == "26118A1"
    assert first.home_team == "Barbaiocchi"
    assert first.away_team == "SANFA VOLLEY Corassori"
    assert first.status == "FINISHED"
    assert first.home_sets == 3
    assert first.away_sets == 0
    assert first.set_scores == ["25-11", "25-19", "25-20"]
    assert first.venue is not None
    assert first.venue.name == "Sc. Md. Guidotti"
    assert first.venue.address == "Via Giardini 543"
    assert first.venue.city == "Modena"
    assert first.venue.province == "MO"

    last = matches[-1]
    assert last.source_match_id == "P26118A21"
    assert last.status == "SCHEDULED"
    assert last.home_sets is None
    assert last.away_sets is None
    assert last.set_scores == []

    standings = scraper.parse_standings(html, group)
    assert len(standings) == 7
    assert standings[0].rank == 1
    assert standings[0].team_name == "Silver Team Volley Mo"
    assert standings[0].points == 18
    assert standings[0].played == 6
    assert standings[0].sets_won == 14
    assert standings[0].sets_lost == 4


def test_parse_edge_cases_bye_postponed_tbd_and_penalty() -> None:
    html = (FIXTURES_DIR / "group_edge_cases.html").read_text(encoding="utf-8")
    scraper = _make_offline_scraper()
    group = ScrapedGroup(
        organization_code="CSI",
        organization_name="CSI Modena",
        territory="Modena",
        season_label="2026-2027",
        competition_name="Open Misto",
        category="Open Misto",
        gender="MIXED",
        group_name="Girone Test",
        source_url="https://live.centrosportivoitaliano.it/test/edge/",
    )

    matches = scraper.parse_matches(html, group)
    assert len(matches) == 4

    five_setter, bye_match, postponed, tbd = matches
    assert five_setter.status == "FINISHED"
    assert len(five_setter.set_scores) == 5
    assert five_setter.set_scores[-1] == "15-12"

    assert bye_match.is_bye is True
    assert bye_match.home_team == "Carpi Smash"
    assert bye_match.away_team is None

    assert postponed.status == "POSTPONED"
    assert tbd.status == "TBD"
    assert tbd.match_date is None

    standings = scraper.parse_standings(html, group)
    assert len(standings) == 2
    assert standings[1].penalty_points == 1


def test_parse_national_committees_and_province_mapping() -> None:
    html = """
    <ul class="nav nav-comitati">
      <li><a href="/26/?j=abc">Tutti</a></li>
      <li><a href="/26/Lombardia/Milano/">Milano</a></li>
      <li><a href="/26/Emilia-Romagna/Modena/">Modena</a></li>
      <li><a href="/26/Emilia-Romagna/Carpi/">Carpi</a></li>
      <li><a href="/26/Toscana/">Toscana</a></li>
      <li><a href="#">Altri Comitati</a></li>
    </ul>
    <a href="/26/Pallavolo/Lombardia/Milano/P261A1/">Match</a>
    <a href="/26/Pallavolo/Emilia-Romagna/Modena/P262A2/">Match 2</a>
    """
    committees = CsiLiveScraper.parse_committees_from_html(html, season_code="26")
    assert [c.committee_slug for c in committees] == ["Milano", "Modena", "Carpi", "Toscana"]
    assert committees[0].province_code == "MI"
    assert committees[0].index_url == "https://live.centrosportivoitaliano.it/26/Pallavolo/Lombardia/Milano/"
    assert committees[2].province_code == "MO"
    assert committees[3].index_url == "https://live.centrosportivoitaliano.it/26/Pallavolo/Toscana/"

    active_slugs = CsiLiveScraper.parse_active_feed_committees_from_html(html, season_code="26")
    assert active_slugs == {"milano", "modena"}

