"""Tests for BackoffSchedule."""

from bdrailway_bot.utils.retry import BackoffSchedule


def test_backoff_schedule_returns_correct_delays():
    schedule = BackoffSchedule(intervals=[1, 2, 4])
    assert schedule.next_delay() == 1
    assert schedule.next_delay() == 2
    assert schedule.next_delay() == 4


def test_backoff_schedule_repeats_last_on_exhaustion():
    schedule = BackoffSchedule(intervals=[1, 2])
    assert schedule.next_delay() == 1
    assert schedule.next_delay() == 2
    assert schedule.next_delay() == 2
    assert schedule.next_delay() == 2


def test_backoff_reset():
    schedule = BackoffSchedule(intervals=[1, 2, 4])
    assert schedule.next_delay() == 1
    assert schedule.next_delay() == 2
    schedule.reset()
    assert schedule.next_delay() == 1
