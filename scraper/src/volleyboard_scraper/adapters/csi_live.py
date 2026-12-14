from __future__ import annotations

import re
from datetime import datetime
from urllib.parse import urljoin, urlsplit, urlunsplit
from zoneinfo import ZoneInfo

from selectolax.lexbor import LexborHTMLParser, LexborNode

from volleyboard_scraper.core.base_scraper import BaseScraper
from volleyboard_scraper.core.http_client import RateLimitedHttpClient
from volleyboard_scraper.core.normalizer import (
    detect_match_status,
    infer_gender_from_text,
    is_bye_marker,
    normalize_name,
)
from volleyboard_scraper.schemas.scraped import (
    GenderType,
    ScrapedGroup,
    ScrapedMatch,
    ScrapedStanding,
    ScrapedVenue,
)

ROME_TZ = ZoneInfo("Europe/Rome")

_VENUE_TOOLTIP_RE = re.compile(
    r"^(?P<head>.+?)\s*-\s*(?P<cap>\d{5})\s+(?P<city>.+?)\s+(?P<prov>[A-Za-z]{2})\s*\((?P<num>[^)]+)\)\s*$"
)
_VENUE_NUM_ONLY_RE = re.compile(r"^(?P<head>.+?)\s*\((?P<num>[^)]+)\)\s*$")
_STREET_SPLIT_RE = re.compile(
    r"\b(via|viale|v\.le|piazza|p\.zza|piazzale|corso|c\.so|strada|largo|vicolo|localita|loc\.)\b",
    re.IGNORECASE,
)
_DATE_RE = re.compile(r"\b(\d{2})/(\d{2})/(\d{2,4})\b")
_TIME_RE = re.compile(r"\b(\d{2}):(\d{2})\b")
_ROUND_NUM_RE = re.compile(r"(\d+)")
_GROUP_ID_RE = re.compile(r"/(C\d+/G\d+)")
_MATCH_ID_RE = re.compile(r"/([A-Za-z0-9_-]+)/?$")
_PENALTY_NOTE_RE = re.compile(r"(-?\d+)\s*(?:pt\.?\s*)?pen", re.IGNORECASE)


def _canonical_url(base_url: str, href: str) -> str:
    joined = urljoin(base_url, href)
    parts = urlsplit(joined)
    # Rimuove eventuali query di tracking (?j=...) mantenendo il path canonico
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def _season_label_from_code(season_code: str) -> str:
    if season_code.isdigit() and len(season_code) == 2:
        start_year = 2000 + int(season_code)
        return f"{start_year}-{start_year + 1}"
    return season_code


def _safe_int(value: str | None, default: int = 0) -> int:
    if not value:
        return default
    cleaned = re.sub(r"[^\d-]", "", value.strip())
    if not cleaned or cleaned == "-":
        return default
    try:
        return int(cleaned)
    except ValueError:
        return default


def _parse_optional_int(value: str | None) -> int | None:
    if not value:
        return None
    cleaned = value.strip()
    if cleaned in {"-", "--", ""}:
        return None
    digits = re.sub(r"[^\d]", "", cleaned)
    return int(digits) if digits else None


def _parse_venue_tooltip(tooltip: str | None) -> tuple[ScrapedVenue | None, str | None]:
    if not tooltip:
        return None, None
    raw = " ".join(tooltip.split())
    match_num: str | None = None
    head = raw
    city: str | None = None
    province: str | None = None

    m = _VENUE_TOOLTIP_RE.match(raw)
    if m:
        head = m.group("head").strip()
        city = m.group("city").strip()
        province = m.group("prov").strip().upper()
        match_num = m.group("num").strip()
    else:
        m2 = _VENUE_NUM_ONLY_RE.match(raw)
        if m2:
            head = m2.group("head").strip()
            match_num = m2.group("num").strip()

    venue_name = head
    address: str | None = None
    street_match = _STREET_SPLIT_RE.search(head)
    if street_match and street_match.start() > 2:
        venue_name = head[: street_match.start()].strip(" ,-")
        address = head[street_match.start() :].strip(" ,-")

    if not venue_name:
        return None, match_num

    return (
        ScrapedVenue(
            name=venue_name,
            address=address,
            city=city,
            province=province,
        ),
        match_num,
    )


