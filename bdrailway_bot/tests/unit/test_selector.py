"""Tests for TrainSelector."""

from datetime import datetime, time

from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.config.models import DepartureWindow, SelectionConfig
from bdrailway_bot.railway.trains import SearchResponse, TrainResult


def _make_train(train_id, name, departure, classes):
    return TrainResult(
        train_id=train_id,
        train_name=name,
        departure_time=departure,
        arrival_time="23:00",
        available_classes=classes,
    )


def _make_response(*trains):
    return SearchResponse(
        trains=list(trains),
        search_time=datetime.now(),
        total_found=len(trains),
    )


def test_find_matches_with_preferred_train(sample_search_response):
    config = SelectionConfig(minimum_seats=1, allow_any_train=False)
    selector = TrainSelector(
        config=config,
        preferences_classes=["SNIGDHA", "SHOVAN"],
        preferred_trains=["Subarna Express"],
    )
    matches = selector.find_matches(sample_search_response)
    assert len(matches) >= 1
    assert all(t.train_name == "Subarna Express" for t in matches)


def test_find_matches_filters_by_class():
    train = _make_train(
        "1",
        "Test",
        "10:00",
        [
            {"class_name": "AC_B", "available_seats": 10, "fare": 1200},
        ],
    )
    response = _make_response(train)
    selector = TrainSelector(
        config=SelectionConfig(minimum_seats=1),
        preferences_classes=["SNIGDHA"],
        preferred_trains=[],
    )
    matches = selector.find_matches(response)
    assert len(matches) == 0  # AC_B is not in preferences


def test_find_matches_filters_by_minimum_seats():
    train = _make_train(
        "1",
        "Test",
        "10:00",
        [
            {"class_name": "SNIGDHA", "available_seats": 3, "fare": 800},
        ],
    )
    response = _make_response(train)
    # Requires 5 seats, only 3 available
    selector = TrainSelector(
        config=SelectionConfig(minimum_seats=5),
        preferences_classes=["SNIGDHA"],
        preferred_trains=[],
    )
    matches = selector.find_matches(response)
    assert len(matches) == 0


def test_find_matches_filters_by_departure_window():
    train_early = _make_train(
        "1",
        "Early",
        "07:00",
        [
            {"class_name": "SNIGDHA", "available_seats": 10, "fare": 800},
        ],
    )
    train_late = _make_train(
        "2",
        "Late",
        "21:00",
        [
            {"class_name": "SNIGDHA", "available_seats": 10, "fare": 800},
        ],
    )
    response = _make_response(train_early, train_late)
    selector = TrainSelector(
        config=SelectionConfig(
            minimum_seats=1,
            preferred_departure_window=DepartureWindow(start=time(6, 0), end=time(12, 0)),
        ),
        preferences_classes=["SNIGDHA"],
        preferred_trains=[],
    )
    matches = selector.find_matches(response)
    assert len(matches) == 1
    assert matches[0].train_name == "Early"


def test_select_best_prefers_named_train():
    train_a = _make_train(
        "1",
        "Subarna Express",
        "10:00",
        [
            {"class_name": "SNIGDHA", "available_seats": 5, "fare": 800},
        ],
    )
    train_b = _make_train(
        "2",
        "Other Express",
        "08:00",
        [
            {"class_name": "SNIGDHA", "available_seats": 20, "fare": 700},
        ],
    )
    selector = TrainSelector(
        config=SelectionConfig(minimum_seats=1, allow_any_train=True),
        preferences_classes=["SNIGDHA"],
        preferred_trains=["Subarna Express"],
    )
    best = selector.select_best([train_a, train_b])
    assert best is not None
    assert best.train_name == "Subarna Express"


def test_select_best_returns_none_no_matches():
    selector = TrainSelector(
        config=SelectionConfig(minimum_seats=1),
        preferences_classes=["SNIGDHA"],
        preferred_trains=[],
    )
    best = selector.select_best([])
    assert best is None


def test_find_matches_with_price_limit():
    train = _make_train(
        "1",
        "Expensive",
        "10:00",
        [
            {"class_name": "SNIGDHA", "available_seats": 10, "fare": 2000},
        ],
    )
    response = _make_response(train)
    selector = TrainSelector(
        config=SelectionConfig(minimum_seats=1, max_price=1000),
        preferences_classes=["SNIGDHA"],
        preferred_trains=[],
    )
    matches = selector.find_matches(response)
    assert len(matches) == 0  # fare 2000 exceeds max_price 1000
