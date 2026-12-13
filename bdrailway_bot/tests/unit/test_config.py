"""Tests for configuration models."""

from datetime import date, timedelta

import pytest
from pydantic import ValidationError

from bdrailway_bot.config.models import (
    AppConfig,
    JourneyConfig,
    JourneyPassengers,
    PassengerProfile,
)


def test_valid_journey_config():
    config = JourneyConfig(
        from_station="Dhaka",
        to_station="Chattogram",
        date=date.today() + timedelta(days=2),
        passengers=JourneyPassengers(count=2),
    )
    assert config.from_station == "Dhaka"
    assert config.to_station == "Chattogram"


def test_invalid_date_past():
    with pytest.raises(ValidationError):
        JourneyConfig(
            from_station="Dhaka",
            to_station="Chattogram",
            date=date.today() - timedelta(days=1),
            passengers=JourneyPassengers(count=2),
        )


def test_invalid_passenger_count_zero():
    with pytest.raises(ValidationError):
        JourneyPassengers(count=0)


def test_invalid_passenger_count_over_limit():
    with pytest.raises(ValidationError):
        JourneyPassengers(count=5)


def test_passenger_masked_nid():
    p = PassengerProfile(
        name="Test User", nid="1234567890", age=30, gender="male", phone="01712345678"
    )
    masked = p.masked_nid()
    assert masked.endswith("7890")
    assert masked != "1234567890"
    assert "*" in masked


def test_full_app_config_from_dict(sample_config):
    assert isinstance(sample_config, AppConfig)
    assert sample_config.journey.from_station is not None


def test_preferences_and_selection_seat_type_and_coaches():
    from bdrailway_bot.config.models import PreferencesConfig, SelectionConfig

    prefs = PreferencesConfig(
        classes=["SNIGDHA", "S_CHAIR", "AC_B"],
        preferred_trains=["Subarna Express", "Sonar Bangla Express"],
        preferred_coaches=["KA", "KHA"],
        seat_preference="WINDOW",
        seat_type="LOWER_BERTH",
        preferred_seats=["KA-12", "KA-13"],
    )
    assert prefs.seat_type == "LOWER_BERTH"
    assert "KA" in prefs.preferred_coaches
    assert len(prefs.preferred_trains) == 2

    selection = SelectionConfig(
        preferred_coach="KA", seat_preference="WINDOW", seat_type="LOWER_BERTH", minimum_seats=3
    )
    assert selection.preferred_coach == "KA"
    assert selection.seat_type == "LOWER_BERTH"
    assert selection.minimum_seats == 3


def test_human_checkpoint_config():
    from bdrailway_bot.config.models import HumanCheckpointConfig

    cfg = HumanCheckpointConfig(
        captcha=True,
        otp=True,
        payment=True,
        auto_open_browser=True,
        payment_browser="chrome",
    )
    assert cfg.auto_open_browser is True
    assert cfg.payment_browser == "chrome"
    assert cfg.timeout == 900
