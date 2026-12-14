from __future__ import annotations

from abc import ABC, abstractmethod

from volleyboard_scraper.core.http_client import RateLimitedHttpClient, compute_content_hash
from volleyboard_scraper.schemas.scraped import ScrapedGroup, ScrapedMatch, ScrapedStanding


class BaseScraper(ABC):
    """Interfaccia comune per tutti gli adapter delle federazioni (CSI, Lega, FIPAV)."""

    source_code: str

    def __init__(self, http_client: RateLimitedHttpClient) -> None:
        self.http_client = http_client

    @abstractmethod
    def fetch_groups(self) -> list[ScrapedGroup]:
        """Recupera l'elenco dei gironi target dalla sorgente."""

    @abstractmethod
    def parse_matches(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedMatch]:
        """Effettua il parsing di calendario e risultati di un girone."""

    @abstractmethod
    def parse_standings(self, raw_content: str, group: ScrapedGroup) -> list[ScrapedStanding]:
        """Effettua il parsing della classifica di un girone."""

    def fetch_group_payload(self, group: ScrapedGroup) -> tuple[str, str]:
        """Scarica la pagina/API del girone e restituisce (contenuto, sha256)."""
        response = self.http_client.get(group.source_url)
        return response.text, response.content_hash

    @staticmethod
    def has_content_changed(raw_content: str, last_hash: str | None) -> bool:
        if not last_hash:
            return True
        return compute_content_hash(raw_content) != last_hash
