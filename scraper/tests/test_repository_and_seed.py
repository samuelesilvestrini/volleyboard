from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import select

from volleyboard_scraper.core.geocoder import NominatimGeocoder
from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.db import (
    Base,
    Match,
    MatchEvent,
    Venue,
    create_db_engine,
    create_session_factory,
)
from volleyboard_scraper.db.repository import save_group_scrape_result
from volleyboard_scraper.schemas.scraped import (
    GroupScrapeResult,
    ScrapedGroup,
    ScrapedMatch,
    ScrapedStanding,
    ScrapedVenue,
)
from volleyboard_scraper.seed import seed_demo_data


def _create_memory_session_factory():
    engine = create_db_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    return create_session_factory(engine)


def test_seed_demo_data_is_idempotent() -> None:
    session_factory = _create_memory_session_factory()
    with session_factory() as session:
        first = seed_demo_data(session)
        assert first["organizations"] == 2
        assert first["groups"] == 2

        matches_count_1 = len(session.scalars(select(Match)).all())
        second = seed_demo_data(session)
        assert second["events"] == 0
        matches_count_2 = len(session.scalars(select(Match)).all())
        assert matches_count_1 == matches_count_2


def test_repository_hash_short_circuit_and_match_events() -> None:
    session_factory = _create_memory_session_factory()
    group = ScrapedGroup(
        organization_code="CSI",
        organization_name="CSI Modena",
        territory="Modena",
        season_label="2026-2027",
        competition_name="Open Misto",
        category="Open Misto",
        gender="MIXED",
        group_name="Girone A",
        source_url="https://live.centrosportivoitaliano.it/modena/test-a/",
    )
    dt_initial = datetime(2026, 11, 10, 21, 0, tzinfo=UTC)
    venue = ScrapedVenue(
        name="Palanderlini",
        address="Via Vellani Marchi 106",
        city="Modena",
        province="MO",
    )

    initial_result = GroupScrapeResult(
        group=group,
        content_hash="hash-v1",
        matches=[
            ScrapedMatch(
                source_match_id="M1",
                round_number=1,
                round_label="1a Giornata",
                match_date=dt_initial,
                home_team="Team Alpha",
                away_team="Team Beta",
                venue=venue,
                status="SCHEDULED",
            )
        ],
        standings=[
            ScrapedStanding(
                team_name="Team Alpha",
                rank=1,
                points=0,
                played=0,
                won=0,
                lost=0,
                sets_won=0,
                sets_lost=0,
            )
        ],
    )

    with session_factory() as session:
        s1 = save_group_scrape_result(session, initial_result)
        assert s1["skipped"] is False
        assert s1["events"] == 0

        # Stesso hash -> short-circuit immediato
        s2 = save_group_scrape_result(session, initial_result)
        assert s2["skipped"] is True

        # Hash diverso con risultato pubblicato e orario aggiornato -> genera MatchEvent
        updated_result = GroupScrapeResult(
            group=group,
            content_hash="hash-v2",
            matches=[
                ScrapedMatch(
                    source_match_id="M1",
                    round_number=1,
                    round_label="1a Giornata",
                    match_date=dt_initial + timedelta(hours=1),
                    home_team="Team Alpha",
                    away_team="Team Beta",
                    venue=venue,
                    status="FINISHED",
                    home_sets=3,
                    away_sets=1,
                    set_scores=["25-20", "20-25", "25-18", "25-22"],
                )
            ],
            standings=[
                ScrapedStanding(
                    team_name="Team Alpha",
                    rank=1,
                    points=3,
                    played=1,
                    won=1,
                    lost=0,
                    sets_won=3,
                    sets_lost=1,
                )
            ],
        )
        s3 = save_group_scrape_result(session, updated_result)
        assert s3["skipped"] is False
        assert s3["events"] == 2  # RESULT_PUBLISHED + TIME_CHANGED

        events = session.scalars(select(MatchEvent).order_by(MatchEvent.id)).all()
        assert [e.event_type for e in events] == ["RESULT_PUBLISHED", "TIME_CHANGED"]


def test_nominatim_geocoder_caches_coordinates() -> None:
    session_factory = _create_memory_session_factory()
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(
            200,
            text=json.dumps([{"lat": "44.6471", "lon": "10.9252"}]),
        )

    with session_factory() as session:
        venue = Venue(
            name="Palestra Barozzi",
            normalized_name="palestra barozzi",
            address="Viale Monte Kosica 136",
            city="Modena",
            province="MO",
            geocode_status="PENDING",
        )
        session.add(venue)
        session.commit()

        client = RateLimitedHttpClient(
            user_agent="VolleyBoardTest/1.0",
            min_delay_seconds=0.0,
            transport=httpx.MockTransport(handler),
        )
        geocoder = NominatimGeocoder(http_client=client, email="test@volleyboard.it")
        stats = geocoder.geocode_pending(session, limit=10)
        assert stats == {"processed": 1, "ok": 1, "not_found": 0, "error": 0}
        assert calls == 1

        # Seconda chiamata: il venue è già OK, nessuna richiesta HTTP
        assert geocoder.geocode_venue(session, venue) is True
        assert calls == 1
        assert abs((venue.lat or 0.0) - 44.6471) < 1e-4