def _parse_italian_datetime(date_str: str | None, time_str: str | None) -> datetime | None:
    if not date_str:
        return None
    dm = _DATE_RE.search(date_str)
    if not dm:
        return None
    day, month, year_raw = int(dm.group(1)), int(dm.group(2)), dm.group(3)
    year = 2000 + int(year_raw) if len(year_raw) == 2 else int(year_raw)

    hour, minute = 0, 0
    if time_str:
        tm = _TIME_RE.search(time_str)
        if tm:
            hour, minute = int(tm.group(1)), int(tm.group(2))

    try:
        return datetime(year, month, day, hour, minute, tzinfo=ROME_TZ)
    except ValueError:
        return None


def _extract_category_and_gender(comp_title: str) -> tuple[str, GenderType]:
    parts = [p.strip() for p in comp_title.split("/") if p.strip()]
    category = parts[-1] if parts else comp_title.strip()
    gender = infer_gender_from_text(comp_title)
    if gender not in {"M", "F", "MIXED"}:
        gender = "MIXED"
    return category, gender  # type: ignore[return-value]


class CsiLiveScraper(BaseScraper):
    """Adapter per CSI Live (live.centrosportivoitaliano.it)."""

    source_code = "CSI"

    def __init__(
        self,
        http_client: RateLimitedHttpClient,
        *,
        committee_slug: str = "Modena",
        committee_name: str | None = None,
        region_slug: str = "Emilia-Romagna",
        discipline_slug: str = "Pallavolo",
        season_code: str = "26",
        base_url: str = "https://live.centrosportivoitaliano.it",
    ) -> None:
        super().__init__(http_client)
        self.committee_slug = committee_slug.strip("/")
        self.committee_name = committee_name or f"CSI {self.committee_slug.replace('-', ' ')}"
        self.region_slug = region_slug.strip("/")
        self.discipline_slug = discipline_slug.strip("/")
        self.season_code = season_code.strip("/")
        self.base_url = base_url.rstrip("/")

    @property
    def index_url(self) -> str:
        return (
            f"{self.base_url}/{self.season_code}/{self.discipline_slug}/"
            f"{self.region_slug}/{self.committee_slug}/"
        )

    def fetch_groups(self, *, raw_html: str | None = None) -> list[ScrapedGroup]:
        html = raw_html
        if html is None:
            html = self.http_client.get(self.index_url).text

        tree = LexborHTMLParser(html)
        season_label = _season_label_from_code(self.season_code)
        territory = self.committee_slug.replace("-", " ")

        seen_urls: set[str] = set()
        groups: list[ScrapedGroup] = []

        # Ogni competizione ha un h3.accordion-header dentro .accordion-item
        for h3 in tree.css("h3.accordion-header"):
            comp_title = " ".join(h3.text(separator=" ", strip=True).split())
            if not comp_title:
                continue
            item = h3.parent
            if item is None:
                continue
            category, gender = _extract_category_and_gender(comp_title)

            for link in item.css("ul.list-gironi a"):
                href = link.attributes.get("href")
                if not href:
                    continue
                canonical = _canonical_url(self.base_url, href)
                if canonical in seen_urls:
                    continue
                seen_urls.add(canonical)

                group_name = (
                    " ".join(link.text(separator=" ", strip=True).split()) or "Girone Unico"
                )
                ext_match = _GROUP_ID_RE.search(canonical)
                external_id = ext_match.group(1) if ext_match else None

                groups.append(
                    ScrapedGroup(
                        organization_code=self.source_code,
                        organization_name=self.committee_name,
                        territory=territory,
                        season_label=season_label,
                        competition_name=comp_title,
                        category=category,
                        gender=gender,
                        group_name=group_name,
                        source_url=canonical,
                        external_id=external_id,
                    )
                )

        return groups

    def _parse_match_card(
        self,
        card: LexborNode,
        *,
        round_number: int | None,
        round_label: str | None,
        fallback_index: int,
    ) -> ScrapedMatch | None:
        href = card.attributes.get("href") or ""
        canonical = _canonical_url(self.base_url, href) if href else ""
        m_id = _MATCH_ID_RE.search(canonical)
        source_match_id = m_id.group(1) if m_id else f"match-{round_number or 0}-{fallback_index}"

        tooltip = card.attributes.get("data-bs-title") or card.attributes.get("title")
        venue, match_number = _parse_venue_tooltip(tooltip)

        direct_divs = [
            child
            for child in card.iter(include_text=False)
            if child.parent == card and child.tag == "div"
        ]
        columns = [
            col
            for col in direct_divs
            if "d-flex" in (col.attributes.get("class") or "")
            and "flex-column" in (col.attributes.get("class") or "")
            and "js-gg-pt" not in (col.attributes.get("class") or "")
        ]
        date_str: str | None = None
        time_str: str | None = None
        if columns:
            dt_spans = columns[0].css("span")
            if len(dt_spans) >= 1:
                date_str = dt_spans[0].text(strip=True)
            if len(dt_spans) >= 2:
                time_str = dt_spans[1].text(strip=True)

        match_date = _parse_italian_datetime(date_str, time_str)

        team_nodes = card.css(".nome-squadra")
        if not team_nodes:
            return None
        home_raw = " ".join(team_nodes[0].text(separator=" ", strip=True).split())
        away_raw = (
            " ".join(team_nodes[1].text(separator=" ", strip=True).split())
            if len(team_nodes) > 1
            else None
        )

        is_bye = is_bye_marker(home_raw) or is_bye_marker(away_raw)
        if is_bye:
            resting_team = away_raw if is_bye_marker(home_raw) and away_raw else home_raw
            if is_bye_marker(resting_team):
                return None
            return ScrapedMatch(
                source_match_id=source_match_id,
                round_number=round_number,
                round_label=round_label,
                match_number=match_number,
                match_date=match_date,
                home_team=resting_team,
                away_team=None,
                venue=None,
                is_bye=True,
                status="SCHEDULED",
                home_sets=None,
                away_sets=None,
                set_scores=[],
            )

        # Parziali dei singoli set
        set_scores: list[str] = []
        sets_container = next(
            (
                col
                for col in direct_divs
                if "d-none" in (col.attributes.get("class") or "")
                and "d-sm-flex" in (col.attributes.get("class") or "")
            ),
            None,
        )
        if sets_container is not None:
            for set_col in sets_container.iter(include_text=False):
                if set_col.parent != sets_container or set_col.tag != "div":
                    continue
                pts_spans = set_col.css("span")
                if len(pts_spans) >= 2:
                    h_pt = _parse_optional_int(pts_spans[0].text(strip=True))
                    a_pt = _parse_optional_int(pts_spans[1].text(strip=True))
                    if h_pt is not None and a_pt is not None:
                        set_scores.append(f"{h_pt}-{a_pt}")

        # Risultato set complessivo
        home_sets: int | None = None
        away_sets: int | None = None
        pt_box = card.css_first(".js-gg-pt")
        if pt_box is not None:
            score_spans = [
                sp
                for sp in pt_box.iter(include_text=False)
                if sp.parent == pt_box and sp.tag == "span"
            ]
            if len(score_spans) >= 2:
                home_sets = _parse_optional_int(score_spans[0].text(strip=True))
                away_sets = _parse_optional_int(score_spans[1].text(strip=True))

        # Testi di stato espliciti (es. Rinviata, Da definire, Live)
        card_text = " ".join(card.text(separator=" ", strip=True).split())
        status_hint_parts = [date_str or "", time_str or ""]
        for badge in card.css(".badge, .stato-gara, .js-gg-stato"):
            status_hint_parts.append(badge.text(separator=" ", strip=True))
        if any(w in card_text.lower() for w in ("rinviat", "da definire", "annullat", "in corso")):
            status_hint_parts.append(card_text)

        status = detect_match_status(
            " ".join(status_hint_parts),
            match_date=match_date,
            home_sets=home_sets,
            away_sets=away_sets,
            is_bye=False,
        )

        return ScrapedMatch(
            source_match_id=source_match_id,
            round_number=round_number,
            round_label=round_label,
            match_number=match_number,
            match_date=match_date,
            home_team=home_raw,
            away_team=away_raw,
            venue=venue,
            is_bye=False,
            status=status,
            home_sets=home_sets,
            away_sets=away_sets,
            set_scores=set_scores,
        )

    def parse_matches(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedMatch]:
        tree = LexborHTMLParser(raw_content)
        matches: list[ScrapedMatch] = []
        seen_ids: set[str] = set()

        round_labels = tree.css(".label-giornata")
        if round_labels:
            for lbl in round_labels:
                round_label = " ".join(lbl.text(separator=" ", strip=True).split()) or None
                rn_match = _ROUND_NUM_RE.search(round_label or "")
                round_number = int(rn_match.group(1)) if rn_match else None
                container = lbl.parent
                if container is None:
                    continue
                for idx, card in enumerate(container.css("a.btn-gara")):
                    parsed = self._parse_match_card(
                        card,
                        round_number=round_number,
                        round_label=round_label,
                        fallback_index=idx,
                    )
                    if parsed and parsed.source_match_id not in seen_ids:
                        seen_ids.add(parsed.source_match_id)
                        matches.append(parsed)
        else:
            for idx, card in enumerate(tree.css("a.btn-gara")):
                parsed = self._parse_match_card(
                    card,
                    round_number=None,
                    round_label=None,
                    fallback_index=idx,
                )
                if parsed and parsed.source_match_id not in seen_ids:
                    seen_ids.add(parsed.source_match_id)
                    matches.append(parsed)

        return matches

    def parse_standings(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedStanding]:
        tree = LexborHTMLParser(raw_content)
        table = tree.css_first("#cardclassifica table") or tree.css_first("table")
        if table is None:
            return []

        headers = [
            normalize_name(th.text(separator=" ", strip=True))
            for th in table.css("thead th")
        ]
        col_index = {h: idx for idx, h in enumerate(headers)}

        def idx_for(*candidates: str, default: int) -> int:
            for cand in candidates:
                if cand in col_index:
                    return col_index[cand]
            return default

        i_rank = idx_for("#", "pos", default=0)
        i_team = idx_for("squadra", "team", default=1)
        i_pts = idx_for("pt", "punti", default=2)
        i_played = idx_for("pg", "g", "giocate", default=3)
        i_won = idx_for("v", "vinte", default=4)
        i_lost = idx_for("p", "perse", default=5)
        i_sw = idx_for("sv", "set vinti", default=6)
        i_sl = idx_for("sp", "set persi", default=7)
        i_pw = idx_for("pf", "punti fatti", default=8)
        i_pl = idx_for("ps", "punti subiti", default=9)
        i_pen = col_index.get("pen") or col_index.get("penalita")

        standings: list[ScrapedStanding] = []
        for row_idx, tr in enumerate(table.css("tbody tr"), start=1):
            cells = tr.css("td")
            if len(cells) < 6:
                continue

            def cell_text(i: int, row_cells: list[LexborNode] = cells) -> str:
                if 0 <= i < len(row_cells):
                    return " ".join(row_cells[i].text(separator=" ", strip=True).split())
                return ""

            team_link = (
                cells[i_team].css_first("a span:last-child") if i_team < len(cells) else None
            )
            team_raw = (
                " ".join(team_link.text(separator=" ", strip=True).split())
                if team_link is not None
                else cell_text(i_team)
            )
            if not team_raw:
                continue

            penalty_points = 0
            if i_pen is not None:
                penalty_points = abs(_safe_int(cell_text(i_pen), 0))
            else:
                row_text = " ".join(tr.text(separator=" ", strip=True).split())
                pen_match = _PENALTY_NOTE_RE.search(row_text)
                if pen_match:
                    penalty_points = abs(int(pen_match.group(1)))

            standings.append(
                ScrapedStanding(
                    team_name=team_raw,
                    rank=_safe_int(cell_text(i_rank), row_idx),
                    points=_safe_int(cell_text(i_pts), 0),
                    played=_safe_int(cell_text(i_played), 0),
                    won=_safe_int(cell_text(i_won), 0),
                    lost=_safe_int(cell_text(i_lost), 0),
                    sets_won=_safe_int(cell_text(i_sw), 0),
                    sets_lost=_safe_int(cell_text(i_sl), 0),
                    points_won=_safe_int(cell_text(i_pw), 0),
                    points_lost=_safe_int(cell_text(i_pl), 0),
                    penalty_points=penalty_points,
                )
            )

        return standings
