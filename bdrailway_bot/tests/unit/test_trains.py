"""Tests for TrainResult and SearchResponse models."""

from datetime import datetime

import pytest

from bdrailway_bot.railway.trains import SearchResponse, TrainResult


def _make_train(**kwargs):
    defaults = {
        "train_id": "701",
        "train_name": "Subarna Express",
        "departure_time": "15:00",
        "arrival_time": "20:30",
        "available_classes": [
            {"class_name": "SNIGDHA", "available_seats": 20, "fare": 800},
            {"class_name": "SHOVAN", "available_seats": 50, "fare": 400},
        ],
    }
    defaults.update(kwargs)
    return TrainResult(**defaults)


def test_train_has_class():
    train = _make_train()
    assert train.has_class("SNIGDHA")
    assert not train.has_class("AC_B")


def test_train_get_availability():
    train = _make_train()
    avail = train.get_availability("SNIGDHA")
    assert avail == 20
    assert train.get_availability("NONEXISTENT") == 0


def test_train_is_available_with_enough_seats():
    train = _make_train()
    assert train.is_available("SNIGDHA", 2)
    assert train.is_available("SNIGDHA", 20)


def test_train_not_available_insufficient_seats():
    train = _make_train()
    assert not train.is_available("SNIGDHA", 25)


def test_search_response_available_trains():
    train1 = _make_train(
        train_id="1",
        available_classes=[
            {"class_name": "SNIGDHA", "available_seats": 10, "fare": 800},
        ],
    )
    train2 = _make_train(
        train_id="2",
        available_classes=[
            {"class_name": "SNIGDHA", "available_seats": 0, "fare": 800},
        ],
    )
    response = SearchResponse(
        trains=[train1, train2],
        search_time=datetime.now(),
        total_found=2,
    )
    available = response.available_trains(min_seats=1)
    assert len(available) == 1
    assert available[0].train_id == "1"


def test_search_response_sort_by_departure():
    train_late = _make_train(train_id="1", departure_time="21:00")
    train_early = _make_train(train_id="2", departure_time="07:00")
    response = SearchResponse(
        trains=[train_late, train_early],
        search_time=datetime.now(),
        total_found=2,
    )
    response.sort_by_departure()
    assert response.trains[0].departure_time == "07:00"


def test_seat_model_properties():
    from bdrailway_bot.railway.seats import Seat

    seat_avail = Seat(
        seat_id="KA_12",
        seat_number="KA-12",
        coach="KA",
        class_name="SNIGDHA",
        is_available=True,
        fare=1000.0,
        seat_type="WINDOW",
        row=3,
        column="D",
    )
    assert seat_avail.is_available is True
    assert seat_avail.is_booked is False
    assert seat_avail.row == 3
    assert seat_avail.column == "D"

    seat_booked = Seat(
        seat_id="KA_01",
        seat_number="KA-01",
        coach="KA",
        class_name="SNIGDHA",
        is_available=False,
        fare=1000.0,
    )
    assert seat_booked.is_available is False
    assert seat_booked.is_booked is True


@pytest.mark.asyncio
async def test_mock_get_seats_layout():
    from datetime import date

    from bdrailway_bot.railway.mock_client import MockRailwayClient

    client = MockRailwayClient()
    seats = await client.get_seats(
        train_id="1", class_name="SNIGDHA", journey_date=date.today(), coach="KA"
    )
    assert len(seats) == 40
    booked_count = sum(1 for s in seats if s.is_booked)
    available_count = sum(1 for s in seats if s.is_available)
    assert booked_count > 0
    assert available_count > 0
    assert booked_count + available_count == 40
    # KA-12 and KA-13 are available
    ka_12 = next(s for s in seats if s.seat_number == "KA-12")
    assert ka_12.is_available is True
    assert ka_12.seat_type == "WINDOW"
