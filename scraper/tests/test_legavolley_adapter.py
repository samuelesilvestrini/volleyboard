from __future__ import annotations

from pathlib import Path

import httpx

from volleyboard_scraper.adapters.legavolley import LegaVolleyScraper
from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.core.normalizer import normalize_name

FIXTURES_DIR = Path(__file__).parent / "fixtures" / "legavolley"


def _make_offline_scraper() -> LegaVolleyScraper:
    transport = httpx.MockTransport(lambda req: httpx.Response(500, text="offline"))
    client = RateLimitedHttpClient(
        user_agent="VolleyBoardTest/1.0",
        min_delay_seconds=1.5,
        transport=transport,
    )
    return LegaVolleyScraper(client, season_year="2026")


def test_fetch_groups_includes_superlega_a2_and_both_a3_groups() -> None:
    scraper = _make_offline_scraper()
    groups = scraper.fetch_groups()
    assert len(groups) == 4
    names = [(g.category, g.group_name) for g in groups]
    assert ("SuperLega", "Regular Season") in names
    assert ("Serie A2", "Regular Season") in names
    assert ("Serie A3", "Girone Bianco") in names
    assert ("Serie A3", "Girone Blu") in names


def test_parse_superlega_calendar_results_and_standings_offline() -> None:
    scraper = _make_offline_scraper()
    group = scraper.fetch_groups()[0]

    cal_html = (FIXTURES_DIR / "superlega_cal_f1.html").read_text(encoding="utf-8")
    ris_html = (FIXTURES_DIR / "superlega_ris_g1.html").read_text(encoding="utf-8")
    cls_html = (FIXTURES_DIR / "superlega_classifica.html").read_text(encoding="utf-8")

    matches, played_rounds = scraper.parse_calendar_phase(
        cal_html, camp_id="999", fase_label="Andata", fase_id="1"
    )
    assert len(matches) == 66
    assert len(played_rounds) >= 1

    first = matches[0]
    assert first.source_match_id == "lv-40285"
    assert first.home_team == "Rana Verona"
    assert first.away_team == "Cucine Lube Civitanova"
    assert first.status == "FINISHED"
    assert first.home_sets == 0
    assert first.away_sets == 3
    assert first.venue is not None
    assert first.venue.name == "Pala MAGIS"
    assert first.venue.city == "Verona"
    assert first.venue.province == "VR"

    last = matches[-1]
    assert last.status == "SCHEDULED"
    assert last.home_sets is None
    assert last.away_sets is None

    scores_map = scraper.parse_results_set_scores(ris_html)
    assert scores_map["lv-40285"] == ["20-25", "19-25", "26-28"]
    pair_key = f"{normalize_name('Valsa Group Modena')}|{normalize_name('Itas Trentino')}"
    assert scores_map[pair_key] == ["21-25", "23-25", "17-25"]

    standings = scraper.parse_standings(cls_html, group)
    assert len(standings) == 12
    assert standings[0].rank == 1
    assert standings[0].team_name == "Sir Susa Scai Perugia"
    assert standings[0].points == 30
    assert standings[0].won == 11
    # Verifica tie-break ufficiale tra Itas Trentino (23 pt, 8V) e Piacenza (23 pt, 7V)
    trento = next(s for s in standings if "Trentino" in s.team_name)
    piacenza = next(s for s in standings if "Piacenza" in s.team_name)
    assert trento.rank < piacenza.rank
