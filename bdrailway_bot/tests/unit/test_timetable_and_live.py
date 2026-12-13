"""Unit tests for the full 269-station timetable and live browser seat picker."""

from datetime import date

from bdrailway_bot.railway.playwright_client import pick_best_seats
from bdrailway_bot.railway.stations import StationLookup
from bdrailway_bot.railway.timetable import (
    all_site_stations,
    build_site_search_url,
    destinations_from,
    load_timetable,
    opening_datetime_bd,
    trains_between,
)


def test_full_timetable_loaded():
    data = load_timetable()
    assert len(data["trains"]) == 164
    assert len(all_site_stations()) == 269


def test_station_lookup_covers_all_269_stations():
    lookup = StationLookup()
    assert len(lookup.all_stations()) >= 269
    biman = lookup.find("Biman_Bandar")
    assert biman is not None
    assert biman.site_name == "Biman_Bandar"
    bhairab = lookup.find("Bhairab Bazar")
    assert bhairab is not None
    assert bhairab.site_name == "Bhairab_Bazar"


def test_trains_between_direction_and_off_day():
    trains = trains_between("Dhaka", "Chattogram", date(2026, 12, 22))
    numbers = [t.number for t in trains]
    assert "788" in numbers  # Sonar Bangla Express (Dhaka -> Chattogram)
    assert "787" not in numbers  # Reverse direction
    assert len(destinations_from("Dhaka")) > 50


def test_opening_datetime_and_site_url():
    dt = opening_datetime_bd(date(2026, 12, 23), "08:00")
    assert dt.date() == date(2026, 12, 13)
    assert dt.hour == 8 and dt.minute == 0
    url = build_site_search_url("Dhaka", "Cox's Bazar", date(2026, 12, 23), "SNIGDHA")
    assert "fromcity=Dhaka" in url
    assert "doj=23-Dec-2026" in url
    assert "class=SNIGDHA" in url


def test_pick_best_seats_honors_wanted_and_adjacency():
    grid = [
        {"row": 0, "col": 0, "title": "KA-1", "free": True},
        {"row": 0, "col": 1, "title": "KA-2", "free": False},
        {"row": 0, "col": 3, "title": "KA-3", "free": True},
        {"row": 0, "col": 4, "title": "KA-4", "free": True},
        {"row": 1, "col": 0, "title": "KA-5", "free": True},
        {"row": 1, "col": 1, "title": "KA-6", "free": True},
    ]
    exact = pick_best_seats(grid, 2, wanted=["KA-5", "KA-6"])
    assert sorted(s["title"] for s in exact) == ["KA-5", "KA-6"]

    adjacent = pick_best_seats(grid, 2)
    assert sorted(s["title"] for s in adjacent) in (["KA-3", "KA-4"], ["KA-5", "KA-6"])
