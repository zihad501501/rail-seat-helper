"""Time utilities for bdrailway_bot."""

from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

BD_TIMEZONE = ZoneInfo("Asia/Dhaka")


def now_bd() -> datetime:
    """Current time in BD timezone."""
    return datetime.now(BD_TIMEZONE)


def to_bd(stored: datetime) -> datetime:
    """Convert a database timestamp to BD time. Some sqlmodel versions return naive UTC."""
    if stored.tzinfo is None:
        stored = stored.replace(tzinfo=UTC)
    return stored.astimezone(BD_TIMEZONE)


def parse_date(date_str: str) -> date:
    """Parse YYYY-MM-DD date."""
    return datetime.strptime(date_str, "%Y-%m-%d").date()


def parse_time(time_str: str) -> time:
    """Parse HH:MM time."""
    return datetime.strptime(time_str, "%H:%M").time()


def format_datetime(dt: datetime) -> str:
    """Human readable datetime."""
    return dt.strftime("%d %b %Y %H:%M:%S")


def format_date(d: date) -> str:
    """Format DD Mon YYYY."""
    return d.strftime("%d %b %Y")


def is_future_date(d: date) -> bool:
    """Check if date is in the future relative to current BD time."""
    today = now_bd().date()
    return d > today


def time_in_window(t: time, start: time, end: time) -> bool:
    """Check if time t is within start and end."""
    if start <= end:
        return start <= t <= end
    else:
        return start <= t or t <= end
