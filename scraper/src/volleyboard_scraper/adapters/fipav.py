from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit
from zoneinfo import ZoneInfo

from selectolax.lexbor import LexborHTMLParser

from volleyboard_scraper.core.base_scraper import BaseScraper
from volleyboard_scraper.core.http_client import RateLimitedHttpClient, compute_content_hash
from volleyboard_scraper.core.normalizer import (
    detect_match_status,
    infer_gender_from_text,
    is_bye_marker,
    parse_set_scores,
    sort_standings_official,
)
from volleyboard_scraper.schemas.scraped import (
    GenderType,
    ScrapedGroup,
    ScrapedMatch,
    ScrapedStanding,
    ScrapedVenue,
)

ROME_TZ = ZoneInfo("Europe/Rome")

_DATE_RE = re.compile(r"\b(\d{2})/(\d{2})/(\d{4})\b")
_TIME_RE = re.compile(r"\b(\d{2})[.:](\d{2})\b")
_ROUND_NUM_RE = re.compile(r"(\d+)")
_SETS_RESULT_RE = re.compile(r"^\s*(\d+)\s*-\s*(\d+)")


def _safe_int(value: object, default: int = 0) -> int:
    if value is None:
        return default
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (int, float)):
        return int(value)
    cleaned = re.sub(r"[^\d-]", "", str(value).strip())
    if not cleaned or cleaned == "-":
        return default
    try:
        return int(cleaned)
    except ValueError:
        return default


def _safe_float(value: object) -> float | None:
    if value is None:
        return None
    raw = str(value).strip().replace(",", ".")
    if not raw:
        return None
    try:
        val = float(raw)
        return val if val != 0.0 else None
    except ValueError:
        return None


def _parse_fipav_datetime(date_str: object, time_str: object) -> datetime | None:
    if not date_str:
        return None
    dm = _DATE_RE.search(str(date_str))
    if not dm:
        return None
    day, month, year = int(dm.group(1)), int(dm.group(2)), int(dm.group(3))
    hour, minute = 0, 0
    if time_str:
        tm = _TIME_RE.search(str(time_str))
        if tm:
            hour, minute = int(tm.group(1)), int(tm.group(2))
    try:
        return datetime(year, month, day, hour, minute, tzinfo=ROME_TZ)
    except ValueError:
        return None


