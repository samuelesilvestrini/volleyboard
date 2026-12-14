from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from volleyboard_scraper.core.normalizer import normalize_name, normalize_venue_name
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
from volleyboard_scraper.schemas.scraped import (
    GroupScrapeResult,
    ScrapedGroup,
    ScrapedMatch,
    ScrapedStanding,
    ScrapedVenue,
)


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def get_or_create_organization(
    session: Session, *, code: str, name: str, territory: str
) -> Organization:
    org = session.scalar(
        select(Organization).where(
            Organization.code == code,
            Organization.territory == territory,
        )
    )
    if org is None:
        org = Organization(code=code, name=name, territory=territory)
        session.add(org)
        session.flush()
    return org


def get_or_create_season(session: Session, label: str, *, is_active: bool = True) -> Season:
    season = session.scalar(select(Season).where(Season.label == label))
    if season is None:
        season = Season(label=label, is_active=is_active)
        session.add(season)
        session.flush()
    return season


def get_or_create_competition(
    session: Session,
    *,
    organization: Organization,
    season: Season,
    name: str,
    category: str,
    gender: str,
) -> Competition:
    comp = session.scalar(
        select(Competition).where(
            Competition.organization_id == organization.id,
            Competition.season_id == season.id,
            Competition.name == name,
        )
    )
    if comp is None:
        comp = Competition(
            organization_id=organization.id,
            season_id=season.id,
            name=name,
            category=category,
            gender=gender,
        )
        session.add(comp)
        session.flush()
    return comp


def get_or_create_group(
    session: Session, *, competition: Competition, scraped_group: ScrapedGroup
) -> Group:
    group = session.scalar(
        select(Group).where(Group.source_url == scraped_group.source_url)
    )
    if group is None:
        group = session.scalar(
            select(Group).where(
                Group.competition_id == competition.id,
                Group.name == scraped_group.group_name,
            )
        )
    if group is None:
        group = Group(
            competition_id=competition.id,
            name=scraped_group.group_name,
            source_url=scraped_group.source_url,
        )
        session.add(group)
        session.flush()
    return group


def get_or_create_venue(session: Session, scraped_venue: ScrapedVenue) -> Venue:
    norm_name = normalize_venue_name(scraped_venue.name)
    venue = session.scalar(
        select(Venue).where(
            Venue.normalized_name == norm_name,
            Venue.city == scraped_venue.city,
        )
    )
    has_coords = scraped_venue.lat is not None and scraped_venue.lng is not None
    if venue is None:
        venue = Venue(
            name=scraped_venue.name.strip(),
            normalized_name=norm_name,
            address=scraped_venue.address.strip() if scraped_venue.address else None,
            city=scraped_venue.city.strip() if scraped_venue.city else None,
            province=scraped_venue.province.strip() if scraped_venue.province else None,
            lat=scraped_venue.lat if has_coords else None,
            lng=scraped_venue.lng if has_coords else None,
            geocoded_at=datetime.now(UTC) if has_coords else None,
            geocode_status="OK" if has_coords else "PENDING",
        )
        session.add(venue)
        session.flush()
    else:
        if not venue.address and scraped_venue.address:
            venue.address = scraped_venue.address.strip()
        if not venue.province and scraped_venue.province:
            venue.province = scraped_venue.province.strip()
        if has_coords and (venue.lat is None or venue.lng is None):
            venue.lat = scraped_venue.lat
            venue.lng = scraped_venue.lng
            venue.geocoded_at = datetime.now(UTC)
            venue.geocode_status = "OK"
    return venue


def get_or_create_team(
    session: Session,
    *,
    organization: Organization,
    season: Season,
    competition: Competition,
    team_name: str,
    club_name: str | None = None,
) -> Team:
    norm_name = normalize_name(team_name)
    team = session.scalar(
        select(Team).where(
            Team.competition_id == competition.id,
            Team.normalized_name == norm_name,
        )
    )
    if team is None:
        team = Team(
            organization_id=organization.id,
            season_id=season.id,
            competition_id=competition.id,
            name=team_name.strip(),
            normalized_name=norm_name,
            club_name=club_name.strip() if club_name else None,
        )
        session.add(team)
        session.flush()
    return team


def should_skip_group(group: Group, content_hash: str) -> bool:
    return bool(group.last_content_hash and group.last_content_hash == content_hash)


