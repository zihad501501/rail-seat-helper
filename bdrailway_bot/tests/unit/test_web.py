"""Unit tests for FastAPI Web Dashboard routes."""

import asyncio
import re
from datetime import timedelta
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from bdrailway_bot.config.settings import load_passengers
from bdrailway_bot.utils.time import now_bd
from bdrailway_bot.web import app as web
from bdrailway_bot.web.app import app

FUTURE = (now_bd().date() + timedelta(days=5)).isoformat()
PAST = (now_bd().date() - timedelta(days=5)).isoformat()
FORM = {
    "account_username": "01711111111",
    "from_station": "Dhaka",
    "to_station": "Cox's Bazar",
    "date": FUTURE,
    "passengers_count": "2",
    "classes": ["SNIGDHA"],
    "preferred_trains_text": "Cox's Bazar Express",
}


@pytest.fixture(autouse=True)
def fresh_state(monkeypatch):
    state = web.DashboardState()
    monkeypatch.setattr(web, "dashboard_state", state)
    return state


@pytest.fixture
def test_client():
    return TestClient(app)


def save(client, **changes):
    response = client.post("/journey", data={**FORM, **changes}, follow_redirects=False)
    return response.headers["location"]


def test_dashboard_home_page(test_client):
    response = test_client.get("/")
    assert response.status_code == 200
    assert "BD Railway" in response.text
    assert "Active Journey Configuration" in response.text


def test_journey_page_get(test_client):
    response = test_client.get("/journey")
    assert response.status_code == 200
    assert (
        "Booking &amp; Journey Configuration" in response.text
        or "Booking & Journey Configuration" in response.text
    )
    assert "Choose Travel Class" in response.text
    assert "Seat Type Selection" in response.text
    assert "Select Preferred Trains" in response.text
    assert "How Many Tickets to Book?" in response.text
    assert "Date of Journey" in response.text
    assert "Preferred Coach" in response.text


def test_journey_page_post_updates_config(test_client, tmp_path, monkeypatch):
    test_yaml = tmp_path / "test_config.yaml"
    initial_data = {
        "account": {"username": "01711111111", "use_saved_session": True},
        "journey": {
            "from_station": "Dhaka",
            "to_station": "Cumilla",
            "date": "2026-10-02",
            "passengers": {"count": 2},
        },
        "preferences": {"classes": ["SNIGDHA"], "preferred_trains": []},
        "selection": {"minimum_seats": 2},
        "automation": {"poll_interval_seconds": 30, "monitoring_enabled": True},
        "human_checkpoint": {"captcha": True, "otp": True, "payment": True},
        "notifications": {"telegram_enabled": False},
        "browser": {"headless": False, "slow_mo": 100, "user_data_dir": "browser_data"},
    }
    with open(test_yaml, "w", encoding="utf-8") as f:
        yaml.dump(initial_data, f)

    monkeypatch.setattr("bdrailway_bot.web.app.CONFIG_PATH", test_yaml)

    form_data = {
        "account_username": "01711111111",
        "new_password": "",
        "from_station": "Dhaka",
        "to_station": "Chattogram",
        "date": FUTURE,
        "passengers_count": "3",
        "classes": ["SNIGDHA", "S_CHAIR", "AC_B"],
        "preferred_trains_text": "Subarna Express, Sonar Bangla Express",
        "departure_start": "07:00",
        "departure_end": "22:00",
        "max_price": "1500",
        "poll_interval_seconds": "25",
        "allow_any_train": "true",
        "monitoring_enabled": "true",
        "preferred_coach": "KA",
        "seat_preference": "WINDOW",
        "seat_type": "LOWER_BERTH",
        "preferred_seats_text": "KA-12, KA-13, KA-14",
        "auto_open_browser": "true",
        "payment_browser": "edge",
    }

    response = test_client.post("/journey", data=form_data, follow_redirects=False)
    assert response.status_code == 303
    assert "/journey?message=Configuration+saved+successfully" in response.headers["location"]

    # Verify saved YAML
    with open(test_yaml, encoding="utf-8") as f:
        saved = yaml.safe_load(f)

    assert saved["journey"]["to_station"] == "Chattogram"
    assert saved["journey"]["date"] == FUTURE
    assert saved["journey"]["passengers"]["count"] == 3
    assert saved["preferences"]["classes"] == ["SNIGDHA", "S_CHAIR", "AC_B"]
    assert "Subarna Express" in saved["preferences"]["preferred_trains"]
    assert saved["preferences"]["seat_type"] == "LOWER_BERTH"
    assert saved["preferences"]["preferred_coaches"] == ["KA"]
    assert saved["selection"]["seat_type"] == "LOWER_BERTH"
    assert saved["selection"]["preferred_coach"] == "KA"
    assert saved["selection"]["minimum_seats"] == 3
    assert saved["human_checkpoint"]["auto_open_browser"] is True
    assert saved["human_checkpoint"]["payment_browser"] == "edge"


def test_api_coach_seats(test_client):
    response = test_client.get("/api/coach-seats?coach=KA&class_name=SNIGDHA")
    assert response.status_code == 200
    data = response.json()
    assert data["coach"] == "KA"
    assert data["class_name"] == "SNIGDHA"
    assert data["total_seats"] == 40
    assert data["available_seats"] > 0
    assert data["booked_seats"] > 0
    assert data["available_seats"] + data["booked_seats"] == 40
    assert len(data["seats"]) == 40
    seat_1 = data["seats"][0]
    assert "seat_number" in seat_1
    assert "is_available" in seat_1
    assert "is_booked" in seat_1
    assert "seat_type" in seat_1