def _parse_fipav_json_matches(
    raw_matches: list[dict[str, object]],
    *,
    id_prefix: str,
) -> list[ScrapedMatch]:
    matches: list[ScrapedMatch] = []
    seen_ids: set[str] = set()

    for idx, item in enumerate(raw_matches):
        raw_id = str(item.get("id") or item.get("ng") or idx + 1)
        source_match_id = f"{id_prefix}-{raw_id}"
        if source_match_id in seen_ids:
            continue
        seen_ids.add(source_match_id)

        team1_obj = item.get("team1")
        team2_obj = item.get("team2")
        home_raw = (
            str(team1_obj.get("title") or team1_obj.get("name") or "").strip()
            if isinstance(team1_obj, dict)
            else ""
        )
        away_raw = (
            str(team2_obj.get("title") or team2_obj.get("name") or "").strip()
            if isinstance(team2_obj, dict)
            else ""
        )

        if not home_raw and not away_raw:
            continue

        is_bye = is_bye_marker(home_raw) or is_bye_marker(away_raw)
        round_label = str(item.get("day") or "").strip() or None
        rn_source = str(item.get("giornata") or "") or (round_label or "")
        rn_match = _ROUND_NUM_RE.search(rn_source)
        round_number = int(rn_match.group(1)) if rn_match else None
        match_number = str(item.get("ng") or raw_id)
        match_date = _parse_fipav_datetime(item.get("date"), item.get("time"))

        if is_bye:
            resting = away_raw if is_bye_marker(home_raw) and away_raw else home_raw
            if is_bye_marker(resting):
                continue
            matches.append(
                ScrapedMatch(
                    source_match_id=source_match_id,
                    round_number=round_number,
                    round_label=round_label,
                    match_number=match_number,
                    match_date=match_date,
                    home_team=resting,
                    away_team=None,
                    venue=None,
                    is_bye=True,
                    status="SCHEDULED",
                )
            )
            continue

        played = bool(item.get("played"))
        is_live = str(item.get("is_live") or "0") == "1"
        home_sets = _safe_int(item.get("team1-setwin")) if played else None
        away_sets = _safe_int(item.get("team2-setwin")) if played else None

        set_scores: list[str] = []
        pt_a = item.get("pt_a")
        pt_b = item.get("pt_b")
        if played and isinstance(pt_a, list) and isinstance(pt_b, list):
            for a_pts, b_pts in zip(pt_a, pt_b, strict=False):
                a_i = _safe_int(a_pts, -1)
                b_i = _safe_int(b_pts, -1)
                if a_i >= 0 and b_i >= 0 and (a_i > 0 or b_i > 0):
                    set_scores.append(f"{a_i}-{b_i}")

        raw_status = "In corso" if is_live else ("Terminata" if played else "")
        if not played and str(item.get("date") or "").lower() in {"", "tbd", "da definire"}:
            raw_status = "Da definire"

        status = detect_match_status(
            raw_status,
            match_date=match_date,
            home_sets=home_sets,
            away_sets=away_sets,
            is_bye=False,
        )

        stadium = str(item.get("stadium") or "").strip()
        venue: ScrapedVenue | None = None
        if stadium:
            addr = str(item.get("stadium-address") or "").strip() or None
            city = str(item.get("stadium-city") or "").strip() or None
            prov = str(item.get("stadium-province") or "").strip().upper() or None
            lat = _safe_float(item.get("lat-stadium"))
            lng = _safe_float(item.get("lng-stadium"))

            venue_name = stadium
            if addr is None and " - " in stadium:
                parts = [p.strip() for p in stadium.split(" - ") if p.strip()]
                if len(parts) >= 3:
                    venue_name = parts[0]
                    city = city or parts[-1]
                    addr = " - ".join(parts[1:-1])
                elif len(parts) == 2:
                    venue_name = parts[0]
                    addr = parts[1]

            venue = ScrapedVenue(
                name=venue_name,
                address=addr,
                city=city,
                province=prov,
                lat=lat,
                lng=lng,
            )

        matches.append(
            ScrapedMatch(
                source_match_id=source_match_id,
                round_number=round_number,
                round_label=round_label,
                match_number=match_number,
                match_date=match_date,
                home_team=home_raw,
                away_team=away_raw or None,
                venue=venue,
                is_bye=False,
                status=status,
                home_sets=home_sets,
                away_sets=away_sets,
                set_scores=set_scores,
            )
        )

    return matches


@dataclass(frozen=True)
class SerieBTarget:
    serie: str
    sex: GenderType
    girone: str
    competition_name: str
    category: str


DEFAULT_SERIE_B_TARGETS: tuple[SerieBTarget, ...] = (
    SerieBTarget("B", "M", "A", "Serie B Maschile", "Serie B Maschile"),
    SerieBTarget("B", "M", "D", "Serie B Maschile", "Serie B Maschile"),
    SerieBTarget("B1", "F", "B", "Serie B1 Femminile", "Serie B1 Femminile"),
    SerieBTarget("B2", "F", "E", "Serie B2 Femminile", "Serie B2 Femminile"),
)