def mark_group_scraped(group: Group, content_hash: str) -> None:
    group.last_content_hash = content_hash
    group.last_scraped_at = datetime.now(UTC)


def _record_event(
    session: Session, *, match: Match, event_type: str, payload: dict[str, Any]
) -> MatchEvent:
    event = MatchEvent(match_id=match.id, event_type=event_type, payload=payload)
    session.add(event)
    return event


def upsert_match(
    session: Session,
    *,
    group: Group,
    organization: Organization,
    season: Season,
    competition: Competition,
    scraped: ScrapedMatch,
) -> tuple[Match, int]:
    home_team = get_or_create_team(
        session,
        organization=organization,
        season=season,
        competition=competition,
        team_name=scraped.home_team,
    )
    away_team: Team | None = None
    if not scraped.is_bye and scraped.away_team:
        away_team = get_or_create_team(
            session,
            organization=organization,
            season=season,
            competition=competition,
            team_name=scraped.away_team,
        )

    venue: Venue | None = None
    if scraped.venue and scraped.venue.name.strip():
        venue = get_or_create_venue(session, scraped.venue)

    new_date = _ensure_utc(scraped.match_date)
    new_venue_id = venue.id if venue else None

    existing = session.scalar(
        select(Match).where(
            Match.group_id == group.id,
            Match.source_match_id == scraped.source_match_id,
        )
    )
    if existing is None:
        match = Match(
            group_id=group.id,
            round_number=scraped.round_number,
            round_label=scraped.round_label,
            match_number=scraped.match_number,
            match_date=new_date,
            home_team_id=home_team.id,
            away_team_id=away_team.id if away_team else None,
            venue_id=new_venue_id,
            is_bye=scraped.is_bye,
            status=scraped.status,
            home_sets=scraped.home_sets,
            away_sets=scraped.away_sets,
            set_scores=list(scraped.set_scores),
            source_match_id=scraped.source_match_id,
        )
        session.add(match)
        session.flush()
        return match, 0

    events_created = 0
    old_date = _ensure_utc(existing.match_date)
    old_status = existing.status
    old_venue_id = existing.venue_id
    old_home_sets = existing.home_sets
    old_away_sets = existing.away_sets
    old_set_scores = list(existing.set_scores or [])

    if scraped.status == "POSTPONED" and old_status != "POSTPONED":
        _record_event(
            session,
            match=existing,
            event_type="POSTPONED",
            payload={
                "old_status": old_status,
                "new_status": "POSTPONED",
                "old_date": old_date.isoformat() if old_date else None,
            },
        )
        events_created += 1
    elif scraped.status == "FINISHED" and (
        old_status != "FINISHED"
        or old_home_sets != scraped.home_sets
        or old_away_sets != scraped.away_sets
        or old_set_scores != list(scraped.set_scores)
    ):
        _record_event(
            session,
            match=existing,
            event_type="RESULT_PUBLISHED",
            payload={
                "old_score": f"{old_home_sets}-{old_away_sets}"
                if old_home_sets is not None and old_away_sets is not None
                else None,
                "new_score": f"{scraped.home_sets}-{scraped.away_sets}",
                "set_scores": list(scraped.set_scores),
            },
        )
        events_created += 1

    if old_date != new_date:
        _record_event(
            session,
            match=existing,
            event_type="TIME_CHANGED",
            payload={
                "old_date": old_date.isoformat() if old_date else None,
                "new_date": new_date.isoformat() if new_date else None,
            },
        )
        events_created += 1

    if old_venue_id != new_venue_id:
        _record_event(
            session,
            match=existing,
            event_type="VENUE_CHANGED",
            payload={
                "old_venue_id": old_venue_id,
                "new_venue_id": new_venue_id,
            },
        )
        events_created += 1

    existing.round_number = scraped.round_number
    existing.round_label = scraped.round_label
    existing.match_number = scraped.match_number
    existing.match_date = new_date
    existing.home_team_id = home_team.id
    existing.away_team_id = away_team.id if away_team else None
    existing.venue_id = new_venue_id
    existing.is_bye = scraped.is_bye
    existing.status = scraped.status
    existing.home_sets = scraped.home_sets
    existing.away_sets = scraped.away_sets
    existing.set_scores = list(scraped.set_scores)
    session.flush()
    return existing, events_created


