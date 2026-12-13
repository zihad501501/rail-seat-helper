"""Database engine."""

import os
from collections.abc import Generator

from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine


def get_engine(db_url: str | None = None) -> Engine:
    """Returns database engine."""
    if not db_url:
        db_url = os.getenv("DATABASE_URL", "sqlite:///bdrailway.db")
    return create_engine(db_url, echo=False)


def init_db(engine: Engine):
    """Creates all tables."""
    SQLModel.metadata.create_all(engine)


def get_session(engine: Engine) -> Generator[Session, None, None]:
    """Context manager for DB sessions."""
    with Session(engine) as session:
        yield session
