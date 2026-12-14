from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from volleyboard_scraper.db.models import (
    Competition,
    Group,
    Match,
    MatchEvent,
    Organization,
    Season,
    Standing,
    Team,
    Venue,
)


def _get_or_create_org(session: Session, code: str, name: str, territory: str) -> Organization:
    org = session.scalar(
        select(Organization).where(Organization.code == code, Organization.territory == territory)
    )
    if org is None:
        org = Organization(code=code, name=name, territory=territory)
        session.add(org)
        session.flush()
    return org


def _get_or_create_season(session: Session, label: str, *, is_active: bool = True) -> Season:
    season = session.scalar(select(Season).where(Season.label == label))
    if season is None:
        season = Season(label=label, is_active=is_active)
        session.add(season)
        session.flush()
    return season


def _get_or_create_competition(
    session: Session,
    *,
    org: Organization,
    season: Season,
    name: str,
    category: str,
    gender: str,
) -> Competition:
    comp = session.scalar(
        select(Competition).where(
            Competition.organization_id == org.id,
            Competition.season_id == season.id,
            Competition.name == name,
        )
    )
    if comp is None:
        comp = Competition(
            organization_id=org.id,
            season_id=season.id,
            name=name,
            category=category,
            gender=gender,
        )
        session.add(comp)
        session.flush()
    return comp


def _get_or_create_group(
    session: Session, *, competition: Competition, name: str, source_url: str
) -> Group:
    group = session.scalar(
        select(Group).where(Group.competition_id == competition.id, Group.name == name)
    )
    if group is None:
        group = Group(
            competition_id=competition.id,
            name=name,
            source_url=source_url,
            last_scraped_at=datetime.now(UTC),
        )
        session.add(group)
        session.flush()
    return group


def _get_or_create_venue(
    session: Session,
    *,
    name: str,
    normalized_name: str,
    address: str | None,
    city: str | None,
    province: str | None,
    lat: float | None,
    lng: float | None,
    geocode_status: str,
) -> Venue:
    venue = session.scalar(
        select(Venue).where(Venue.normalized_name == normalized_name, Venue.city == city)
    )
    if venue is None:
        venue = Venue(
            name=name,
            normalized_name=normalized_name,
            address=address,
            city=city,
            province=province,
            lat=lat,
            lng=lng,
            geocoded_at=datetime.now(UTC) if geocode_status == "OK" else None,
            geocode_status=geocode_status,
        )
        session.add(venue)
        session.flush()
    return venue


def _get_or_create_team(
    session: Session,
    *,
    org: Organization,
    season: Season,
    competition: Competition,
    name: str,
    normalized_name: str,
    club_name: str | None = None,
) -> Team:
    team = session.scalar(
        select(Team).where(
            Team.competition_id == competition.id, Team.normalized_name == normalized_name
        )
    )
    if team is None:
        team = Team(
            organization_id=org.id,
            season_id=season.id,
            competition_id=competition.id,
            name=name,
            normalized_name=normalized_name,
            club_name=club_name,
        )
        session.add(team)
        session.flush()
    return team


def _upsert_match(
    session: Session,
    *,
    group: Group,
    source_match_id: str,
    round_number: int,
    round_label: str,
    match_number: str,
    match_date: datetime | None,
    home_team: Team,
    away_team: Team | None,
    venue: Venue | None,
    is_bye: bool,
    status: str,
    home_sets: int | None,
    away_sets: int | None,
    set_scores: list[str],
) -> tuple[Match, bool]:
    existing = session.scalar(
        select(Match).where(
            Match.group_id == group.id, Match.source_match_id == source_match_id
        )
    )
    if existing is not None:
        return existing, False
    match = Match(
        group_id=group.id,
        source_match_id=source_match_id,
        round_number=round_number,
        round_label=round_label,
        match_number=match_number,
        match_date=match_date,
        home_team_id=home_team.id,
        away_team_id=away_team.id if away_team else None,
        venue_id=venue.id if venue else None,
        is_bye=is_bye,
        status=status,
        home_sets=home_sets,
        away_sets=away_sets,
        set_scores=set_scores,
    )
    session.add(match)
    session.flush()
    return match, True


def _upsert_standing(
    session: Session,
    *,
    group: Group,
    team: Team,
    rank: int,
    points: int,
    played: int,
    won: int,
    lost: int,
    sets_won: int,
    sets_lost: int,
    points_won: int,
    points_lost: int,
    penalty_points: int = 0,
) -> None:
    existing = session.scalar(
        select(Standing).where(Standing.group_id == group.id, Standing.team_id == team.id)
    )
    if existing is not None:
        return
    session.add(
        Standing(
            group_id=group.id,
            team_id=team.id,
            rank=rank,
            points=points,
            played=played,
            won=won,
            lost=lost,
            sets_won=sets_won,
            sets_lost=sets_lost,
            points_won=points_won,
            points_lost=points_lost,
            penalty_points=penalty_points,
        )
    )