def upsert_standings(
    session: Session,
    *,
    group: Group,
    organization: Organization,
    season: Season,
    competition: Competition,
    items: list[ScrapedStanding],
) -> int:
    count = 0
    for item in items:
        team = get_or_create_team(
            session,
            organization=organization,
            season=season,
            competition=competition,
            team_name=item.team_name,
        )
        existing = session.scalar(
            select(Standing).where(
                Standing.group_id == group.id,
                Standing.team_id == team.id,
            )
        )
        if existing is None:
            existing = Standing(
                group_id=group.id,
                team_id=team.id,
                rank=item.rank,
                points=item.points,
                played=item.played,
                won=item.won,
                lost=item.lost,
                sets_won=item.sets_won,
                sets_lost=item.sets_lost,
                points_won=item.points_won,
                points_lost=item.points_lost,
                penalty_points=item.penalty_points,
            )
            session.add(existing)
        else:
            existing.rank = item.rank
            existing.points = item.points
            existing.played = item.played
            existing.won = item.won
            existing.lost = item.lost
            existing.sets_won = item.sets_won
            existing.sets_lost = item.sets_lost
            existing.points_won = item.points_won
            existing.points_lost = item.points_lost
            existing.penalty_points = item.penalty_points
        count += 1
    session.flush()
    return count


