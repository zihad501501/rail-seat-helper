from datetime import UTC, date, datetime, time, timedelta

import pytest

from bdrailway_bot.utils.time import (
    is_future_date,
    now_bd,
    parse_date,
    parse_time,
    time_in_window,
    to_bd,
)


def test_now_bd_has_timezone():
    now = now_bd()
    assert now.tzinfo is not None
    assert str(now.tzinfo) == "Asia/Dhaka"


def test_parse_date_valid():
    d = parse_date("2024-05-10")
    assert d.year == 2024
    assert d.month == 5
    assert d.day == 10


def test_parse_date_invalid_raises():
    with pytest.raises(ValueError):
        parse_date("invalid-date")


def test_parse_time_valid():
    t = parse_time("14:30")
    assert t.hour == 14
    assert t.minute == 30


def test_is_future_date():
    assert is_future_date(date.today() + timedelta(days=1))
    assert not is_future_date(date.today() - timedelta(days=1))


def test_time_in_window():
    t = time(10, 0)
    assert time_in_window(t, time(9, 0), time(11, 0))
    assert time_in_window(t, time(10, 0), time(10, 0))


def test_time_outside_window():
    t = time(12, 0)
    assert not time_in_window(t, time(9, 0), time(11, 0))


@pytest.mark.parametrize("tz", [None, UTC])
def test_stored_timestamps_are_shown_in_bd_time(tz):
    assert to_bd(datetime(2026, 9, 15, 20, 5, tzinfo=tz)).strftime("%d %H:%M") == "16 02:05"
