from __future__ import annotations

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """Base dichiarativa SQLAlchemy 2.0 per tutte le entità VolleyBoard."""


def normalize_database_url(database_url: str) -> str:
    """Normalizza URL PostgreSQL (postgres:// o postgresql://) per il driver psycopg v3."""
    if database_url.startswith("postgres://"):
        return "postgresql+psycopg://" + database_url.removeprefix("postgres://")
    if database_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + database_url.removeprefix("postgresql://")
    return database_url


def create_db_engine(database_url: str, *, echo: bool = False) -> Engine:
    normalized_url = normalize_database_url(database_url)
    connect_args: dict[str, object] = {}
    if normalized_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    return create_engine(
        normalized_url,
        echo=echo,
        pool_pre_ping=not normalized_url.startswith("sqlite"),
        connect_args=connect_args,
    )


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