def save_group_scrape_result(
    session: Session,
    result: GroupScrapeResult,
    *,
    force: bool = False,
) -> dict[str, int | bool]:
    g = result.group
    org = get_or_create_organization(
        session,
        code=g.organization_code,
        name=g.organization_name,
        territory=g.territory,
    )
    season = get_or_create_season(session, g.season_label, is_active=True)
    comp = get_or_create_competition(
        session,
        organization=org,
        season=season,
        name=g.competition_name,
        category=g.category,
        gender=g.gender,
    )
    group = get_or_create_group(session, competition=comp, scraped_group=g)

    if not force and should_skip_group(group, result.content_hash):
        group.last_scraped_at = datetime.now(UTC)
        session.commit()
        return {"skipped": True, "matches": 0, "standings": 0, "events": 0}

    # 1. Pre-carica e crea in batch tutte le squadre della competizione
    existing_teams = session.scalars(
        select(Team).where(Team.competition_id == comp.id)
    ).all()
    teams_by_norm: dict[str, Team] = {t.normalized_name: t for t in existing_teams}
    new_teams: list[Team] = []

    def _ensure_team(team_name: str) -> Team:
        norm = normalize_name(team_name)
        team = teams_by_norm.get(norm)
        if team is None:
            team = Team(
                organization_id=org.id,
                season_id=season.id,
                competition_id=comp.id,
                name=team_name.strip(),
                normalized_name=norm,
                club_name=None,
            )
            teams_by_norm[norm] = team
            new_teams.append(team)
        return team

    for m in result.matches:
        _ensure_team(m.home_team)
        if not m.is_bye and m.away_team:
            _ensure_team(m.away_team)
    for st in result.standings:
        _ensure_team(st.team_name)

    if new_teams:
        session.add_all(new_teams)
        session.flush()

    # 2. Pre-carica e crea in batch tutte le palestre usate dal girone
    venue_norms = {
        normalize_venue_name(m.venue.name)
        for m in result.matches
        if m.venue and m.venue.name.strip()
    }
    venues_by_key: dict[tuple[str, str | None], Venue] = {}
    if venue_norms:
        existing_venues = session.scalars(
            select(Venue).where(Venue.normalized_name.in_(venue_norms))
        ).all()
        for v in existing_venues:
            venues_by_key[(v.normalized_name, v.city)] = v

    new_venues: list[Venue] = []
    for m in result.matches:
        if not m.venue or not m.venue.name.strip():
            continue
        sv = m.venue
        norm_v = normalize_venue_name(sv.name)
        city_clean = sv.city.strip() if sv.city else None
        key = (norm_v, city_clean)
        has_coords = sv.lat is not None and sv.lng is not None
        venue = venues_by_key.get(key)
        if venue is None:
            venue = Venue(
                name=sv.name.strip(),
                normalized_name=norm_v,
                address=sv.address.strip() if sv.address else None,
                city=city_clean,
                province=sv.province.strip() if sv.province else None,
                lat=sv.lat if has_coords else None,
                lng=sv.lng if has_coords else None,
                geocoded_at=datetime.now(UTC) if has_coords else None,
                geocode_status="OK" if has_coords else "PENDING",
            )
            venues_by_key[key] = venue
            new_venues.append(venue)
        else:
            if not venue.address and sv.address:
                venue.address = sv.address.strip()
            if not venue.province and sv.province:
                venue.province = sv.province.strip()
            if has_coords and (venue.lat is None or venue.lng is None):
                venue.lat = sv.lat
                venue.lng = sv.lng
                venue.geocoded_at = datetime.now(UTC)
                venue.geocode_status = "OK"

    if new_venues:
        session.add_all(new_venues)
        session.flush()

    # 3. Pre-carica e aggiorna/inserisce in batch tutte le partite del girone
    existing_matches = session.scalars(
        select(Match).where(Match.group_id == group.id)
    ).all()
    matches_by_src: dict[str, Match] = {m.source_match_id: m for m in existing_matches}
    new_matches: list[Match] = []
    total_events = 0

    for scraped in result.matches:
        home_team = teams_by_norm[normalize_name(scraped.home_team)]
        away_team = (
            teams_by_norm[normalize_name(scraped.away_team)]
            if (not scraped.is_bye and scraped.away_team)
            else None
        )
        venue_obj: Venue | None = None
        if scraped.venue and scraped.venue.name.strip():
            v_key = (
                normalize_venue_name(scraped.venue.name),
                scraped.venue.city.strip() if scraped.venue.city else None,
            )
            venue_obj = venues_by_key.get(v_key)

        new_date = _ensure_utc(scraped.match_date)
        new_venue_id = venue_obj.id if venue_obj else None
        existing = matches_by_src.get(scraped.source_match_id)

        if existing is None:
            match = Match(
                group_id=group.id,
                round_number=scraped.round_number,
                round_label=scraped.round_label,
                match_number=scraped.match_number,
                match_date=new_date,
                home_team_id=home_team.id,
                away_team_id=away_team.id if away_team else None,
                venue_id=new_venue_id,
                is_bye=scraped.is_bye,
                status=scraped.status,
                home_sets=scraped.home_sets,
                away_sets=scraped.away_sets,
                set_scores=list(scraped.set_scores),
                source_match_id=scraped.source_match_id,
            )
            matches_by_src[scraped.source_match_id] = match
            new_matches.append(match)
            continue

        old_date = _ensure_utc(existing.match_date)
        old_status = existing.status
        old_venue_id = existing.venue_id
        old_home_sets = existing.home_sets
        old_away_sets = existing.away_sets
        old_set_scores = list(existing.set_scores or [])

        if scraped.status == "POSTPONED" and old_status != "POSTPONED":
            _record_event(
                session,
                match=existing,
                event_type="POSTPONED",
                payload={
                    "old_status": old_status,
                    "new_status": "POSTPONED",
                    "old_date": old_date.isoformat() if old_date else None,
                },
            )
            total_events += 1
        elif scraped.status == "FINISHED" and (
            old_status != "FINISHED"
            or old_home_sets != scraped.home_sets
            or old_away_sets != scraped.away_sets
            or old_set_scores != list(scraped.set_scores)
        ):
            _record_event(
                session,
                match=existing,
                event_type="RESULT_PUBLISHED",
                payload={
                    "old_score": f"{old_home_sets}-{old_away_sets}"
                    if old_home_sets is not None and old_away_sets is not None
                    else None,
                    "new_score": f"{scraped.home_sets}-{scraped.away_sets}",
                    "set_scores": list(scraped.set_scores),
                },
            )
            total_events += 1

        if old_date != new_date:
            _record_event(
                session,
                match=existing,
                event_type="TIME_CHANGED",
                payload={
                    "old_date": old_date.isoformat() if old_date else None,
                    "new_date": new_date.isoformat() if new_date else None,
                },
            )
            total_events += 1

        if old_venue_id != new_venue_id:
            _record_event(
                session,
                match=existing,
                event_type="VENUE_CHANGED",
                payload={
                    "old_venue_id": old_venue_id,
                    "new_venue_id": new_venue_id,
                },
            )
            total_events += 1

        existing.round_number = scraped.round_number
        existing.round_label = scraped.round_label
        existing.match_number = scraped.match_number
        existing.match_date = new_date
        existing.home_team_id = home_team.id
        existing.away_team_id = away_team.id if away_team else None
        existing.venue_id = new_venue_id
        existing.is_bye = scraped.is_bye
        existing.status = scraped.status
        existing.home_sets = scraped.home_sets
        existing.away_sets = scraped.away_sets
        existing.set_scores = list(scraped.set_scores)

    if new_matches:
        session.add_all(new_matches)

    # 4. Pre-carica e aggiorna/inserisce in batch la classifica del girone
    existing_standings = session.scalars(
        select(Standing).where(Standing.group_id == group.id)
    ).all()
    standings_by_team: dict[int, Standing] = {st.team_id: st for st in existing_standings}
    new_standings: list[Standing] = []

    for item in result.standings:
        team = teams_by_norm[normalize_name(item.team_name)]
        existing_st = standings_by_team.get(team.id)
        if existing_st is None:
            st_obj = Standing(
                group_id=group.id,
                team_id=team.id,
                rank=item.rank,
                points=item.points,
                played=item.played,
                won=item.won,
                lost=item.lost,
                sets_won=item.sets_won,
                sets_lost=item.sets_lost,
                points_won=item.points_won,
                points_lost=item.points_lost,
                penalty_points=item.penalty_points,
            )
            standings_by_team[team.id] = st_obj
            new_standings.append(st_obj)
        else:
            existing_st.rank = item.rank
            existing_st.points = item.points
            existing_st.played = item.played
            existing_st.won = item.won
            existing_st.lost = item.lost
            existing_st.sets_won = item.sets_won
            existing_st.sets_lost = item.sets_lost
            existing_st.points_won = item.points_won
            existing_st.points_lost = item.points_lost
            existing_st.penalty_points = item.penalty_points

    if new_standings:
        session.add_all(new_standings)

    mark_group_scraped(group, result.content_hash)
    session.commit()
    return {
        "skipped": False,
        "matches": len(result.matches),
        "standings": len(result.standings),
        "events": total_events,
    }


