from __future__ import annotations

import json
import re
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.db.models import Competition, Group, Match, Organization, Venue


def _clean_address_fragment(raw: str) -> str:
    cleaned = re.sub(r"\b\d{5}\b", " ", raw)
    cleaned = re.sub(r"\bs\.?n\.?c\.?\b", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*-\s*[A-Z]{2}\b", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,.-")
    return cleaned


class NominatimGeocoder:
    """Geocoder gratuito basato su OpenStreetMap Nominatim con cache su DB."""

    def __init__(
        self,
        *,
        http_client: RateLimitedHttpClient,
        base_url: str = "https://nominatim.openstreetmap.org",
        email: str = "",
    ) -> None:
        self.http_client = http_client
        self.base_url = base_url.rstrip("/")
        self.email = email

    def build_query(self, venue: Venue) -> str:
        parts = [p for p in (venue.address, venue.city, venue.province, "Italia") if p]
        if not venue.address:
            parts = [p for p in (venue.name, venue.city, venue.province, "Italia") if p]
        return ", ".join(parts)

    def build_queries(self, venue: Venue) -> list[str]:
        candidates: list[str] = []
        primary = self.build_query(venue)
        if primary:
            candidates.append(primary)

        if venue.address:
            cleaned_addr = _clean_address_fragment(venue.address)
            if cleaned_addr and cleaned_addr != venue.address:
                alt_parts = [p for p in (cleaned_addr, venue.city, venue.province, "Italia") if p]
                alt = ", ".join(alt_parts)
                if alt and alt not in candidates:
                    candidates.append(alt)

            by_name_parts = [p for p in (venue.name, venue.city, venue.province, "Italia") if p]
            by_name = ", ".join(by_name_parts)
            if by_name and by_name not in candidates:
                candidates.append(by_name)

        return candidates

    def geocode_venue(self, session: Session, venue: Venue) -> bool:
        if venue.geocode_status == "OK" and venue.lat is not None and venue.lng is not None:
            return True

        queries = self.build_queries(venue)
        if not queries:
            venue.geocode_status = "NOT_FOUND"
            venue.geocoded_at = datetime.now(UTC)
            session.flush()
            return False

        try:
            for query in queries:
                params: dict[str, str] = {
                    "q": query,
                    "format": "jsonv2",
                    "limit": "1",
                    "countrycodes": "it",
                }
                if self.email:
                    params["email"] = self.email

                response = self.http_client.get(f"{self.base_url}/search", params=params)
                results = json.loads(response.text)
                if isinstance(results, list) and results:
                    venue.lat = float(results[0]["lat"])
                    venue.lng = float(results[0]["lon"])
                    venue.geocode_status = "OK"
                    venue.geocoded_at = datetime.now(UTC)
                    session.flush()
                    return True

            venue.geocode_status = "NOT_FOUND"
            venue.geocoded_at = datetime.now(UTC)
            session.flush()
            return False
        except Exception:
            venue.geocode_status = "ERROR"
            venue.geocoded_at = datetime.now(UTC)
            session.flush()
            return False

    def geocode_pending(
        self,
        session: Session,
        *,
        limit: int = 50,
        org_code: str | None = None,
    ) -> dict[str, int]:
        stmt = select(Venue).where(Venue.geocode_status == "PENDING")
        if org_code:
            stmt = (
                stmt.join(Match, Match.venue_id == Venue.id)
                .join(Group, Group.id == Match.group_id)
                .join(Competition, Competition.id == Group.competition_id)
                .join(Organization, Organization.id == Competition.organization_id)
                .where(Organization.code == org_code.upper())
                .distinct()
            )
        pending = session.scalars(stmt.order_by(Venue.id.asc()).limit(limit)).all()
        stats = {"processed": 0, "ok": 0, "not_found": 0, "error": 0}
        for venue in pending:
            stats["processed"] += 1
            ok = self.geocode_venue(session, venue)
            if ok:
                stats["ok"] += 1
            elif venue.geocode_status == "NOT_FOUND":
                stats["not_found"] += 1
            else:
                stats["error"] += 1
            if stats["processed"] % 10 == 0:
                session.commit()
        session.commit()
        return stats
