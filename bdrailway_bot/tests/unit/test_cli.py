"""Tests for the command line interface."""

from datetime import timedelta

import pytest
import yaml
from click.testing import CliRunner

from bdrailway_bot.main import cli
from bdrailway_bot.utils.time import now_bd

TOMORROW = (now_bd().date() + timedelta(days=1)).isoformat()
YESTERDAY = (now_bd().date() - timedelta(days=1)).isoformat()
JOURNEY = ["--from", "Dhaka", "--to", "Sylhet", "--date", TOMORROW]


def run(*args, **kwargs):
    return CliRunner().invoke(cli, list(args), **kwargs)


def write_config(tmp_path, **journey):
    (tmp_path / "config").mkdir()
    data = {
        "account": {"username": "01711111111"},
        "journey": {
            "from_station": "Dhaka",
            "to_station": "Chattogram",
            "date": TOMORROW,
            "passengers": {"count": 1},
            **journey,
        },
        "preferences": {"classes": ["SHOVAN"]},
    }
    (tmp_path / "config/config.yaml").write_text(yaml.safe_dump(data), encoding="utf-8")


def test_search_lists_trains_on_the_route():
    result = run("--mock", "search", *JOURNEY)
    assert result.exit_code == 0, result.output
    assert "Parabat" in result.output
    assert "Subarna" not in result.output


def test_book_without_confirmed_payment_fails():
    result = run("--mock", "book", *JOURNEY)
    assert result.exit_code == 1
    assert "Not booked" in result.output


@pytest.mark.parametrize("command", ["book", "watch"])
def test_confirmed_simulation_books_the_named_train(monkeypatch, command):
    async def yes(self, *args):
        return True

    monkeypatch.setattr("bdrailway_bot.automation.checkpoints.CheckpointHandler._ask_user", yes)
    result = run(
        "--mock", command, *JOURNEY, "--train", "Kalni Express", "--class", "s_chair", "-n", "2"
    )
    assert result.exit_code == 0, result.output
    assert "no real ticket" in result.output
    assert "Kalni Express" in result.output
    assert "Kalni Express" in " ".join(run("bookings").output.split())


@pytest.mark.parametrize(
    "args",
    [
        ["login"],
        ["search", *JOURNEY],
        ["book", *JOURNEY],
        ["watch", *JOURNEY],
        ["coach-seats"],
    ],
)
def test_live_mode_says_it_is_not_implemented(monkeypatch, args):
    monkeypatch.setenv("RAILWAY_USERNAME", "01711111111")
    monkeypatch.setattr("getpass.getpass", lambda prompt: "secret")
    assert run("config", "set-password").exit_code == 0
    result = run(*args)
    assert result.exit_code == 1
    assert "not implemented" in result.output


def test_login_uses_the_password_that_was_saved(monkeypatch, tmp_path):
    write_config(tmp_path)
    missing = run("--mock", "login")
    assert missing.exit_code == 1
    monkeypatch.setattr("getpass.getpass", lambda prompt: "secret")
    run("config", "set-password")
    assert "Successfully logged in" in run("--mock", "login").output


def test_expired_saved_date_keeps_the_rest_of_the_config(tmp_path):
    """An old date used to discard the whole config, including account and preferences."""
    write_config(tmp_path, date=YESTERDAY)
    result = run("config", "show")
    assert result.exit_code == 0, result.output
    assert "SHOVAN" in result.output
    assert "01711111111" not in result.output


def test_broken_config_is_reported_not_replaced(tmp_path):
    write_config(tmp_path, passengers={"count": 9})
    result = run("--mock", "search", *JOURNEY)
    assert result.exit_code == 1
    assert "journey.passengers.count" in result.output


@pytest.mark.parametrize(
    "change, message",
    [
        ({"--date": YESTERDAY}, "in the past"),
        ({"--date": "tomorrow"}, "does not match"),
        ({"--to": "Atlantis"}, "Station not found"),
        ({"--to": "Dhaka"}, "different stations"),
    ],
)
def test_bad_input_is_explained(change, message):
    options = {"--from": "Dhaka", "--to": "Sylhet", "--date": TOMORROW, **change}
    result = run("--mock", "search", *[part for pair in options.items() for part in pair])
    assert result.exit_code == 2
    assert message in result.output


@pytest.mark.parametrize("built_as", ["RailPilot.exe", "RailSeatHelper.exe"])
def test_desktop_opens_the_windows_app(built_as, tmp_path, monkeypatch):
    app = tmp_path / built_as
    opened = []
    monkeypatch.setattr("bdrailway_bot.main.WINDOWS_APP", tmp_path / "RailPilot.exe")
    monkeypatch.setattr("bdrailway_bot.main.subprocess.Popen", opened.append)

    missing = run("desktop")
    assert missing.exit_code == 1 and "build_windows_exe.py" in missing.output

    app.touch()
    assert run("desktop").exit_code == 0
    assert opened == [[str(app)]]