def get_csi_territories_with_matches_in_window(
    session: Session,
    *,
    days_back: int = 1,
    days_ahead: int = 7,
    now: datetime | None = None,
) -> set[str]:
    """Restituisce i territori CSI che hanno almeno una gara nella settimana corrente."""
    ref = now or datetime.now(UTC)
    window_start = ref - timedelta(days=days_back)
    window_end = ref + timedelta(days=days_ahead)
    rows = session.scalars(
        select(Organization.territory)
        .join(Competition, Competition.organization_id == Organization.id)
        .join(Group, Group.competition_id == Competition.id)
        .join(Match, Match.group_id == Group.id)
        .where(
            Organization.code == "CSI",
            Match.match_date.is_not(None),
            Match.match_date >= window_start,
            Match.match_date <= window_end,
        )
        .distinct()
    ).all()
    return {t for t in rows if t}


def purge_demo_seed_data(session: Session) -> dict[str, int]:
    """Rimuove i gironi demo inseriti dal seed iniziale per lasciare spazio ai dati reali."""
    demo_urls = [
        "https://live.centrosportivoitaliano.it/modena/pvo/open-misto-a",
        "https://www.legavolley.it/calendario/?Anno=2026&IdCampionato=1001",
    ]
    deleted_groups = 0
    for url in demo_urls:
        group = session.scalar(select(Group).where(Group.source_url == url))
        if group is None:
            continue
        has_demo_matches = session.scalar(
            select(Match.id).where(
                Match.group_id == group.id,
                (Match.source_match_id.like("csi-mo-%"))
                | (Match.source_match_id.like("sl-%")),
            )
        )
        if has_demo_matches is not None:
            comp = session.scalar(
                select(Competition).where(Competition.id == group.competition_id)
            )
            session.delete(group)
            session.flush()
            deleted_groups += 1
            if comp is not None:
                remaining_groups = session.scalar(
                    select(Group.id).where(Group.competition_id == comp.id)
                )
                if remaining_groups is None:
                    session.delete(comp)
                    session.flush()

    session.commit()
    return {"deleted_groups": deleted_groups}
