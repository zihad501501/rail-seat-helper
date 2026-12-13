"""Retry utilities."""

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from bdrailway_bot.utils.exceptions import NetworkError


def search_retry():
    """Retry for search with exponential backoff."""
    return retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=2, min=2, max=60),
        retry=retry_if_exception_type((NetworkError, httpx.TimeoutException)),
    )


def safe_retry():
    """Retry with backoff but NOT for booking operations."""
    return retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=1, max=10),
        retry=retry_if_exception_type((NetworkError, httpx.TimeoutException)),
    )


class BackoffSchedule:
    """Manages configurable backoff."""

    def __init__(self, intervals: list[int]):
        self.intervals = intervals
        self.position = 0

    def next_delay(self) -> int:
        delay = self.intervals[self.position]
        if self.position < len(self.intervals) - 1:
            self.position += 1
        return delay

    def reset(self):
        self.position = 0


def respect_rate_limit(response: httpx.Response) -> float | None:
    """Checks for 429 status and Retry-After header."""
    if response.status_code == 429:
        retry_after = response.headers.get("Retry-After")
        if retry_after and retry_after.isdigit():
            return float(retry_after)
        return 60.0
    return None
