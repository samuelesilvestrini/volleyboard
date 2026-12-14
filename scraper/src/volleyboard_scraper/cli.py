from __future__ import annotations

import argparse
import sys

from sqlalchemy.orm import Session, sessionmaker

from volleyboard_scraper.adapters import (
    CsiLiveScraper,
    FipavModenaScraper,
    FipavOnlineScraper,
    FipavSerieBScraper,
    LegaVolleyScraper,
)
from volleyboard_scraper.config import get_settings
from volleyboard_scraper.core.geocoder import NominatimGeocoder
from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.db import Base, create_db_engine, create_session_factory
from volleyboard_scraper.db.repository import (
    purge_demo_seed_data,
    save_group_scrape_result,
)
from volleyboard_scraper.schemas.scraped import GroupScrapeResult
from volleyboard_scraper.seed import seed_demo_data


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="volleyboard-scraper",
        description="CLI per ingestion, seed e geocoding di VolleyBoard",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("seed", help="Popola dati demo realistici (CSI Modena + SuperLega)")

    scrape_p = sub.add_parser("scrape", help="Esegue lo scraping di uno o tutti gli adapter")
    scrape_p.add_argument(
        "--adapter",
        default="csi_live",
        choices=["csi_live", "legavolley", "fipav", "all"],
        help="Adapter federazione da eseguire",
    )
    scrape_p.add_argument("--committee", default="Modena", help="Comitato CSI (es. Modena)")
    scrape_p.add_argument("--region", default="Emilia-Romagna", help="Regione CSI")
    scrape_p.add_argument("--season", default="26", help="Codice stagione CSI (es. 26)")
    scrape_p.add_argument(
        "--fipav-scope",
        default="all",
        choices=["all", "serie_b", "parma", "modena"],
        help="Perimetro FIPAV da scaricare",
    )
    scrape_p.add_argument(
        "--fipav-limit",
        type=int,
        default=8,
        help="Limite massimo gironi per FIPAV Parma / Modena (0 = tutti)",
    )
    scrape_p.add_argument(
        "--limit", type=int, default=0, help="Limite massimo gironi per adapter (0 = tutti)"
    )
    scrape_p.add_argument(
        "--dry-run", action="store_true", help="Non scrive su DB, stampa solo il riepilogo"
    )
    scrape_p.add_argument(
        "--force", action="store_true", help="Ignora la cache hash SHA-256"
    )
    scrape_p.add_argument(
        "--purge-seed",
        action="store_true",
        help="Elimina i vecchi record demo del seed prima di importare i dati reali",
    )
    scrape_p.add_argument(
        "--geocode", action="store_true", help="Geocodifica le nuove palestre al termine"
    )

    geo_p = sub.add_parser("geocode", help="Geocodifica le palestre PENDING via Nominatim")
    geo_p.add_argument("--limit", type=int, default=50, help="Massimo palestre per run")
    geo_p.add_argument(
        "--org",
        default=None,
        choices=["CSI", "FIPAV", "LEGAVOLLEY"],
        help="Filtra le palestre per federazione (CSI, FIPAV, LEGAVOLLEY)",
    )
    return parser


def _ensure_sqlite_schema(database_url: str, engine: object) -> None:
    if database_url.startswith("sqlite"):
        Base.metadata.create_all(engine)  # type: ignore[arg-type]


def _cmd_seed() -> int:
    settings = get_settings()
    engine = create_db_engine(settings.database_url)
    _ensure_sqlite_schema(settings.database_url, engine)
    session_factory = create_session_factory(engine)
    with session_factory() as session:
        stats = seed_demo_data(session)
    print(f"Seed completato: {stats}")
    return 0


def _cmd_geocode(limit: int, org: str | None = None) -> int:
    settings = get_settings()
    engine = create_db_engine(settings.database_url)
    session_factory = create_session_factory(engine)
    with RateLimitedHttpClient(
        user_agent=settings.user_agent,
        min_delay_seconds=settings.nominatim_rate_limit_seconds,
    ) as client:
        geocoder = NominatimGeocoder(
            http_client=client,
            base_url=settings.nominatim_base_url,
            email=settings.nominatim_email,
        )
        with session_factory() as session:
            stats = geocoder.geocode_pending(session, limit=limit, org_code=org)
    print(f"Geocoding completato: {stats}")
    return 0


def _save_result(
    session_factory: sessionmaker[Session],
    result: GroupScrapeResult,
    *,
    dry_run: bool,
    force: bool,
) -> bool:
    if dry_run:
        print(
            f"[DRY-RUN] {result.group.organization_code} · "
            f"{result.group.competition_name} / {result.group.group_name}: "
            f"{len(result.matches)} partite, {len(result.standings)} righe classifica"
        )
        return False
    with session_factory() as session:
        stats = save_group_scrape_result(session, result, force=force)
        return bool(stats["skipped"])


def _run_csi_live(
    client: RateLimitedHttpClient,
    session_factory: sessionmaker[Session],
    args: argparse.Namespace,
) -> tuple[int, int]:
    committee_slug = (
        args.committee.capitalize() if args.committee.islower() else args.committee
    )
    scraper = CsiLiveScraper(
        client,
        committee_slug=committee_slug,
        region_slug=args.region,
        season_code=args.season,
    )
    groups = scraper.fetch_groups()
    if args.limit > 0:
        groups = groups[: args.limit]
    print(f"[CSI] Trovati {len(groups)} gironi per {scraper.committee_name}")

    processed = 0
    skipped = 0
    for group in groups:
        raw_html, content_hash = scraper.fetch_group_payload(group)
        matches = scraper.parse_matches(raw_html, group)
        standings = scraper.parse_standings(raw_html, group)
        result = GroupScrapeResult(
            group=group,
            content_hash=content_hash,
            matches=matches,
            standings=standings,
        )
        if _save_result(session_factory, result, dry_run=args.dry_run, force=args.force):
            skipped += 1
        else:
            processed += 1
    return processed, skipped


