from __future__ import annotations

import hashlib
import time
from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import urlparse

import httpx


def compute_content_hash(content: bytes | str) -> str:
    """Restituisce l'hash SHA-256 esadecimale del contenuto scaricato."""
    payload = content.encode("utf-8") if isinstance(content, str) else content
    return hashlib.sha256(payload).hexdigest()


@dataclass
class HttpResponse:
    url: str
    status_code: int
    text: str
    content: bytes
    content_hash: str


class RateLimitedHttpClient:
    """Client HTTP sincrono con User-Agent trasparente e rate-limit per dominio."""

    def __init__(
        self,
        *,
        user_agent: str,
        min_delay_seconds: float = 1.5,
        timeout_seconds: float = 20.0,
        transport: httpx.BaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
        sleeper: Callable[[float], None] = time.sleep,
    ) -> None:
        if min_delay_seconds < 0:
            raise ValueError("min_delay_seconds deve essere >= 0")
        self.user_agent = user_agent
        self.min_delay_seconds = min_delay_seconds
        self._clock = clock
        self._sleeper = sleeper
        self._last_request_by_domain: dict[str, float] = {}
        self._client = httpx.Client(
            headers={"User-Agent": user_agent},
            timeout=timeout_seconds,
            follow_redirects=True,
            transport=transport,
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> RateLimitedHttpClient:
        return self

    def __exit__(self, *args: object) -> None:
        self.close()

    def _wait_for_domain_slot(self, url: str) -> None:
        domain = urlparse(url).netloc.lower()
        last_ts = self._last_request_by_domain.get(domain)
        now = self._clock()
        if last_ts is not None:
            elapsed = now - last_ts
            remaining = self.min_delay_seconds - elapsed
            if remaining > 0:
                self._sleeper(remaining)
        self._last_request_by_domain[domain] = self._clock()

    def get(
        self,
        url: str,
        *,
        params: dict[str, str] | None = None,
        max_retries: int = 3,
    ) -> HttpResponse:
        for attempt in range(max_retries + 1):
            self._wait_for_domain_slot(url)
            response = self._client.get(url, params=params)
            if response.status_code in {429, 503} and attempt < max_retries:
                retry_after = response.headers.get("Retry-After", "").strip()
                delay = (
                    float(retry_after)
                    if retry_after.isdigit()
                    else 10.0 * (2**attempt)
                )
                self._sleeper(min(delay, 60.0))
                self._last_request_by_domain[urlparse(url).netloc.lower()] = self._clock()
                continue
            response.raise_for_status()
            content_bytes = response.content
            return HttpResponse(
                url=str(response.url),
                status_code=response.status_code,
                text=response.text,
                content=content_bytes,
                content_hash=compute_content_hash(content_bytes),
            )
        raise RuntimeError(f"Richiesta fallita dopo {max_retries} tentativi: {url}")
