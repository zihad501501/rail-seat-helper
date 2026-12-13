"""Tests for AvailabilityWatcher."""

from datetime import timedelta

import pytest

from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.automation.watcher import AvailabilityWatcher
from bdrailway_bot.config.models import AutomationConfig, SelectionConfig
from bdrailway_bot.railway.mock_client import MockRailwayClient, MockScenario
from bdrailway_bot.railway.trains import build_search_request
from bdrailway_bot.utils.time import now_bd


@pytest.fixture
def request_():
    return build_search_request("Dhaka", "Chattogram", now_bd().date() + timedelta(days=1))


async def test_polls_at_the_configured_interval_until_seats_appear(monkeypatch, request_):
    provider = MockRailwayClient()
    provider.scenario = MockScenario.SOLD_OUT
    provider._simulate_delay = lambda: _nothing()
    delays = []

    async def fake_sleep(seconds):
        delays.append(seconds)
        if len(delays) == 2:
            provider.scenario = MockScenario.AVAILABLE

    monkeypatch.setattr("bdrailway_bot.automation.watcher.asyncio.sleep", fake_sleep)
    watcher = AvailabilityWatcher(
        provider,
        TrainSelector(SelectionConfig(), [], []),
        AutomationConfig(poll_interval_seconds=15),
    )
    assert (await watcher.watch(request_)).train_name
    assert delays == [15, 15]


async def _nothing():
    return None


async def test_checks_once_when_monitoring_is_off(request_):
    provider = MockRailwayClient()
    provider.scenario = MockScenario.SOLD_OUT
    watcher = AvailabilityWatcher(
        provider,
        TrainSelector(SelectionConfig(), [], []),
        AutomationConfig(monitoring_enabled=False),
    )
    assert await watcher.watch(request_) is None