class FipavSerieBScraper(BaseScraper):
    """Adapter FIPAV Nazionale Serie B (media.myvolley.net JSON)."""

    source_code = "FIPAV"

    def __init__(
        self,
        http_client: RateLimitedHttpClient,
        *,
        season_year: str = "2026",
        base_url: str = "https://media.myvolley.net/public/json",
        targets: tuple[SerieBTarget, ...] = DEFAULT_SERIE_B_TARGETS,
    ) -> None:
        super().__init__(http_client)
        self.season_year = season_year
        self.base_url = base_url.rstrip("/")
        self.targets = targets

    def fetch_groups(self) -> list[ScrapedGroup]:
        start_y = int(self.season_year)
        season_label = f"{start_y}-{start_y + 1}"
        groups: list[ScrapedGroup] = []
        for t in self.targets:
            ext = f"{self.season_year}/{t.serie}/{t.sex}/{t.girone}"
            groups.append(
                ScrapedGroup(
                    organization_code=self.source_code,
                    organization_name="Federazione Italiana Pallavolo",
                    territory="Nazionale",
                    season_label=season_label,
                    competition_name=t.competition_name,
                    category=t.category,
                    gender=t.sex,
                    group_name=f"Girone {t.girone}",
                    source_url=f"{self.base_url}/{ext}/calendario.json",
                    external_id=ext,
                )
            )
        return groups

    def parse_matches(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedMatch]:
        payload = json.loads(raw_content)
        raw_matches = (payload.get("data") or {}).get("matches") or []
        return _parse_fipav_json_matches(raw_matches, id_prefix=f"fipavb-{group.external_id}")

    def parse_standings(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedStanding]:
        payload = json.loads(raw_content)
        teams = (payload.get("data") or {}).get("teams") or []
        out: list[ScrapedStanding] = []
        for idx, row in enumerate(teams, start=1):
            team_obj = row.get("team") or {}
            team_name = str(team_obj.get("name") or team_obj.get("title") or "").strip()
            if not team_name:
                continue
            out.append(
                ScrapedStanding(
                    team_name=team_name,
                    rank=_safe_int(row.get("position"), idx),
                    points=_safe_int(row.get("points")),
                    played=_safe_int(row.get("played")),
                    won=_safe_int(row.get("won")),
                    lost=_safe_int(row.get("lost")),
                    sets_won=_safe_int(row.get("sets_won")),
                    sets_lost=_safe_int(row.get("sets_lost")),
                    points_won=_safe_int(row.get("points_won")),
                    points_lost=_safe_int(row.get("points_lost")),
                    penalty_points=_safe_int(row.get("penalty_points"), 0),
                )
            )
        return sort_standings_official(out)

    def scrape_group_full(
        self, group: ScrapedGroup
    ) -> tuple[str, list[ScrapedMatch], list[ScrapedStanding]]:
        cal_resp = self.http_client.get(group.source_url)
        cls_url = group.source_url.replace("/calendario.json", "/classifica.json")
        cls_resp = self.http_client.get(cls_url)

        matches = self.parse_matches(cal_resp.text, group)
        standings = self.parse_standings(cls_resp.text, group)
        digest = compute_content_hash(cal_resp.text + "\n" + cls_resp.text)
        return digest, matches, standings


class FipavOnlineScraper(BaseScraper):
    """Adapter configurabile per istanze FIPAV Online (data.fipavonline.it/api/v2)."""

    source_code = "FIPAV"

    def __init__(
        self,
        http_client: RateLimitedHttpClient,
        *,
        committee_id: str = "08038",
        organization_name: str = "Federazione Italiana Pallavolo",
        territory: str = "Parma",
        season_label: str = "2026-2027",
        base_url: str = "https://data.fipavonline.it",
    ) -> None:
        super().__init__(http_client)
        self.committee_id = committee_id
        self.organization_name = organization_name
        self.territory = territory
        self.season_label = season_label
        self.base_url = base_url.rstrip("/")

    def fetch_groups(self, *, raw_json: str | None = None) -> list[ScrapedGroup]:
        if raw_json is None:
            raw_json = self.http_client.get(
                f"{self.base_url}/api/v2/calendar/{self.committee_id}/0"
            ).text
        items = (json.loads(raw_json)).get("data") or []
        groups: list[ScrapedGroup] = []
        seen: set[str] = set()
        for item in items:
            gid = str(item.get("id") or "").strip()
            if not gid or gid in seen:
                continue
            seen.add(gid)

            title = " ".join(str(item.get("title") or "").split())
            comp_name = " ".join(str(item.get("parent") or title).split())
            sub = " ".join(str(item.get("sub-title") or "Girone Unico").split())
            gender_raw = infer_gender_from_text(comp_name)
            gender: GenderType = gender_raw if gender_raw in {"M", "F", "MIXED"} else "MIXED"  # type: ignore[assignment]

            groups.append(
                ScrapedGroup(
                    organization_code=self.source_code,
                    organization_name=self.organization_name,
                    territory=self.territory,
                    season_label=self.season_label,
                    competition_name=comp_name,
                    category=comp_name,
                    gender=gender,
                    group_name=sub or "Girone Unico",
                    source_url=f"{self.base_url}/api/v2/calendar/0/{gid}",
                    external_id=gid,
                )
            )
        return groups

    def parse_matches(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedMatch]:
        payload = json.loads(raw_content)
        raw_matches = (payload.get("data") or {}).get("matches") or []
        return _parse_fipav_json_matches(raw_matches, id_prefix=f"fipav-{group.external_id}")

    def parse_standings(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedStanding]:
        parsed = json.loads(raw_content)
        if isinstance(parsed, list):
            teams = ((parsed[0].get("data") or {}).get("teams") or []) if parsed else []
        elif isinstance(parsed, dict):
            teams = (parsed.get("data") or {}).get("teams") or []
        else:
            teams = []

        out: list[ScrapedStanding] = []
        for idx, row in enumerate(teams, start=1):
            team_name = " ".join(str(row.get("title") or "").split())
            if not team_name:
                continue
            out.append(
                ScrapedStanding(
                    team_name=team_name,
                    rank=_safe_int(row.get("pos"), idx),
                    points=_safe_int(row.get("p")),
                    played=_safe_int(row.get("g")),
                    won=_safe_int(row.get("gv")),
                    lost=_safe_int(row.get("gp")),
                    sets_won=_safe_int(row.get("sv")),
                    sets_lost=_safe_int(row.get("sp")),
                    points_won=_safe_int(row.get("pf")),
                    points_lost=_safe_int(row.get("ps")),
                    penalty_points=_safe_int(row.get("pen"), 0),
                )
            )
        return sort_standings_official(out)

    def scrape_group_full(
        self, group: ScrapedGroup
    ) -> tuple[str, list[ScrapedMatch], list[ScrapedStanding]]:
        cal_resp = self.http_client.get(group.source_url)
        gid = group.external_id or group.source_url.rstrip("/").split("/")[-1]
        tbl_url = f"{self.base_url}/api/v2/tables/{gid}"
        tbl_text = "[]"
        try:
            tbl_resp = self.http_client.get(tbl_url)
            tbl_text = tbl_resp.text
        except Exception:
            tbl_text = "[]"

        matches = self.parse_matches(cal_resp.text, group)
        standings = self.parse_standings(tbl_text, group)
        digest = compute_content_hash(cal_resp.text + "\n" + tbl_text)
        return digest, matches, standings


