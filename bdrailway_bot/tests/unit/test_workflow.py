"""Tests for the booking workflow."""

from datetime import timedelta

import pytest

from bdrailway_bot.automation.checkpoints import CheckpointHandler
from bdrailway_bot.automation.workflow import BookingState, BookingWorkflow
from bdrailway_bot.config.models import HumanCheckpointConfig, PassengerProfile
from bdrailway_bot.railway.booking import BookingStatus
from bdrailway_bot.railway.client import RailwayApiClient
from bdrailway_bot.railway.mock_client import MockRailwayClient
from bdrailway_bot.railway.trains import build_search_request
from bdrailway_bot.utils.exceptions import BookingError
from bdrailway_bot.utils.time import now_bd


class LiveLikeClient(MockRailwayClient):
    """Behaves like a real provider: needs credentials and enforces the duplicate check."""

    is_simulation = False


def paid():
    return CheckpointHandler(HumanCheckpointConfig(), confirm=lambda *_: True)


def tomorrow():
    return now_bd().date() + timedelta(days=1)


@pytest.fixture
def config(sample_config):
    sample_config.preferences.preferred_trains = []
    return sample_config


def test_all_states_defined():
    expected_states = [
        "START",
        "AUTHENTICATING",
        "SEARCHING",
        "TRAIN_FOUND",
        "SELECTING",
        "PASSENGER_DETAILS",
        "CAPTCHA",
        "OTP",
        "PAYMENT",
        "CONFIRMING",
        "SUCCESS",
        "FAILED",
    ]
    for state in expected_states:
        assert hasattr(BookingState, state), f"Missing state: {state}"


async def test_books_the_requested_journey_not_the_saved_one(config, repository):
    """Asking for Dhaka to Sylhet used to book the train, route and date from the config."""
    config.preferences.preferred_trains = ["parabat express"]
    request = build_search_request("Dhaka", "Sylhet", tomorrow(), "S_CHAIR")
    workflow = BookingWorkflow(MockRailwayClient(), repository, paid(), config)

    result = await workflow.run(request)

    assert result.success, result.message
    assert result.train_name == "Parabat Express"
    assert result.journey_date == tomorrow()
    assert workflow.session.booking_request.class_name == "S_CHAIR"
    [(booking, journey)] = repository.get_bookings_with_journeys()
    assert (journey.origin, journey.destination) == ("Dhaka", "Sylhet")
    assert journey.journey_date == tomorrow()
    assert booking.booking_reference == result.booking_reference


async def test_skips_trains_outside_the_preferences(config):
    config.preferences.preferred_trains = ["Parabat Express"]  # does not run to Chattogram
    result = await BookingWorkflow(MockRailwayClient(), None, paid(), config).run()
    assert not result.success
    assert "Parabat Express" in result.message


async def test_price_limit_picks_the_affordable_class(config):
    config.selection.max_price = 500
    workflow = BookingWorkflow(MockRailwayClient(), None, paid(), config)
    assert (await workflow.run()).success
    assert workflow.session.booking_request.class_name == "S_CHAIR"


async def test_unpaid_reservation_is_not_booked_or_recorded(config, repository):
    workflow = BookingWorkflow(MockRailwayClient(), repository, config=config, interactive=False)

    result = await workflow.run()
    assert not result.success
    assert result.status == BookingStatus.PENDING
    assert workflow.state == BookingState.PAYMENT
    assert repository.get_all_bookings() == []

    confirmed = await workflow.complete_payment()
    assert confirmed.success
    assert len(repository.get_all_bookings()) == 1
    with pytest.raises(BookingError):
        await workflow.complete_payment()


async def test_seats_taken_are_replaced_and_fare_covers_every_ticket(config):
    config.journey.passengers.count = 3
    config.preferences.classes = ["SNIGDHA"]
    config.preferences.preferred_seats = ["KA-12", "KA-01"]  # KA-01 is always booked
    result = await BookingWorkflow(MockRailwayClient(), None, paid(), config).run()
    seats = result.seat_info.split(", ")
    assert len(set(seats)) == 3
    assert "KA-12" in seats and "KA-01" not in seats
    assert result.fare == 3000


async def test_passengers_reach_the_provider(config):
    person = PassengerProfile(
        name="A", nid="1234567890", age=30, gender="MALE", phone="01711111111"
    )
    workflow = BookingWorkflow(MockRailwayClient(), None, paid(), config, passengers=[person])
    await workflow.run()
    assert [p.name for p in workflow.session.booking_request.passengers] == ["A"]


class FakeCredentials:
    def has_credentials(self):
        return True

    def get_username(self):
        return "01711111111"

    def get_password(self):
        return "saved-password"


async def test_real_provider_gets_the_saved_password(config):
    """The workflow used to send the literal text 'password'."""
    sent = []

    class Client(LiveLikeClient):
        async def authenticate(self, username, password):
            sent.append((username, password))
            return await super().authenticate(username, password)

    workflow = BookingWorkflow(Client(), None, paid(), config, credentials=FakeCredentials())
    assert (await workflow.run()).success
    assert sent == [("01711111111", "saved-password")]


async def test_real_provider_without_a_password_stops(config):
    result = await BookingWorkflow(LiveLikeClient(), None, paid(), config).run()
    assert not result.success
    assert "set-password" in result.message


async def test_second_real_booking_of_the_same_train_is_refused(config, repository):
    def workflow():
        return BookingWorkflow(
            LiveLikeClient(), repository, paid(), config, credentials=FakeCredentials()
        )

    assert (await workflow().run()).success
    second = await workflow().run()
    assert second.status == BookingStatus.DUPLICATE
    assert len(repository.get_all_bookings()) == 1


async def test_live_client_never_invents_a_booking(config, repository):
    """It used to answer any HTTP reply, even a 404, with a confirmed booking 'REF123'."""
    result = await BookingWorkflow(
        RailwayApiClient(), repository, paid(), config, credentials=FakeCredentials()
    ).run()
    assert not result.success
    assert "not implemented" in result.message
    assert repository.get_all_bookings() == []
