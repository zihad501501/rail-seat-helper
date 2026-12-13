"""Test fixtures for pytest."""

import keyring
import pytest
from keyring.backend import KeyringBackend
from keyring.errors import PasswordDeleteError
from sqlalchemy import create_engine

from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.config.models import AppConfig, SelectionConfig
from bdrailway_bot.database.database import init_db
from bdrailway_bot.database.repository import BookingRepository
from bdrailway_bot.railway.mock_client import MockRailwayClient
from bdrailway_bot.railway.stations import StationLookup
from bdrailway_bot.railway.trains import SearchResponse, TrainResult
from tests.fixtures.sample_data import SAMPLE_CONFIG, SAMPLE_SEARCH_RESPONSE, SAMPLE_TRAIN_RESULT


class MemoryKeyring(KeyringBackend):
    priority = 1

    def __init__(self):
        super().__init__()
        self.items = {}

    def get_password(self, service, username):
        return self.items.get((service, username))

    def set_password(self, service, username, password):
        self.items[service, username] = password

    def delete_password(self, service, username):
        if self.items.pop((service, username), None) is None:
            raise PasswordDeleteError(username)


@pytest.fixture(autouse=True)
def isolated_environment(tmp_path, monkeypatch):
    """Keep tests away from the user's config, database, saved passwords and browser."""
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    for name in ("ENCRYPTION_KEY", "LOG_LEVEL", "RAILWAY_USERNAME"):
        monkeypatch.delenv(name, raising=False)
    previous = keyring.get_keyring()
    keyring.set_keyring(MemoryKeyring())
    opened = []
    monkeypatch.setattr("webbrowser.open", lambda url: opened.append(url) or True)
    yield opened
    keyring.set_keyring(previous)


@pytest.fixture
def sample_config():
    return AppConfig.model_validate(SAMPLE_CONFIG)


@pytest.fixture
def sample_search_response():
    return SearchResponse.model_validate(SAMPLE_SEARCH_RESPONSE)


@pytest.fixture
def sample_train():
    return TrainResult.model_validate(SAMPLE_TRAIN_RESULT)


@pytest.fixture
def mock_provider():
    return MockRailwayClient()


@pytest.fixture
def db_engine():
    engine = create_engine("sqlite:///:memory:")
    init_db(engine)
    return engine


@pytest.fixture
def repository(db_engine):
    return BookingRepository(db_engine)


@pytest.fixture
def station_lookup():
    return StationLookup()


@pytest.fixture
def selector():
    config = SelectionConfig(minimum_seats=1)
    return TrainSelector(
        config=config,
        preferences_classes=["SNIGDHA", "S_CHAIR"],
        preferred_trains=["Subarna Express"],
    )