class FipavModenaScraper(BaseScraper):
    """Adapter per FIPAV Comitato Territoriale di Modena (fipav.mo.it)."""

    source_code = "FIPAV"

    def __init__(
        self,
        http_client: RateLimitedHttpClient,
        *,
        season_label: str = "2026-2027",
        base_url: str = "https://www.fipav.mo.it",
    ) -> None:
        super().__init__(http_client)
        self.season_label = season_label
        self.base_url = base_url.rstrip("/")

    @property
    def index_url(self) -> str:
        return f"{self.base_url}/fipav/new/risultati.jsp"

    def fetch_groups(self, *, raw_html: str | None = None) -> list[ScrapedGroup]:
        if raw_html is None:
            raw_html = self.http_client.get(self.index_url).text

        tree = LexborHTMLParser(raw_html)
        groups: list[ScrapedGroup] = []
        seen_keys: set[str] = set()

        for a in tree.css("a"):
            href = a.attributes.get("href") or ""
            if "calendari.jsp" not in href:
                continue
            full = urljoin(self.index_url, href)
            qs = parse_qs(urlsplit(full).query)
            cat = (qs.get("cat") or [""])[0].strip()
            girone = (qs.get("girone") or ["A"])[0].strip()
            descr = " ".join((qs.get("descr") or [cat])[0].split()).title()
            if not cat:
                continue
            key = f"{cat}|{girone}"
            if key in seen_keys:
                continue
            seen_keys.add(key)

            canonical = (
                f"{self.base_url}/fipav/new/calendari.jsp?"
                + urlencode(
                    {
                        "cat": cat,
                        "girone": girone,
                        "descr": descr.upper(),
                        "classifica": "1",
                    }
                )
            )
            gender_raw = infer_gender_from_text(descr)
            gender: GenderType = gender_raw if gender_raw in {"M", "F", "MIXED"} else "MIXED"  # type: ignore[assignment]

            groups.append(
                ScrapedGroup(
                    organization_code=self.source_code,
                    organization_name="Federazione Italiana Pallavolo",
                    territory="Modena",
                    season_label=self.season_label,
                    competition_name=descr,
                    category=descr,
                    gender=gender,
                    group_name=f"Girone {girone}",
                    source_url=canonical,
                    external_id=f"{cat}-{girone}",
                )
            )

        return groups

    def parse_standings(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedStanding]:
        tree = LexborHTMLParser(raw_content)
        tables = tree.css("table")
        if not tables:
            return []

        standings_tbl = tables[0]
        rows = standings_tbl.css("tr")
        if len(rows) < 2:
            return []

        headers = [
            c.text(separator=" ", strip=True).lower().rstrip(".")
            for c in rows[0].css("th, td")
        ]
        if "squadra" not in headers:
            return []
        col = {h: idx for idx, h in enumerate(headers)}

        out: list[ScrapedStanding] = []
        for idx, tr in enumerate(rows[1:], start=1):
            cells = [c.text(separator=" ", strip=True) for c in tr.css("td")]
            if len(cells) < 6:
                continue
            team_name = " ".join(cells[col.get("squadra", 1)].split())
            if not team_name:
                continue
            out.append(
                ScrapedStanding(
                    team_name=team_name,
                    rank=_safe_int(cells[col.get("#", 0)], idx),
                    points=_safe_int(cells[col.get("punti", 2)]),
                    played=_safe_int(cells[col.get("g", 3)]),
                    won=_safe_int(cells[col.get("v", 4)]),
                    lost=_safe_int(cells[col.get("p", 5)]),
                    sets_won=_safe_int(cells[col["sf"]]) if "sf" in col else 0,
                    sets_lost=_safe_int(cells[col["ss"]]) if "ss" in col else 0,
                    points_won=_safe_int(cells[col["pf"]]) if "pf" in col else 0,
                    points_lost=_safe_int(cells[col["ps"]]) if "ps" in col else 0,
                    penalty_points=_safe_int(cells[col["pen"]]) if "pen" in col else 0,
                )
            )
        return sort_standings_official(out)

    def parse_matches(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedMatch]:
        tree = LexborHTMLParser(raw_content)
        tables = tree.css("table")
        if len(tables) < 2:
            return []

        cal_tbl = tables[1]
        matches: list[ScrapedMatch] = []
        seen_ids: set[str] = set()
        current_round_label: str | None = None
        current_round_num: int | None = None

        for tr in cal_tbl.css("tr"):
            cells = [c.text(separator=" ", strip=True) for c in tr.css("th, td")]
            if not cells:
                continue
            if len(cells) == 1 and "giornata" in cells[0].lower():
                current_round_label = " ".join(cells[0].split())
                rn_m = _ROUND_NUM_RE.search(current_round_label)
                current_round_num = int(rn_m.group(1)) if rn_m else None
                continue
            if len(cells) < 8 or cells[1].lower() == "gara":
                continue

            match_num = cells[1].strip()
            if not match_num:
                continue
            source_match_id = f"fipavmo-{group.external_id}-{match_num}"
            if source_match_id in seen_ids:
                continue
            seen_ids.add(source_match_id)

            match_date = _parse_fipav_datetime(cells[2], cells[4])
            home_team = " ".join(cells[5].split())
            away_team = " ".join(cells[6].split())
            if not home_team:
                continue

            is_bye = is_bye_marker(home_team) or is_bye_marker(away_team)
            if is_bye:
                resting = away_team if is_bye_marker(home_team) and away_team else home_team
                if is_bye_marker(resting):
                    continue
                matches.append(
                    ScrapedMatch(
                        source_match_id=source_match_id,
                        round_number=current_round_num,
                        round_label=current_round_label,
                        match_number=match_num,
                        match_date=match_date,
                        home_team=resting,
                        away_team=None,
                        venue=None,
                        is_bye=True,
                        status="SCHEDULED",
                    )
                )
                continue

            raw_res = " ".join(cells[8].split()) if len(cells) > 8 else ""
            home_sets: int | None = None
            away_sets: int | None = None
            sm = _SETS_RESULT_RE.match(raw_res)
            if sm:
                home_sets = int(sm.group(1))
                away_sets = int(sm.group(2))
            paren = re.search(r"\(([^)]+)\)", raw_res)
            set_scores = parse_set_scores(paren.group(1) if paren else "")

            status = detect_match_status(
                raw_res,
                match_date=match_date,
                home_sets=home_sets,
                away_sets=away_sets,
                is_bye=False,
            )

            matches.append(
                ScrapedMatch(
                    source_match_id=source_match_id,
                    round_number=current_round_num,
                    round_label=current_round_label,
                    match_number=match_num,
                    match_date=match_date,
                    home_team=home_team,
                    away_team=away_team or None,
                    venue=None,
                    is_bye=False,
                    status=status,
                    home_sets=home_sets,
                    away_sets=away_sets,
                    set_scores=set_scores,
                )
            )

        return matches
