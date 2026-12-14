from __future__ import annotations

import asyncio
import hashlib
import time
from collections.abc import Awaitable, Callable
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


class AsyncRateLimitedHttpClient:
    """Client HTTP asincrono con concorrenza controllata, pacing per dominio e cooldown 429."""

    def __init__(
        self,
        *,
        user_agent: str,
        min_delay_seconds: float = 1.8,
        max_concurrency: int = 3,
        timeout_seconds: float = 25.0,
        max_retries: int = 5,
        transport: httpx.AsyncBaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
        sleeper: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        if min_delay_seconds < 0:
            raise ValueError("min_delay_seconds deve essere >= 0")
        if max_concurrency < 1:
            raise ValueError("max_concurrency deve essere >= 1")
        self.user_agent = user_agent
        self.min_delay_seconds = min_delay_seconds
        self.max_concurrency = max_concurrency
        self.default_max_retries = max_retries
        self._clock = clock
        self._sleeper = sleeper
        self._semaphore = asyncio.Semaphore(max_concurrency)
        self._domain_locks: dict[str, asyncio.Lock] = {}
        self._next_slot_by_domain: dict[str, float] = {}
        self._cooldown_until_by_domain: dict[str, float] = {}
        self._effective_delay_by_domain: dict[str, float] = {}
        self._client = httpx.AsyncClient(
            headers={"User-Agent": user_agent},
            timeout=timeout_seconds,
            follow_redirects=True,
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def __aenter__(self) -> AsyncRateLimitedHttpClient:
        return self

    async def __aexit__(self, *args: object) -> None:
        await self.aclose()

    def _get_domain_lock(self, domain: str) -> asyncio.Lock:
        lock = self._domain_locks.get(domain)
        if lock is None:
            lock = asyncio.Lock()
            self._domain_locks[domain] = lock
        return lock

    async def _wait_for_domain_slot(self, domain: str) -> None:
        lock = self._get_domain_lock(domain)
        while True:
            async with lock:
                now = self._clock()
                cooldown_until = self._cooldown_until_by_domain.get(domain, 0.0)
                if now < cooldown_until:
                    wait_for = cooldown_until - now
                else:
                    next_slot = self._next_slot_by_domain.get(domain, now)
                    delay = self._effective_delay_by_domain.get(domain, self.min_delay_seconds)
                    if now >= next_slot:
                        self._next_slot_by_domain[domain] = now + delay
                        return
                    wait_for = next_slot - now
                    self._next_slot_by_domain[domain] = next_slot + delay
                    # Slot prenotato; attende fuori dal lock
                    break
            await self._sleeper(wait_for)
        if wait_for > 0:
            await self._sleeper(wait_for)

    async def _register_cooldown(self, domain: str, delay_seconds: float) -> None:
        lock = self._get_domain_lock(domain)
        async with lock:
            now = self._clock()
            target = now + delay_seconds
            prev = self._cooldown_until_by_domain.get(domain, 0.0)
            self._cooldown_until_by_domain[domain] = max(prev, target)
            self._next_slot_by_domain[domain] = max(
                self._next_slot_by_domain.get(domain, 0.0), target
            )
            cur_delay = self._effective_delay_by_domain.get(domain, self.min_delay_seconds)
            if cur_delay > 0:
                self._effective_delay_by_domain[domain] = min(cur_delay + 0.25, 3.0)

    async def get(
        self,
        url: str,
        *,
        params: dict[str, str] | None = None,
        max_retries: int | None = None,
    ) -> HttpResponse:
        retries = self.default_max_retries if max_retries is None else max_retries
        domain = urlparse(url).netloc.lower()

        for attempt in range(retries + 1):
            await self._wait_for_domain_slot(domain)
            async with self._semaphore:
                try:
                    response = await self._client.get(url, params=params)
                except (httpx.TimeoutException, httpx.TransportError):
                    if attempt < retries:
                        await self._register_cooldown(domain, min(5.0 * (2**attempt), 45.0))
                        continue
                    raise

            if response.status_code in {429, 503} and attempt < retries:
                retry_after = response.headers.get("Retry-After", "").strip()
                delay = (
                    float(retry_after)
                    if retry_after.isdigit()
                    else min(15.0 * (2**attempt), 90.0)
                )
                await self._register_cooldown(domain, min(delay, 90.0))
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
        raise RuntimeError(f"Richiesta async fallita dopo {retries} tentativi: {url}")
