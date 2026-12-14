from __future__ import annotations

import asyncio

import httpx

from volleyboard_scraper.core.base_scraper import BaseScraper
from volleyboard_scraper.core.http_client import (
    AsyncRateLimitedHttpClient,
    RateLimitedHttpClient,
    compute_content_hash,
)


class FakeClock:
    def __init__(self, start: float = 100.0) -> None:
        self.now = start
        self.sleeps: list[float] = []

    def __call__(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds


def test_compute_content_hash_is_deterministic() -> None:
    h1 = compute_content_hash("<html>VolleyBoard</html>")
    h2 = compute_content_hash(b"<html>VolleyBoard</html>")
    h3 = compute_content_hash("<html>VolleyBoard!</html>")
    assert h1 == h2
    assert len(h1) == 64
    assert h1 != h3


def test_has_content_changed() -> None:
    payload = "<div>classifica</div>"
    digest = compute_content_hash(payload)
    assert BaseScraper.has_content_changed(payload, None) is True
    assert BaseScraper.has_content_changed(payload, digest) is False
    assert BaseScraper.has_content_changed(payload + " ", digest) is True


def test_rate_limiter_enforces_domain_delay() -> None:
    clock = FakeClock(10.0)
    transport = httpx.MockTransport(lambda req: httpx.Response(200, text="ok"))

    with RateLimitedHttpClient(
        user_agent="VolleyBoardTest/1.0",
        min_delay_seconds=1.5,
        transport=transport,
        clock=clock,
        sleeper=clock.sleep,
    ) as client:
        r1 = client.get("https://live.centrosportivoitaliano.it/26/Pallavolo/")
        # Simuliamo solo 0.4s trascorsi prima della seconda richiesta allo stesso dominio
        clock.now += 0.4
        r2 = client.get("https://live.centrosportivoitaliano.it/26/Pallavolo/Emilia-Romagna/Modena/")
        # Richiesta verso dominio diverso nello stesso istante: nessuna attesa
        r3 = client.get("https://nominatim.openstreetmap.org/search?q=Modena")

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 200
    assert len(clock.sleeps) == 1
    assert abs(clock.sleeps[0] - 1.1) < 1e-6


def test_rate_limiter_retries_on_429() -> None:
    clock = FakeClock(10.0)
    calls = 0

    def handler(req: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(429, headers={"Retry-After": "4"}, text="rate limited")
        if calls == 2:
            return httpx.Response(429, text="still limited")
        return httpx.Response(200, text="ok")

    transport = httpx.MockTransport(handler)
    with RateLimitedHttpClient(
        user_agent="VolleyBoardTest/1.0",
        min_delay_seconds=1.5,
        transport=transport,
        clock=clock,
        sleeper=clock.sleep,
    ) as client:
        response = client.get("https://live.centrosportivoitaliano.it/26/Pallavolo/")

    assert calls == 3
    assert response.status_code == 200
    assert response.text == "ok"
    assert clock.sleeps == [4.0, 1.5, 20.0, 1.5]


def test_async_rate_limiter_retries_on_429_with_shared_cooldown() -> None:
    clock = FakeClock(10.0)
    calls = 0

    async def fake_sleep(seconds: float) -> None:
        clock.sleep(seconds)

    def handler(req: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(429, headers={"Retry-After": "3"}, text="limit")
        return httpx.Response(200, text="ok-async")

    async def _run() -> None:
        transport = httpx.MockTransport(handler)
        async with AsyncRateLimitedHttpClient(
            user_agent="VolleyBoardTest/1.0",
            min_delay_seconds=1.0,
            max_concurrency=2,
            transport=transport,
            clock=clock,
            sleeper=fake_sleep,
        ) as client:
            r1 = await client.get("https://live.centrosportivoitaliano.it/26/Pallavolo/")
            assert r1.status_code == 200
            assert r1.text == "ok-async"

    asyncio.run(_run())
    assert calls == 2
    assert any(s >= 3.0 for s in clock.sleeps)


