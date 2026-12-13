import asyncio
from collections.abc import Callable
from typing import Any

from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.config.models import AutomationConfig
from bdrailway_bot.railway.client import RailwayProvider
from bdrailway_bot.railway.trains import SearchRequest, TrainResult
from bdrailway_bot.utils.exceptions import NetworkError, RateLimitedError
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.retry import BackoffSchedule


class AvailabilityWatcher:
    """Monitors train availability with configurable polling and backoff."""

    def __init__(
        self, provider: RailwayProvider, selector: TrainSelector, config: AutomationConfig
    ):
        self.provider = provider
        self.selector = selector
        self.config = config
        self.backoff = BackoffSchedule(config.backoff_schedule)
        self._running = False
        self._logger = get_logger("automation.watcher")

    async def watch(
        self, search_request: SearchRequest, callback: Callable[[TrainResult], Any] | None = None
    ) -> TrainResult | None:
        """Watch for matching trains. Returns first match."""
        self._running = True
        while self._running:
            try:
                response = await self.provider.search_trains(search_request)
                matches = self.selector.find_matches(response)
                if matches:
                    best = self.selector.select_best(matches)
                    if best:
                        self._logger.info(f"Match found: {best.train_name}")
                        if callback:
                            await callback(best)
                        return best
                self.backoff.reset()
                if not self.config.monitoring_enabled:
                    self._logger.info(
                        "No matching seats found. Monitoring is off, so not retrying."
                    )
                    return None
                delay = self.config.poll_interval_seconds
                self._logger.info(f"No matching seats found. Next check in {delay}s")
                await asyncio.sleep(delay)
            except RateLimitedError as e:
                wait = e.retry_after or 120
                self._logger.warning(f"Rate limited. Waiting {wait}s")
                await asyncio.sleep(wait)
            except NetworkError:
                self._logger.warning("Network error, retrying...")
                await asyncio.sleep(self.backoff.next_delay())
        return None

    def stop(self):
        self._running = False