def _run_legavolley(
    client: RateLimitedHttpClient,
    session_factory: sessionmaker[Session],
    args: argparse.Namespace,
) -> tuple[int, int]:
    scraper = LegaVolleyScraper(client, season_year="2026")
    groups = scraper.fetch_groups()
    if args.limit > 0:
        groups = groups[: args.limit]
    print(f"[LEGAVOLLEY] Trovati {len(groups)} gironi")

    processed = 0
    skipped = 0
    for group in groups:
        content_hash, matches, standings = scraper.scrape_group_full(group)
        result = GroupScrapeResult(
            group=group,
            content_hash=content_hash,
            matches=matches,
            standings=standings,
        )
        if _save_result(session_factory, result, dry_run=args.dry_run, force=args.force):
            skipped += 1
        else:
            processed += 1
    return processed, skipped


def _run_fipav(
    client: RateLimitedHttpClient,
    session_factory: sessionmaker[Session],
    args: argparse.Namespace,
) -> tuple[int, int]:
    processed = 0
    skipped = 0
    scope = args.fipav_scope

    if scope in {"all", "serie_b"}:
        sb = FipavSerieBScraper(client, season_year="2026")
        sb_groups = sb.fetch_groups()
        if args.limit > 0:
            sb_groups = sb_groups[: args.limit]
        print(f"[FIPAV Serie B] Trovati {len(sb_groups)} gironi")
        for group in sb_groups:
            content_hash, matches, standings = sb.scrape_group_full(group)
            res = GroupScrapeResult(
                group=group,
                content_hash=content_hash,
                matches=matches,
                standings=standings,
            )
            if _save_result(session_factory, res, dry_run=args.dry_run, force=args.force):
                skipped += 1
            else:
                processed += 1

    if scope in {"all", "modena"}:
        fmo = FipavModenaScraper(client)
        mo_groups = fmo.fetch_groups()
        limit = args.limit if args.limit > 0 else args.fipav_limit
        if limit > 0:
            mo_groups = mo_groups[:limit]
        print(f"[FIPAV Modena] Trovati {len(mo_groups)} gironi")
        for group in mo_groups:
            raw_html, content_hash = fmo.fetch_group_payload(group)
            matches = fmo.parse_matches(raw_html, group)
            standings = fmo.parse_standings(raw_html, group)
            res = GroupScrapeResult(
                group=group,
                content_hash=content_hash,
                matches=matches,
                standings=standings,
            )
            if _save_result(session_factory, res, dry_run=args.dry_run, force=args.force):
                skipped += 1
            else:
                processed += 1

    if scope in {"all", "parma"}:
        fon = FipavOnlineScraper(client, committee_id="08038", territory="Parma")
        on_groups = fon.fetch_groups()
        limit = args.limit if args.limit > 0 else args.fipav_limit
        if limit > 0:
            on_groups = on_groups[:limit]
        print(f"[FIPAV Online Parma] Trovati {len(on_groups)} gironi")
        for group in on_groups:
            content_hash, matches, standings = fon.scrape_group_full(group)
            res = GroupScrapeResult(
                group=group,
                content_hash=content_hash,
                matches=matches,
                standings=standings,
            )
            if _save_result(session_factory, res, dry_run=args.dry_run, force=args.force):
                skipped += 1
            else:
                processed += 1

    return processed, skipped


def _cmd_scrape(args: argparse.Namespace) -> int:
    settings = get_settings()
    engine = create_db_engine(settings.database_url)
    _ensure_sqlite_schema(settings.database_url, engine)
    session_factory = create_session_factory(engine)

    if args.purge_seed and not args.dry_run:
        with session_factory() as session:
            purged = purge_demo_seed_data(session)
        print(f"Pulizia dati demo completata: {purged}")

    total_processed = 0
    total_skipped = 0

    with RateLimitedHttpClient(
        user_agent=settings.user_agent,
        min_delay_seconds=settings.rate_limit_seconds,
    ) as client:
        if args.adapter in {"csi_live", "all"}:
            p, s = _run_csi_live(client, session_factory, args)
            total_processed += p
            total_skipped += s
        if args.adapter in {"legavolley", "all"}:
            p, s = _run_legavolley(client, session_factory, args)
            total_processed += p
            total_skipped += s
        if args.adapter in {"fipav", "all"}:
            p, s = _run_fipav(client, session_factory, args)
            total_processed += p
            total_skipped += s

    print(
        f"Scraping terminato ({args.adapter}): "
        f"elaborati={total_processed}, invariati={total_skipped}"
    )

    if args.geocode and not args.dry_run:
        _cmd_geocode(limit=50)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    if args.command == "seed":
        return _cmd_seed()
    if args.command == "geocode":
        return _cmd_geocode(args.limit, org=args.org)
    if args.command == "scrape":
        return _cmd_scrape(args)
    return 1


if __name__ == "__main__":
    sys.exit(main())