def seed_demo_data(session: Session) -> dict[str, int]:
    """Popola dati realistici CSI Modena + SuperLega in modo idempotente."""
    now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    season = _get_or_create_season(session, "2026-2027", is_active=True)

    # 1) CSI Modena — Open Misto Girone A
    csi_org = _get_or_create_org(session, "CSI", "CSI Modena", "Modena")
    csi_comp = _get_or_create_competition(
        session,
        org=csi_org,
        season=season,
        name="Open Misto Provinciale",
        category="CSI Open Misto",
        gender="MIXED",
    )
    csi_group = _get_or_create_group(
        session,
        competition=csi_comp,
        name="Girone A",
        source_url="https://live.centrosportivoitaliano.it/modena/pvo/open-misto-a",
    )

    palestre_csi = [
        _get_or_create_venue(
            session,
            name="Palestra ITC Barozzi",
            normalized_name="palestra itc barozzi",
            address="Viale Monte Kosica 136",
            city="Modena",
            province="MO",
            lat=44.6512,
            lng=10.9203,
            geocode_status="OK",
        ),
        _get_or_create_venue(
            session,
            name="Palestra Scuole Medie Ferraris",
            normalized_name="palestra scuole medie ferraris",
            address="Via divisione Acqui 160",
            city="Modena",
            province="MO",
            lat=44.6295,
            lng=10.9412,
            geocode_status="OK",
        ),
        _get_or_create_venue(
            session,
            name="Palestra Comunale Formigine",
            normalized_name="palestra comunale formigine",
            address="Via della Repubblica 4",
            city="Formigine",
            province="MO",
            lat=None,
            lng=None,
            geocode_status="PENDING",
        ),
    ]

    csi_teams = [
        _get_or_create_team(
            session,
            org=csi_org,
            season=season,
            competition=csi_comp,
            name="Pol. Madonnina Volley",
            normalized_name="pol madonnina volley",
            club_name="Polisportiva Madonnina",
        ),
        _get_or_create_team(
            session,
            org=csi_org,
            season=season,
            competition=csi_comp,
            name="San Faustino Mixed",
            normalized_name="san faustino mixed",
            club_name="US San Faustino",
        ),
        _get_or_create_team(
            session,
            org=csi_org,
            season=season,
            competition=csi_comp,
            name="Formigine Aces",
            normalized_name="formigine aces",
            club_name="PGS Formigine",
        ),
        _get_or_create_team(
            session,
            org=csi_org,
            season=season,
            competition=csi_comp,
            name="Carpi Smash",
            normalized_name="carpi smash",
            club_name="CSI Carpi",
        ),
        _get_or_create_team(
            session,
            org=csi_org,
            season=season,
            competition=csi_comp,
            name="Sassuolo NetRunners",
            normalized_name="sassuolo netrunners",
            club_name="Sassuolo Volley",
        ),
    ]

    csi_matches_spec = [
        (
            "csi-mo-001",
            1,
            "1a Giornata",
            "101",
            now - timedelta(days=5, hours=2),
            csi_teams[0],
            csi_teams[1],
            palestre_csi[0],
            False,
            "FINISHED",
            3,
            1,
            ["25-21", "22-25", "25-19", "25-18"],
        ),
        (
            "csi-mo-002",
            1,
            "1a Giornata",
            "102",
            now - timedelta(days=4, hours=1),
            csi_teams[2],
            csi_teams[3],
            palestre_csi[2],
            False,
            "FINISHED",
            3,
            2,
            ["25-23", "20-25", "25-17", "21-25", "15-12"],
        ),
        (
            "csi-mo-003",
            1,
            "1a Giornata",
            "103",
            None,
            csi_teams[4],
            None,
            None,
            True,
            "SCHEDULED",
            None,
            None,
            [],
        ),
        (
            "csi-mo-004",
            2,
            "2a Giornata",
            "201",
            now + timedelta(days=2, hours=2),
            csi_teams[1],
            csi_teams[2],
            palestre_csi[1],
            False,
            "SCHEDULED",
            None,
            None,
            [],
        ),
        (
            "csi-mo-005",
            2,
            "2a Giornata",
            "202",
            now + timedelta(days=3, hours=3),
            csi_teams[3],
            csi_teams[4],
            palestre_csi[0],
            False,
            "POSTPONED",
            None,
            None,
            [],
        ),
        (
            "csi-mo-006",
            3,
            "3a Giornata",
            "301",
            None,
            csi_teams[0],
            csi_teams[4],
            palestre_csi[1],
            False,
            "TBD",
            None,
            None,
            [],
        ),
    ]

    created_events = 0
    for spec in csi_matches_spec:
        match_obj, was_created = _upsert_match(
            session,
            group=csi_group,
            source_match_id=spec[0],
            round_number=spec[1],
            round_label=spec[2],
            match_number=spec[3],
            match_date=spec[4],
            home_team=spec[5],
            away_team=spec[6],
            venue=spec[7],
            is_bye=spec[8],
            status=spec[9],
            home_sets=spec[10],
            away_sets=spec[11],
            set_scores=spec[12],
        )
        if was_created and spec[0] in {"csi-mo-001", "csi-mo-005"}:
            event_type = "RESULT_PUBLISHED" if spec[9] == "FINISHED" else "POSTPONED"
            session.add(
                MatchEvent(
                    match_id=match_obj.id,
                    event_type=event_type,
                    payload={"source": "seed", "status": spec[9], "set_scores": spec[12]},
                )
            )
            created_events += 1

    csi_standings_spec = [
        (csi_teams[0], 1, 3, 1, 1, 0, 3, 1, 97, 83, 0),
        (csi_teams[2], 2, 2, 1, 1, 0, 3, 2, 116, 102, 0),
        (csi_teams[3], 3, 1, 1, 0, 1, 2, 3, 102, 116, 0),
        (csi_teams[4], 4, 0, 0, 0, 0, 0, 0, 0, 0, 0),
        (csi_teams[1], 5, -1, 1, 0, 1, 1, 3, 83, 97, 1),
    ]
    for st in csi_standings_spec:
        _upsert_standing(
            session,
            group=csi_group,
            team=st[0],
            rank=st[1],
            points=st[2],
            played=st[3],
            won=st[4],
            lost=st[5],
            sets_won=st[6],
            sets_lost=st[7],
            points_won=st[8],
            points_lost=st[9],
            penalty_points=st[10],
        )

    # 2) Lega Pallavolo Serie A — SuperLega Credem Banca
    lega_org = _get_or_create_org(
        session, "LEGAVOLLEY", "Lega Pallavolo Serie A", "Nazionale"
    )
    lega_comp = _get_or_create_competition(
        session,
        org=lega_org,
        season=season,
        name="SuperLega Credem Banca",
        category="SuperLega",
        gender="M",
    )
    lega_group = _get_or_create_group(
        session,
        competition=lega_comp,
        name="Regular Season",
        source_url="https://www.legavolley.it/calendario/?Anno=2026&IdCampionato=1001",
    )
    palapanini = _get_or_create_venue(
        session,
        name="PalaPanini",
        normalized_name="palapanini",
        address="Viale dello Sport 25",
        city="Modena",
        province="MO",
        lat=44.6334,
        lng=10.9519,
        geocode_status="OK",
    )
    palabarton = _get_or_create_venue(
        session,
        name="PalaBarton Energy",
        normalized_name="palabarton energy",
        address="Piazzale Paolo Rossi",
        city="Perugia",
        province="PG",
        lat=43.1066,
        lng=12.3578,
        geocode_status="OK",
    )
    lega_teams = [
        _get_or_create_team(
            session,
            org=lega_org,
            season=season,
            competition=lega_comp,
            name="Valsa Group Modena",
            normalized_name="valsa group modena",
            club_name="Modena Volley",
        ),
        _get_or_create_team(
            session,
            org=lega_org,
            season=season,
            competition=lega_comp,
            name="Sir Susa Vim Perugia",
            normalized_name="sir susa vim perugia",
            club_name="Sir Safety Perugia",
        ),
        _get_or_create_team(
            session,
            org=lega_org,
            season=season,
            competition=lega_comp,
            name="Itas Trentino",
            normalized_name="itas trentino",
            club_name="Trentino Volley",
        ),
        _get_or_create_team(
            session,
            org=lega_org,
            season=season,
            competition=lega_comp,
            name="Cucine Lube Civitanova",
            normalized_name="cucine lube civitanova",
            club_name="Volley Lube",
        ),
    ]

    _upsert_match(
        session,
        group=lega_group,
        source_match_id="sl-001",
        round_number=1,
        round_label="1a Giornata Andata",
        match_number="SL-101",
        match_date=now - timedelta(days=3),
        home_team=lega_teams[0],
        away_team=lega_teams[1],
        venue=palapanini,
        is_bye=False,
        status="FINISHED",
        home_sets=1,
        away_sets=3,
        set_scores=["25-22", "21-25", "19-25", "23-25"],
    )
    _upsert_match(
        session,
        group=lega_group,
        source_match_id="sl-002",
        round_number=2,
        round_label="2a Giornata Andata",
        match_number="SL-201",
        match_date=now + timedelta(days=4, hours=1),
        home_team=lega_teams[1],
        away_team=lega_teams[2],
        venue=palabarton,
        is_bye=False,
        status="SCHEDULED",
        home_sets=None,
        away_sets=None,
        set_scores=[],
    )

    lega_standings = [
        (lega_teams[1], 1, 3, 1, 1, 0, 3, 1, 97, 88, 0),
        (lega_teams[0], 2, 0, 1, 0, 1, 1, 3, 88, 97, 0),
        (lega_teams[2], 3, 0, 0, 0, 0, 0, 0, 0, 0, 0),
        (lega_teams[3], 4, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    ]
    for st in lega_standings:
        _upsert_standing(
            session,
            group=lega_group,
            team=st[0],
            rank=st[1],
            points=st[2],
            played=st[3],
            won=st[4],
            lost=st[5],
            sets_won=st[6],
            sets_lost=st[7],
            points_won=st[8],
            points_lost=st[9],
            penalty_points=st[10],
        )

    session.commit()
    return {
        "organizations": 2,
        "groups": 2,
        "teams": len(csi_teams) + len(lega_teams),
        "matches": len(csi_matches_spec) + 2,
        "events": created_events,
    }