@pytest.mark.parametrize(
    "path", ["/", "/journey", "/passengers", "/activity", "/booking", "/payment/checkout"]
)
def test_every_page_loads_without_any_config_or_database(test_client, path):
    assert test_client.get(path).status_code == 200


def test_unticked_checkboxes_are_saved_as_off(test_client):
    assert "message=" in save(test_client)
    saved = yaml.safe_load(Path("config/config.yaml").read_text(encoding="utf-8"))
    assert saved["human_checkpoint"]["auto_open_browser"] is False
    assert saved["automation"]["monitoring_enabled"] is False


@pytest.mark.parametrize(
    "changes",
    [
        {"date": PAST},
        {"date": ""},
        {"to_station": "Dhaka"},
        {"to_station": "Atlantis"},
        {"classes": []},
        {"max_price": "cheap"},
        {"poll_interval_seconds": "1"},
    ],
)
def test_invalid_journey_is_not_saved(test_client, changes):
    assert "error=Not+saved" in save(test_client, **changes)
    assert not Path("config/config.yaml").exists()


@pytest.mark.parametrize("action", ["search", "mock-book", "start-auto-grab"])
def test_expired_date_shows_a_message_instead_of_crashing(test_client, action):
    save(test_client)
    config = Path("config/config.yaml")
    config.write_text(config.read_text(encoding="utf-8").replace(FUTURE, PAST), encoding="utf-8")
    page = test_client.post(f"/action/{action}")
    assert page.status_code == 200
    assert "cannot be in the past" in page.text
    assert "has passed" in page.text


def test_search_results_are_shown(test_client):
    save(test_client)
    page = test_client.post("/action/search").text
    assert "Cox&#39;s Bazar Express" in page
    assert "Tourist Express" in page


def test_simulated_booking_from_start_to_receipt(test_client):
    save(test_client, preferred_seats_text="KA-12, KA-13")
    checkout = test_client.post("/action/mock-book")
    assert checkout.url.path == "/payment/checkout"
    assert "This is not a real payment page" in checkout.text
    assert 'type="password"' not in checkout.text
    assert "KA-12, KA-13" in checkout.text
    assert test_client.get("/api/status").json() == {
        "status": "payment",
        "payment_url": "/payment/checkout",
    }

    paid = test_client.post("/payment/complete", json={"method": "bKash"})
    assert paid.status_code == 200
    reference = paid.json()["booking_reference"]
    assert reference.startswith("MOCK_")
    assert paid.json()["simulated"] is True

    bookings = test_client.get("/booking").text
    assert reference in bookings
    assert "Cox&#39;s Bazar" in bookings and "&amp;#39;" not in bookings
    assert test_client.get("/api/status").json() == {"status": "idle", "payment_url": None}
    assert test_client.post("/payment/complete", json={}).status_code == 409


def test_payment_without_a_reservation_is_refused(test_client):
    """This used to hand out a confirmed ticket number to any request."""
    assert test_client.post("/payment/complete", json={"method": "bKash"}).status_code == 409


def test_cancelled_reservation_cannot_be_paid(test_client):
    save(test_client)
    test_client.post("/action/mock-book")
    test_client.post("/payment/cancel")
    assert test_client.post("/payment/complete", json={}).status_code == 409


def test_activity_entries_have_their_time(test_client, fresh_state):
    fresh_state.log("hello")
    page = test_client.get("/activity").text
    assert fresh_state.activity_log[0]["time"] in page


def test_names_with_apostrophes_do_not_break_inline_javascript(test_client):
    page = test_client.get("/journey").text
    assert "toggleTrain('" not in page
    assert re.search(r"toggleTrain\(\"Cox\\\\?u0027s Bazar Express\"\)", page)


def test_passenger_details_are_encrypted_on_disk(test_client):
    """The page promised encryption, but the NID and phone were saved as plain text."""
    person = {"name": "O'Neil", "nid": "1234567890", "phone": "01711111111", "age": 30}
    assert test_client.post("/passengers/add", data=person).status_code == 200
    on_disk = Path("config/preferences.yaml").read_text(encoding="utf-8")
    assert "1234567890" not in on_disk and "01711111111" not in on_disk
    [loaded] = load_passengers()
    assert (loaded.nid, loaded.phone) == ("1234567890", "01711111111")

    page = test_client.get("/passengers").text
    assert "1234567890" not in page
    test_client.post("/passengers/delete", data={"index": 0})
    assert load_passengers() == []


async def test_seat_watch_waits_then_reserves_and_opens_checkout(
    test_client, fresh_state, monkeypatch, isolated_environment
):
    save(test_client, auto_open_browser="on")
    monkeypatch.setattr(web, "HUNT_INTERVAL_SECONDS", 0)
    await web._run_hunt(web._load_journey(), "http://127.0.0.1:9000/payment/checkout")
    assert fresh_state.current_state == "payment"
    assert isolated_environment == ["http://127.0.0.1:9000/payment/checkout"]
    checks = [e["message"] for e in fresh_state.activity_log if "Simulated check" in e["message"]]
    assert len(checks) == web.HUNT_CHECKS and all(": 0 matching" in c for c in checks)


async def test_seat_watch_can_be_stopped(test_client, fresh_state):
    save(test_client)
    fresh_state.current_state = "hunting"
    fresh_state.hunting_task = asyncio.create_task(web._run_hunt(web._load_journey(), ""))
    await asyncio.sleep(0.1)
    await web.action_stop_auto_grab()
    await asyncio.gather(fresh_state.hunting_task, return_exceptions=True)
    assert fresh_state.current_state == "idle"
    assert fresh_state.pending_workflow is None
