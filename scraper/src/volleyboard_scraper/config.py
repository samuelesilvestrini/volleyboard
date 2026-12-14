from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_SQLITE_PATH = (REPO_ROOT / "volleyboard_dev.db").as_posix()


class Settings(BaseSettings):
    """Configurazione centralizzata dello scraper VolleyBoard."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(
        default=f"sqlite:///{DEFAULT_SQLITE_PATH}",
        alias="DATABASE_URL",
    )
    user_agent: str = Field(
        default="VolleyBoardBot/0.1 (+https://volleyboard.it; contact: info@volleyboard.it)",
        alias="SCRAPER_USER_AGENT",
    )
    rate_limit_seconds: float = Field(
        default=1.5,
        ge=1.5,
        alias="SCRAPER_RATE_LIMIT_SECONDS",
    )
    nominatim_base_url: str = Field(
        default="https://nominatim.openstreetmap.org",
        alias="NOMINATIM_BASE_URL",
    )
    nominatim_rate_limit_seconds: float = Field(
        default=1.1,
        ge=1.0,
        alias="NOMINATIM_RATE_LIMIT_SECONDS",
    )
    nominatim_email: str = Field(
        default="",
        alias="NOMINATIM_EMAIL",
    )
    telegram_bot_token: str = Field(
        default="",
        alias="TELEGRAM_BOT_TOKEN",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
