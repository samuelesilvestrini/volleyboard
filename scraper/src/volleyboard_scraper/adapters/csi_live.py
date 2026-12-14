from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import urljoin, urlsplit, urlunsplit
from zoneinfo import ZoneInfo

from selectolax.lexbor import LexborHTMLParser, LexborNode

from volleyboard_scraper.core.base_scraper import BaseScraper
from volleyboard_scraper.core.http_client import AsyncRateLimitedHttpClient, RateLimitedHttpClient
from volleyboard_scraper.core.normalizer import (
    clean_competition_title,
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

CSI_COMMITTEE_PROVINCE_MAP: dict[str, str] = {
    "acireale": "CT",
    "agrigento": "AG",
    "alba": "CN",
    "alessandria": "AL",
    "ancona": "AN",
    "aosta": "AO",
    "arezzo": "AR",
    "ascoli-piceno": "AP",
    "asti": "AT",
    "avellino": "AV",
    "bari": "BA",
    "barletta-a-t": "BT",
    "belluno": "BL",
    "benevento": "BN",
    "bergamo": "BG",
    "biella": "BI",
    "bologna": "BO",
    "bolzano": "BZ",
    "brescia": "BS",
    "brindisi": "BR",
    "cagliari": "CA",
    "caltagirone": "CT",
    "caltanissetta": "CL",
    "campobasso": "CB",
    "carpi": "MO",
    "caserta": "CE",
    "cassino": "FR",
    "catania": "CT",
    "catanzaro": "CZ",
    "cava-dei-tirreni": "SA",
    "cesena": "FC",
    "chieti": "CH",
    "como": "CO",
    "cosenza": "CS",
    "crema": "CR",
    "cremona": "CR",
    "crotone": "KR",
    "cuneo": "CN",
    "enna": "EN",
    "faenza": "RA",
    "fermo": "FM",
    "ferrara": "FE",
    "firenze": "FI",
    "foggia": "FG",
    "forli": "FC",
    "frosinone": "FR",
    "genova": "GE",
    "gorizia": "GO",
    "grosseto": "GR",
    "gubbio": "PG",
    "imola": "BO",
    "imperia": "IM",
    "isernia": "IS",
    "l-aquila": "AQ",
    "la-spezia": "SP",
    "lanciano-ortona": "CH",
    "latina": "LT",
    "lecce": "LE",
    "lecco": "LC",
    "legnago": "VR",
    "livorno": "LI",
    "lodi": "LO",
    "lucca": "LU",
    "macerata": "MC",
    "mantova": "MN",
    "massa-carrara": "MS",
    "matera": "MT",
    "melfi": "PZ",
    "messina": "ME",
    "milano": "MI",
    "modena": "MO",
    "monza": "MB",
    "napoli": "NA",
    "novara": "NO",
    "nuoro": "NU",
    "oristano": "OR",
    "ostuni": "BR",
    "padova": "PD",
    "palermo": "PA",
    "parma": "PR",
    "pavia": "PV",
    "perugia": "PG",
    "pesaro-urbino": "PU",
    "pescara": "PE",
    "piacenza": "PC",
    "pisa": "PI",
    "pistoia": "PT",
    "pordenone": "PN",
    "potenza": "PZ",
    "prato": "PO",
    "ragusa": "RG",
    "ravenna": "RA",
    "reggio-calabria": "RC",
    "reggio-emilia": "RE",
    "rieti": "RI",
    "rimini": "RN",
    "roma": "RM",
    "rovigo": "RO",
    "salerno": "SA",
    "sassari": "SS",
    "savona": "SV",
    "siena": "SI",
    "siracusa": "SR",
    "sondrio": "SO",
    "subalpino": "TO",
    "taranto": "TA",
    "teramo": "TE",
    "terni": "TR",
    "torino": "TO",
    "trapani": "TP",
    "trento": "TN",
    "treviso": "TV",
    "trieste": "TS",
    "udine": "UD",
    "vallecamonica": "BS",
    "varese": "VA",
    "venezia": "VE",
    "verbania": "VB",
    "vercelli": "VC",
    "verona": "VR",
    "vibo-valentia": "VV",
    "vicenza": "VI",
    "viterbo": "VT",
}


@dataclass(frozen=True)
class CsiCommittee:
    region_slug: str
    region_name: str
    committee_slug: str
    committee_name: str
    province_code: str | None
    index_url: str


def resolve_csi_province(committee_slug: str) -> str | None:
    return CSI_COMMITTEE_PROVINCE_MAP.get(committee_slug.strip().lower())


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


def _extract_category_and_gender(
    comp_title: str, group_name: str = ""
) -> tuple[str, str, GenderType]:
    cleaned_comp = clean_competition_title(comp_title)
    parts = [p.strip() for p in cleaned_comp.split("/") if p.strip()]
    category = clean_competition_title(parts[-1]) if parts else cleaned_comp
    gender = infer_gender_from_text(f"{comp_title} {group_name}")
    if gender not in {"M", "F", "MIXED"}:
        gender = "MIXED"
    return cleaned_comp, category, gender  # type: ignore[return-value]


class CsiLiveScraper(BaseScraper):
    """Adapter per CSI Live (live.centrosportivoitaliano.it)."""

    source_code = "CSI"

    def __init__(
        self,
        http_client: RateLimitedHttpClient | None = None,
        *,
        committee_slug: str = "Modena",
        committee_name: str | None = None,
        region_slug: str = "Emilia-Romagna",
        discipline_slug: str = "Pallavolo",
        season_code: str = "26",
        base_url: str = "https://live.centrosportivoitaliano.it",
        province_code: str | None = None,
        index_url_override: str | None = None,
    ) -> None:
        if http_client is not None:
            super().__init__(http_client)
        else:
            self.http_client = None  # type: ignore[assignment]
        self.committee_slug = committee_slug.strip("/")
        display_territory = (committee_name or self.committee_slug.replace("-", " ")).strip()
        if display_territory.lower().startswith("csi "):
            display_territory = display_territory[4:].strip()
        self.territory_name = display_territory
        self.committee_name = f"CSI {display_territory}"
        self.region_slug = region_slug.strip("/")
        self.discipline_slug = discipline_slug.strip("/")
        self.season_code = season_code.strip("/")
        self.base_url = base_url.rstrip("/")
        self.province_code = province_code or resolve_csi_province(self.committee_slug)
        self._index_url_override = index_url_override

    @property
    def index_url(self) -> str:
        if self._index_url_override:
            return self._index_url_override
        return (
            f"{self.base_url}/{self.season_code}/{self.discipline_slug}/"
            f"{self.region_slug}/{self.committee_slug}/"
        )

    @classmethod
    def parse_committees_from_html(
        cls,
        raw_html: str,
        *,
        season_code: str = "26",
        discipline_slug: str = "Pallavolo",
        base_url: str = "https://live.centrosportivoitaliano.it",
    ) -> list[CsiCommittee]:
        tree = LexborHTMLParser(raw_html)
        base = base_url.rstrip("/")
        nav = tree.css_first("ul.nav-comitati")
        links = nav.css("a") if nav is not None else tree.css("nav a")

        seen_urls: set[str] = set()
        committees: list[CsiCommittee] = []
        for a in links:
            href = (a.attributes.get("href") or "").strip()
            if not href or href.startswith("#") or "?" in href:
                continue
            path = urlsplit(urljoin(base, href)).path
            parts = [p for p in path.split("/") if p]
            if len(parts) < 2 or parts[0] != season_code:
                continue

            # Ignora eventuali link che contengono già la disciplina o gare
            if parts[1].lower() == discipline_slug.lower():
                continue

            label = " ".join(a.text(separator=" ", strip=True).split())
            if not label or label.lower() in {"tutti", "altri comitati"}:
                continue

            if len(parts) == 3:
                region_slug, committee_slug = parts[1], parts[2]
                idx_url = f"{base}/{season_code}/{discipline_slug}/{region_slug}/{committee_slug}/"
            elif len(parts) == 2:
                region_slug = parts[1]
                committee_slug = parts[1]
                idx_url = f"{base}/{season_code}/{discipline_slug}/{region_slug}/"
            else:
                continue

            if idx_url in seen_urls:
                continue
            seen_urls.add(idx_url)

            committees.append(
                CsiCommittee(
                    region_slug=region_slug,
                    region_name=region_slug.replace("-", " "),
                    committee_slug=committee_slug,
                    committee_name=label,
                    province_code=resolve_csi_province(committee_slug),
                    index_url=idx_url,
                )
            )
        return committees

    @classmethod
    def parse_active_feed_committees_from_html(
        cls,
        raw_html: str,
        *,
        season_code: str = "26",
        discipline_slug: str = "Pallavolo",
    ) -> set[str]:
        pattern = re.compile(
            rf"/{re.escape(season_code)}/{re.escape(discipline_slug)}/"
            r"[A-Za-z0-9_-]+/([A-Za-z0-9_-]+)/"
        )
        return {slug.lower() for slug in pattern.findall(raw_html)}

    @classmethod
    def discover_committees(
        cls,
        http_client: RateLimitedHttpClient,
        *,
        season_code: str = "26",
        discipline_slug: str = "Pallavolo",
        base_url: str = "https://live.centrosportivoitaliano.it",
    ) -> list[CsiCommittee]:
        url = f"{base_url.rstrip('/')}/{season_code}/{discipline_slug}/"
        html = http_client.get(url).text
        return cls.parse_committees_from_html(
            html,
            season_code=season_code,
            discipline_slug=discipline_slug,
            base_url=base_url,
        )

    @classmethod
    async def discover_committees_async(
        cls,
        http_client: AsyncRateLimitedHttpClient,
        *,
        season_code: str = "26",
        discipline_slug: str = "Pallavolo",
        base_url: str = "https://live.centrosportivoitaliano.it",
    ) -> tuple[list[CsiCommittee], set[str]]:
        url = f"{base_url.rstrip('/')}/{season_code}/{discipline_slug}/"
        html = (await http_client.get(url)).text
        committees = cls.parse_committees_from_html(
            html,
            season_code=season_code,
            discipline_slug=discipline_slug,
            base_url=base_url,
        )
        active_feed_slugs = cls.parse_active_feed_committees_from_html(
            html,
            season_code=season_code,
            discipline_slug=discipline_slug,
        )
        return committees, active_feed_slugs

    def fetch_groups(self, *, raw_html: str | None = None) -> list[ScrapedGroup]:
        html = raw_html
        if html is None:
            html = self.http_client.get(self.index_url).text

        tree = LexborHTMLParser(html)
        season_label = _season_label_from_code(self.season_code)
        territory = self.territory_name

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
                cleaned_comp, category, gender = _extract_category_and_gender(
                    comp_title, group_name
                )
                ext_match = _GROUP_ID_RE.search(canonical)
                external_id = ext_match.group(1) if ext_match else None

                groups.append(
                    ScrapedGroup(
                        organization_code=self.source_code,
                        organization_name=self.committee_name,
                        territory=territory,
                        season_label=season_label,
                        competition_name=cleaned_comp,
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
        if venue is not None and not venue.province and self.province_code:
            venue.province = self.province_code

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
