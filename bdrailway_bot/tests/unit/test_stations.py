"""Tests for StationLookup."""

import pytest

from bdrailway_bot.utils.exceptions import StationNotFoundError


def test_find_by_english_name(station_lookup):
    station = station_lookup.find("Dhaka")
    assert station is not None
    assert station.name_en == "Dhaka"


def test_find_by_bangla_name(station_lookup):
    station = station_lookup.find("ঢাকা")
    assert station is not None
    assert station.name_en == "Dhaka"


def test_find_by_code(station_lookup):
    station = station_lookup.find("DAC")
    assert station is not None
    assert station.code == "DAC"


def test_find_case_insensitive(station_lookup):
    station = station_lookup.find("dhaka")
    assert station is not None
    assert station.name_en == "Dhaka"


def test_find_not_found_returns_none(station_lookup):
    station = station_lookup.find("UnknownStationXYZ")
    assert station is None


def test_find_or_raise_raises_error(station_lookup):
    with pytest.raises(StationNotFoundError):
        station_lookup.find_or_raise("UnknownStationXYZ")


def test_search_partial_match(station_lookup):
    results = station_lookup.search("Dhaka")
    assert len(results) >= 1
    assert any(s.name_en == "Dhaka" for s in results)


def test_all_stations_not_empty(station_lookup):
    stations = station_lookup.all_stations()
    assert len(stations) > 0


def test_exact_code_beats_partial_name(station_lookup):
    assert station_lookup.find("NGA").name_en == "Noakhali"


def test_blank_query_finds_nothing(station_lookup):
    assert station_lookup.find("  ") is None