def test_nominatim_geocoder_fallback_query() -> None:
    session_factory = _create_memory_session_factory()
    seen_queries: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        q = request.url.params.get("q", "")
        seen_queries.append(q)
        if "Palanderlini" in q:
            return httpx.Response(
                200,
                text=json.dumps([{"lat": "44.6392", "lon": "10.9211"}]),
            )
        return httpx.Response(200, text="[]")

    with session_factory() as session:
        venue = Venue(
            name="Palanderlini",
            normalized_name="palanderlini",
            address="Via Vellani Marchi snc - MO",
            city="Modena",
            province="MO",
            geocode_status="PENDING",
        )
        session.add(venue)
        session.commit()

        client = RateLimitedHttpClient(
            user_agent="VolleyBoardTest/1.0",
            min_delay_seconds=0.0,
            transport=httpx.MockTransport(handler),
        )
        geocoder = NominatimGeocoder(http_client=client, email="test@volleyboard.it")
        ok = geocoder.geocode_venue(session, venue)
        assert ok is True
        assert venue.geocode_status == "OK"
        assert len(seen_queries) >= 2
        assert any("Palanderlini" in q for q in seen_queries)


def test_normalize_database_url_and_match_indexes() -> None:
    from sqlalchemy import inspect

    from volleyboard_scraper.db.base import normalize_database_url

    assert normalize_database_url("postgres://u:p@h:5432/db") == "postgresql+psycopg://u:p@h:5432/db"
    assert (
        normalize_database_url("postgresql://u:p@h:5432/db?sslmode=require")
        == "postgresql+psycopg://u:p@h:5432/db?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql+psycopg://u:p@h:5432/db")
        == "postgresql+psycopg://u:p@h:5432/db"
    )
    assert normalize_database_url("sqlite:///volleyboard_dev.db") == "sqlite:///volleyboard_dev.db"

    engine = create_db_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    match_indexes = {idx["name"] for idx in inspect(engine).get_indexes("matches")}
    expected = {
        "ix_matches_group_id",
        "ix_matches_match_date",
        "ix_matches_status",
        "ix_matches_home_team_id",
        "ix_matches_away_team_id",
        "ix_matches_venue_id",
        "ix_matches_status_match_date",
    }
    assert expected.issubset(match_indexes)


def test_get_csi_territories_with_matches_in_window() -> None:
    from volleyboard_scraper.db.repository import get_csi_territories_with_matches_in_window

    session_factory = _create_memory_session_factory()
    now = datetime(2026, 12, 14, 18, 0, tzinfo=UTC)
    with session_factory() as session:
        g_modena = ScrapedGroup(
            organization_code="CSI",
            organization_name="CSI Modena",
            territory="Modena",
            season_label="2026-2027",
            competition_name="Open",
            category="Open",
            gender="MIXED",
            group_name="Girone A",
            source_url="https://live.centrosportivoitaliano.it/26/Pallavolo/ER/Modena/C1/G1/",
        )
        g_milano = ScrapedGroup(
            organization_code="CSI",
            organization_name="CSI Milano",
            territory="Milano",
            season_label="2026-2027",
            competition_name="Open",
            category="Open",
            gender="MIXED",
            group_name="Girone B",
            source_url="https://live.centrosportivoitaliano.it/26/Pallavolo/Lombardia/Milano/C2/G2/",
        )
        save_group_scrape_result(
            session,
            GroupScrapeResult(
                group=g_modena,
                content_hash="h1",
                matches=[
                    ScrapedMatch(
                        source_match_id="m1",
                        match_date=now + timedelta(days=2),
                        home_team="A",
                        away_team="B",
                        status="SCHEDULED",
                    )
                ],
                standings=[],
            ),
        )
        save_group_scrape_result(
            session,
            GroupScrapeResult(
                group=g_milano,
                content_hash="h2",
                matches=[
                    ScrapedMatch(
                        source_match_id="m2",
                        match_date=now + timedelta(days=25),
                        home_team="C",
                        away_team="D",
                        status="SCHEDULED",
                    )
                ],
                standings=[],
            ),
        )
        active = get_csi_territories_with_matches_in_window(
            session, days_back=1, days_ahead=7, now=now
        )
        assert active == {"Modena"}



