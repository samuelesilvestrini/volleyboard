from __future__ import annotations

import re
import unicodedata
from datetime import datetime
from urllib.parse import quote_plus

from volleyboard_scraper.schemas.scraped import MatchStatusType, ScrapedStanding, ScrapedVenue

_BYE_MARKERS = {
    "riposa",
    "riposo",
    "turno di riposo",
    "bye",
    "-",
    "--",
    "n/a",
}

_SET_SCORE_PATTERN = re.compile(r"\b(\d{1,2})\s*[-/:]\s*(\d{1,2})\b")
_SPACES_PATTERN = re.compile(r"\s+")
_PUNCT_PATTERN = re.compile(r"[^\w\s]", re.UNICODE)


def strip_accents(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


def normalize_name(value: str) -> str:
    """Normalizza nomi di squadre/palestre per confronti deterministici."""
    cleaned = strip_accents(value).lower().strip()
    cleaned = _PUNCT_PATTERN.sub(" ", cleaned)
    cleaned = _SPACES_PATTERN.sub(" ", cleaned).strip()
    return cleaned


def normalize_venue_name(value: str) -> str:
    return normalize_name(value)


def is_bye_marker(team_name: str | None) -> bool:
    if team_name is None:
        return True
    norm = normalize_name(team_name)
    if not norm:
        return True
    if norm in _BYE_MARKERS:
        return True
    return norm.startswith("riposa ") or norm.startswith("turno di riposo")


def parse_set_scores(raw: str | None) -> list[str]:
    """Estrae i parziali dei set nel formato standard ['25-21', '22-25', ...]."""
    if not raw:
        return []
    scores: list[str] = []
    for home_str, away_str in _SET_SCORE_PATTERN.findall(raw):
        home_pts = int(home_str)
        away_pts = int(away_str)
        if 0 <= home_pts <= 60 and 0 <= away_pts <= 60:
            scores.append(f"{home_pts}-{away_pts}")
    return scores


def detect_match_status(
    raw_status: str | None,
    *,
    match_date: datetime | None,
    home_sets: int | None,
    away_sets: int | None,
    is_bye: bool = False,
) -> MatchStatusType:
    if is_bye:
        return "SCHEDULED"

    text = normalize_name(raw_status or "")
    if any(tok in text for tok in ("rinviat", "posticipat", "sospes")):
        return "POSTPONED"
    if any(tok in text for tok in ("annullat", "ritirat", "esclus")):
        return "CANCELLED"
    if any(tok in text for tok in ("da definire", "da destinarsi", "tbd", "da fissare")):
        return "TBD"
    if any(tok in text for tok in ("in corso", "live", "giocando")):
        return "LIVE"
    if any(tok in text for tok in ("omologat", "terminat", "conclus", "finit", "giocat")):
        return "FINISHED"

    if home_sets is not None and away_sets is not None:
        return "FINISHED"
    if match_date is None:
        return "TBD"
    return "SCHEDULED"


def infer_gender_from_text(text: str) -> str:
    norm = normalize_name(text)
    tokens = set(norm.split())
    if any(tok in norm for tok in ("misto", "mixed", "mista")):
        return "MIXED"
    if any(tok in norm for tok in ("femminil", "femm", "donne", "serie af")) or "f" in tokens:
        return "F"
    if any(tok in norm for tok in ("maschil", "masch", "uomini")) or "m" in tokens:
        return "M"
    return "MIXED"


def build_maps_urls(
    venue: ScrapedVenue,
    *,
    lat: float | None = None,
    lng: float | None = None,
) -> dict[str, str]:
    """Genera link diretti per Google Maps, Apple Maps e Waze."""
    if lat is not None and lng is not None:
        coords = f"{lat:.6f},{lng:.6f}"
        return {
            "google_maps": f"https://www.google.com/maps/search/?api=1&query={coords}",
            "apple_maps": f"https://maps.apple.com/?ll={coords}&q={quote_plus(venue.name)}",
            "waze": f"https://waze.com/ul?ll={coords}&navigate=yes",
        }

    parts = [p for p in (venue.name, venue.address, venue.city, venue.province) if p]
    query = quote_plus(" ".join(parts))
    return {
        "google_maps": f"https://www.google.com/maps/search/?api=1&query={query}",
        "apple_maps": f"https://maps.apple.com/?q={query}",
        "waze": f"https://waze.com/ul?q={query}&navigate=yes",
    }


def _quotient(numerator: int, denominator: int) -> float:
    if denominator == 0:
        return float("inf") if numerator > 0 else 0.0
    return numerator / denominator


def sort_standings_official(standings: list[ScrapedStanding]) -> list[ScrapedStanding]:
    """Ordina la classifica secondo le regole pallavolistiche ufficiali:
    1) Punti DESC
    2) Numero vittorie DESC
    3) Quoziente Set (SV/SP) DESC
    4) Quoziente Punti (PF/PS) DESC
    """
    ordered = sorted(
        standings,
        key=lambda row: (
            row.points,
            row.won,
            _quotient(row.sets_won, row.sets_lost),
            _quotient(row.points_won, row.points_lost),
        ),
        reverse=True,
    )
    return [item.model_copy(update={"rank": idx}) for idx, item in enumerate(ordered, start=1)]
