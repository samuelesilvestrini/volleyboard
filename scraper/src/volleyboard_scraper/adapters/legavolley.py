from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

from selectolax.lexbor import LexborHTMLParser

from volleyboard_scraper.core.base_scraper import BaseScraper
from volleyboard_scraper.core.http_client import RateLimitedHttpClient, compute_content_hash
from volleyboard_scraper.core.normalizer import (
    detect_match_status,
    is_bye_marker,
    normalize_name,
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
_TIME_RE = re.compile(r"\b(\d{2}):(\d{2})\b")
_ROUND_NUM_RE = re.compile(r"(\d+)")
_MATCH_ID_RE = re.compile(r"/match/(\d+)")
_GIORNATA_ID_RE = re.compile(r"IdGiornata=(\d+)")
_CITY_PROV_RE = re.compile(r"^(.+?)\s*\(([A-Za-z]{2})\)\s*$")
_RANK_TEAM_RE = re.compile(r"^\s*(\d+)\s+(.+?)\s*$")
_SCORE_RE = re.compile(r"^\s*(\d+)\s*-\s*(\d+)\s*$")


@dataclass(frozen=True)
class LegaVolleyChampionshipSpec:
    camp_id: str
    competition_name: str
    category: str
    group_name: str
    gender: GenderType = "M"


DEFAULT_LEGAVOLLEY_CHAMPIONSHIPS: tuple[LegaVolleyChampionshipSpec, ...] = (
    LegaVolleyChampionshipSpec(
        camp_id="999",
        competition_name="SuperLega Credem Banca",
        category="SuperLega",
        group_name="Regular Season",
    ),
    LegaVolleyChampionshipSpec(
        camp_id="1000",
        competition_name="Serie A2 Credem Banca",
        category="Serie A2",
        group_name="Regular Season",
    ),
    LegaVolleyChampionshipSpec(
        camp_id="1001",
        competition_name="Serie A3 Credem Banca",
        category="Serie A3",
        group_name="Girone Bianco",
    ),
    LegaVolleyChampionshipSpec(
        camp_id="1002",
        competition_name="Serie A3 Credem Banca",
        category="Serie A3",
        group_name="Girone Blu",
    ),
)


def _season_label(season_year: str) -> str:
    if season_year.isdigit() and len(season_year) == 4:
        start = int(season_year)
        return f"{start}-{start + 1}"
    return season_year


def _parse_lv_datetime(text: str) -> datetime | None:
    dm = _DATE_RE.search(text)
    if not dm:
        return None
    day, month, year = int(dm.group(1)), int(dm.group(2)), int(dm.group(3))
    tm = _TIME_RE.search(text)
    hour, minute = (int(tm.group(1)), int(tm.group(2))) if tm else (18, 0)
    try:
        return datetime(year, month, day, hour, minute, tzinfo=ROME_TZ)
    except ValueError:
        return None


def _parse_lv_venue(cell_html: str, title_attr: str | None) -> ScrapedVenue | None:
    text = LexborHTMLParser(f"<div>{cell_html}</div>").text(separator="\n", strip=True)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines:
        return None

    venue_name = lines[0]
    city: str | None = None
    province: str | None = None
    if len(lines) >= 2:
        m = _CITY_PROV_RE.match(lines[1])
        if m:
            city = m.group(1).strip()
            province = m.group(2).strip().upper()
        else:
            city = lines[1]

    address: str | None = None
    if title_attr:
        addr_lines = [
            ln.strip()
            for ln in title_attr.splitlines()
            if ln.strip() and not ln.strip().lower().startswith("indirizzo")
        ]
        if addr_lines:
            # L'ultima riga spesso è "Città (PR)", la prima è la via
            if len(addr_lines) >= 2:
                address = addr_lines[0]
            elif not _CITY_PROV_RE.match(addr_lines[0]):
                address = addr_lines[0]

    return ScrapedVenue(
        name=venue_name,
        address=address,
        city=city,
        province=province,
    )


def _safe_int(raw: str, default: int = 0) -> int:
    cleaned = re.sub(r"[^\d-]", "", raw.strip())
    if not cleaned or cleaned == "-":
        return default
    try:
        return int(cleaned)
    except ValueError:
        return default


class LegaVolleyScraper(BaseScraper):
    """Adapter per legavolley.it (SuperLega, Serie A2, Serie A3 Bianco & Blu)."""

    source_code = "LEGAVOLLEY"

    def __init__(
        self,
        http_client: RateLimitedHttpClient,
        *,
        season_year: str = "2026",
        base_url: str = "https://www.legavolley.it",
        championships: tuple[LegaVolleyChampionshipSpec, ...] = DEFAULT_LEGAVOLLEY_CHAMPIONSHIPS,
    ) -> None:
        super().__init__(http_client)
        self.season_year = season_year
        self.base_url = base_url.rstrip("/")
        self.championships = championships

    def fetch_groups(self) -> list[ScrapedGroup]:
        season_label = _season_label(self.season_year)
        groups: list[ScrapedGroup] = []
        for spec in self.championships:
            groups.append(
                ScrapedGroup(
                    organization_code=self.source_code,
                    organization_name="Lega Pallavolo Serie A",
                    territory="Nazionale",
                    season_label=season_label,
                    competition_name=spec.competition_name,
                    category=spec.category,
                    gender=spec.gender,
                    group_name=spec.group_name,
                    source_url=(
                        f"{self.base_url}/calendario/?Anno={self.season_year}"
                        f"&IdCampionato={spec.camp_id}"
                    ),
                    external_id=spec.camp_id,
                )
            )
        return groups

    def parse_calendar_phase(
        self,
        raw_html: str,
        *,
        camp_id: str,
        fase_label: str,
        fase_id: str,
    ) -> tuple[list[ScrapedMatch], list[tuple[str, str]]]:
        """Effettua il parsing di una fase e restituisce (matches, [(fase_id, giornata_id)])."""
        tree = LexborHTMLParser(raw_html)
        matches: list[ScrapedMatch] = []
        played_giornate: list[tuple[str, str]] = []
        seen_giornate: set[str] = set()

        for table in tree.css("table#GareGiornata"):
            hdr = table.css_first("tr.GiornataA, tr.GiornataR, tr#HeadCol")
            if hdr is None:
                continue

            span = hdr.css_first("span")
            raw_hdr_text = " ".join(
                (span.text(strip=True) if span else hdr.text(strip=True)).split()
            )
            round_label = raw_hdr_text.split(" - ")[0].strip() if raw_hdr_text else None
            if round_label and fase_label.lower() not in round_label.lower():
                round_label = f"{round_label} {fase_label}"

            rn_match = _ROUND_NUM_RE.search(round_label or "")
            round_number = int(rn_match.group(1)) if rn_match else None

            onclick_hdr = hdr.attributes.get("onclick") or ""
            gid_match = _GIORNATA_ID_RE.search(onclick_hdr)
            giornata_id = gid_match.group(1) if gid_match else None

            has_played_in_round = False
            for tr in table.css("tr.tab-gara"):
                tds = tr.css("td")
                if len(tds) < 7:
                    continue

                match_number = tds[0].text(strip=True) or None
                dt_text = tds[1].text(separator=" ", strip=True)
                match_date = _parse_lv_datetime(dt_text)

                home_team = " ".join(tds[2].text(separator=" ", strip=True).split())
                away_team = " ".join(tds[4].text(separator=" ", strip=True).split())
                if not home_team:
                    continue

                is_bye = is_bye_marker(home_team) or is_bye_marker(away_team)

                score_cell = tds[3]
                score_link = score_cell.css_first("a")
                score_text = " ".join(score_cell.text(separator=" ", strip=True).split())
                onclick_score = score_cell.attributes.get("onclick") or ""
                href_score = score_link.attributes.get("href") if score_link else ""

                m_id_match = _MATCH_ID_RE.search(href_score or onclick_score)
                source_match_id = (
                    f"lv-{m_id_match.group(1)}"
                    if m_id_match
                    else f"lv-{camp_id}-f{fase_id}-n{match_number or len(matches) + 1}"
                )

                home_sets: int | None = None
                away_sets: int | None = None
                sm = _SCORE_RE.match(score_text)
                if sm:
                    h_s, a_s = int(sm.group(1)), int(sm.group(2))
                    if h_s + a_s > 0:
                        home_sets = h_s
                        away_sets = a_s
                        has_played_in_round = True

                note_text = (
                    " ".join(tds[7].text(separator=" ", strip=True).split())
                    if len(tds) > 7
                    else ""
                )
                status = detect_match_status(
                    f"{dt_text} {note_text}",
                    match_date=match_date,
                    home_sets=home_sets,
                    away_sets=away_sets,
                    is_bye=is_bye,
                )

                venue = _parse_lv_venue(tds[6].html, tds[6].attributes.get("title"))

                if is_bye:
                    resting = away_team if is_bye_marker(home_team) and away_team else home_team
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
                else:
                    matches.append(
                        ScrapedMatch(
                            source_match_id=source_match_id,
                            round_number=round_number,
                            round_label=round_label,
                            match_number=match_number,
                            match_date=match_date,
                            home_team=home_team,
                            away_team=away_team or None,
                            venue=venue,
                            is_bye=False,
                            status=status,
                            home_sets=home_sets,
                            away_sets=away_sets,
                            set_scores=[],
                        )
                    )

            if has_played_in_round and giornata_id and giornata_id not in seen_giornate:
                seen_giornate.add(giornata_id)
                played_giornate.append((fase_id, giornata_id))

        return matches, played_giornate

    def parse_results_set_scores(self, raw_html: str) -> dict[str, list[str]]:
        """Estrae mappa {source_match_id: ['20-25', ...]} e {(norm_h, norm_a): [...]}."""
        tree = LexborHTMLParser(raw_html)
        by_key: dict[str, list[str]] = {}

        for table in tree.css("table#GareGiornata"):
            rows = [
                tr
                for tr in table.css("tr")
                if any(
                    cls in (tr.attributes.get("class") or "")
                    for cls in ("EvenRow", "OddRow")
                )
            ]
            idx = 0
            while idx + 1 < len(rows):
                top = rows[idx]
                bottom = rows[idx + 1]
                idx += 2

                top_cells = top.css("td")
                bot_cells = bottom.css("td")
                if len(top_cells) < 3 or len(bot_cells) < 2:
                    continue

                home_name = " ".join(top_cells[0].text(separator=" ", strip=True).split())
                away_name = " ".join(bot_cells[0].text(separator=" ", strip=True).split())

                score_td = top_cells[1]
                onclick_attr = score_td.attributes.get("onclick") or ""
                link = score_td.css_first("a")
                href_attr = link.attributes.get("href") if link else ""
                m_id_match = _MATCH_ID_RE.search(href_attr or onclick_attr)

                set_scores: list[str] = []
                for h_cell, a_cell in zip(top_cells[2:], bot_cells[1:], strict=False):
                    h_txt = h_cell.text(strip=True).replace("\xa0", "")
                    a_txt = a_cell.text(strip=True).replace("\xa0", "")
                    if h_txt.isdigit() and a_txt.isdigit():
                        set_scores.append(f"{int(h_txt)}-{int(a_txt)}")

                if set_scores:
                    if m_id_match:
                        by_key[f"lv-{m_id_match.group(1)}"] = set_scores
                    by_key[f"{normalize_name(home_name)}|{normalize_name(away_name)}"] = set_scores

        return by_key

    def parse_matches(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedMatch]:
        camp_id = group.external_id or "999"
        matches, _ = self.parse_calendar_phase(
            raw_content, camp_id=camp_id, fase_label="Andata", fase_id="1"
        )
        return matches

    def parse_standings(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedStanding]:
        tree = LexborHTMLParser(raw_content)
        rows_out: list[ScrapedStanding] = []

        for tr in tree.css("#divframe table tr"):
            tds = tr.css("td")
            if len(tds) < 15:
                continue
            first_text = " ".join(tds[0].text(separator=" ", strip=True).split())
            m = _RANK_TEAM_RE.match(first_text)
            if not m:
                continue
            rank = int(m.group(1))
            team_name = m.group(2).strip()
            if not team_name:
                continue

            rows_out.append(
                ScrapedStanding(
                    team_name=team_name,
                    rank=rank,
                    points=_safe_int(tds[1].text(strip=True)),
                    played=_safe_int(tds[2].text(strip=True)),
                    won=_safe_int(tds[3].text(strip=True)),
                    lost=_safe_int(tds[4].text(strip=True)),
                    sets_won=_safe_int(tds[11].text(strip=True)),
                    sets_lost=_safe_int(tds[12].text(strip=True)),
                    points_won=_safe_int(tds[13].text(strip=True)),
                    points_lost=_safe_int(tds[14].text(strip=True)),
                    penalty_points=0,
                )
            )

        return sort_standings_official(rows_out)

    def scrape_group_full(
        self, group: ScrapedGroup
    ) -> tuple[str, list[ScrapedMatch], list[ScrapedStanding]]:
        """Scarica Andata + Ritorno, arricchisce i parziali set e scarica la classifica."""
        camp_id = group.external_id or "999"

        all_matches: list[ScrapedMatch] = []
        played_rounds: list[tuple[str, str]] = []
        raw_parts: list[str] = []

        for fase_id, fase_label in (("1", "Andata"), ("2", "Ritorno")):
            cal_url = (
                f"{self.base_url}/calendario/?Anno={self.season_year}"
                f"&IdCampionato={camp_id}&IdFase={fase_id}"
            )
            cal_resp = self.http_client.get(cal_url)
            raw_parts.append(cal_resp.text)
            phase_matches, phase_played = self.parse_calendar_phase(
                cal_resp.text, camp_id=camp_id, fase_label=fase_label, fase_id=fase_id
            )
            all_matches.extend(phase_matches)
            played_rounds.extend(phase_played)

        # Arricchisce con i parziali set dalle sole giornate già giocate
        set_scores_map: dict[str, list[str]] = {}
        for fase_id, gid in played_rounds:
            ris_url = (
                f"{self.base_url}/risultati/?Anno={self.season_year}"
                f"&IdCampionato={camp_id}&IdFase={fase_id}&IdGiornata={gid}"
            )
            ris_resp = self.http_client.get(ris_url)
            raw_parts.append(ris_resp.text)
            set_scores_map.update(self.parse_results_set_scores(ris_resp.text))

        enriched_matches: list[ScrapedMatch] = []
        seen_ids: set[str] = set()
        for m in all_matches:
            if m.source_match_id in seen_ids:
                continue
            seen_ids.add(m.source_match_id)
            pair_key = (
                f"{normalize_name(m.home_team)}|{normalize_name(m.away_team)}"
                if m.away_team
                else ""
            )
            scores = set_scores_map.get(m.source_match_id) or set_scores_map.get(pair_key, [])
            if scores:
                enriched_matches.append(m.model_copy(update={"set_scores": scores}))
            else:
                enriched_matches.append(m)

        cls_url = f"{self.base_url}/classifica/?IdCampionato={camp_id}"
        cls_resp = self.http_client.get(cls_url)
        raw_parts.append(cls_resp.text)
        standings = self.parse_standings(cls_resp.text, group)

        combined_hash = compute_content_hash("\n".join(raw_parts))
        return combined_hash, enriched_matches, standings
