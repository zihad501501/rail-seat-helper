"""Bangladesh Railway full 164-train and 269-station timetable utilities."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from pathlib import Path

from bdrailway_bot.utils.time import BD_TIMEZONE

ADVANCE_DAYS = 10
_DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


@dataclass(frozen=True)
class DirectTrain:
    number: str
    name: str
    departs: str
    arrives: str
    runs: bool
    off_days: tuple[str, ...]


def normalize_station_name(name: str) -> str:
    """Normalize spaces and underscores for case-insensitive station matching."""
    return " ".join(str(name or "").replace("_", " ").strip().lower().split())


@lru_cache(maxsize=1)
def load_timetable() -> dict:
    """Load the bundled timetable JSON collected from eticket.railway.gov.bd."""
    path = Path(__file__).with_name("timetable.json")
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def all_site_stations() -> list[str]:
    """Return sorted official station identifiers used in eticket search URLs."""
    data = load_timetable()
    found = {stop[0] for train in data.get("trains", []) for stop in train.get("stops", [])}
    return sorted(found)


def resolve_site_station(query: str) -> str | None:
    """Resolve user input (e.g. 'biman bandar', 'Airport (Biman Bandar)') to site query name."""
    target = normalize_station_name(query)
    if not target:
        return None
    if "biman bandar" in target:
        target = "biman bandar"
    for station in all_site_stations():
        if normalize_station_name(station) == target:
            return station
    return None


def display_station_name(site_name: str) -> str:
    """Human-readable station name without underscores."""
    return str(site_name or "").replace("_", " ")


def destinations_from(origin: str) -> list[str]:
    """All stations reachable directly from `origin` without changing trains."""
    site_origin = resolve_site_station(origin) or origin
    target = normalize_station_name(site_origin)
    reach: set[str] = set()
    for train in load_timetable().get("trains", []):
        stops = train.get("stops", [])
        idx = next(
            (i for i, (s, _) in enumerate(stops) if normalize_station_name(s) == target),
            -1,
        )
        if idx >= 0:
            for s, _ in stops[idx + 1 :]:
                reach.add(s)
    return sorted(reach)


def _nights_before(stops: list[list[str]], index: int) -> int:
    """Count midnight crossings from stop 0 up to `index`."""
    nights = 0
    for i in range(1, index + 1):
        prev_hour = int(stops[i - 1][1][:2])
        curr_hour = int(stops[i][1][:2])
        if prev_hour - curr_hour > 12:
            nights += 1
    return nights


def trains_between(
    origin: str,
    destination: str,
    journey_date: date | None = None,
) -> list[DirectTrain]:
    """Find all direct trains running from `origin` to `destination` in timetable order."""
    from_norm = normalize_station_name(resolve_site_station(origin) or origin)
    to_norm = normalize_station_name(resolve_site_station(destination) or destination)
    if not from_norm or not to_norm or from_norm == to_norm:
        return []

    found: list[DirectTrain] = []
    for train in load_timetable().get("trains", []):
        stops = train.get("stops", [])
        a = next(
            (i for i, (s, _) in enumerate(stops) if normalize_station_name(s) == from_norm),
            -1,
        )
        if a < 0:
            continue
        b = next(
            (i for i in range(a + 1, len(stops)) if normalize_station_name(stops[i][0]) == to_norm),
            -1,
        )
        if b < 0:
            continue

        off = tuple(train.get("off", []))
        runs = True
        if journey_date is not None and off:
            depart_origin_day = journey_date - timedelta(days=_nights_before(stops, a))
            runs = _DAYS[depart_origin_day.weekday()] not in off

        found.append(
            DirectTrain(
                number=str(train["number"]),
                name=str(train["name"]),
                departs=str(stops[a][1]),
                arrives=str(stops[b][1]),
                runs=runs,
                off_days=off,
            )
        )

    found.sort(key=lambda t: (t.departs, t.number))
    return found


def opening_datetime_bd(journey_date: date, open_time: str = "08:00") -> datetime:
    """Compute exact ticket sale opening timestamp in Bangladesh time (UTC+6)."""
    parts = open_time.strip().split(":")
    hour = int(parts[0]) if parts and parts[0].isdigit() else 8
    minute = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0
    sale_day = journey_date - timedelta(days=ADVANCE_DAYS)
    return datetime(sale_day.year, sale_day.month, sale_day.day, hour, minute, tzinfo=BD_TIMEZONE)


def to_site_date(journey_date: date) -> str:
    """Format date as DD-MMM-YYYY as expected by eticket.railway.gov.bd."""
    months = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
    return f"{journey_date.day:02d}-{months[journey_date.month - 1]}-{journey_date.year}"


def build_site_search_url(
    origin: str,
    destination: str,
    journey_date: date,
    seat_class: str = "S_CHAIR",
) -> str:
    """Construct exact search URL used by https://eticket.railway.gov.bd."""
    from urllib.parse import quote

    site_from = resolve_site_station(origin) or origin
    site_to = resolve_site_station(destination) or destination
    doj = to_site_date(journey_date)
    cls = (seat_class or "S_CHAIR").upper()
    return (
        "https://eticket.railway.gov.bd/booking/train/search"
        f"?fromcity={quote(site_from)}&tocity={quote(site_to)}"
        f"&doj={quote(doj)}&class={quote(cls)}"
    )


def utc_ms_from_dt(dt: datetime) -> int:
    """Convert timezone-aware datetime to epoch milliseconds."""
    return int(dt.astimezone(UTC).timestamp() * 1000)
