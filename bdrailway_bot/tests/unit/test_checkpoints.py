"""Unit tests for CheckpointHandler and browser payment redirection."""

from unittest.mock import patch

import pytest

from bdrailway_bot.automation.checkpoints import CheckpointHandler, CheckpointType
from bdrailway_bot.config.models import HumanCheckpointConfig


def test_open_in_browser_default():
    cfg = HumanCheckpointConfig(auto_open_browser=True, payment_browser="default")
    handler = CheckpointHandler(config=cfg)

    with patch("webbrowser.open", return_value=True) as mock_open:
        res = handler.open_in_browser("https://eticket.railway.gov.bd/booking/checkout")
        assert res is True
        mock_open.assert_called_once_with("https://eticket.railway.gov.bd/booking/checkout")


def test_open_in_browser_specific_browser_found():
    cfg = HumanCheckpointConfig(auto_open_browser=True, payment_browser="chrome")
    handler = CheckpointHandler(config=cfg)

    with patch("os.path.exists", return_value=True), patch("subprocess.Popen") as mock_popen:
        res = handler.open_in_browser("https://eticket.railway.gov.bd/booking/checkout")
        assert res is True
        assert mock_popen.called
        args, _ = mock_popen.call_args
        assert "https://eticket.railway.gov.bd/booking/checkout" in args[0]


def test_open_in_browser_specific_browser_fallback():
    cfg = HumanCheckpointConfig(auto_open_browser=True, payment_browser="brave")
    handler = CheckpointHandler(config=cfg)

    with (
        patch("os.path.exists", return_value=False),
        patch("webbrowser.open", return_value=True) as mock_open,
    ):
        res = handler.open_in_browser("https://eticket.railway.gov.bd/booking/checkout")
        assert res is True
        mock_open.assert_called_once_with("https://eticket.railway.gov.bd/booking/checkout")


async def test_payment_checkpoint_opens_the_url_it_was_given():
    """A real payment URL used to be swapped for the local fake checkout page."""
    url = "https://eticket.railway.gov.bd/booking/checkout"
    calls = []
    handler = CheckpointHandler(HumanCheckpointConfig(), confirm=lambda *_: True)
    handler.on_checkpoint(CheckpointType.PAYMENT, lambda kind, ctx: calls.append((kind, ctx)))

    with patch.object(handler, "open_in_browser") as mock_browser_open:
        assert await handler.handle_checkpoint(CheckpointType.PAYMENT, {"payment_url": url})

    mock_browser_open.assert_called_once_with(url)
    assert calls == [(CheckpointType.PAYMENT, {"payment_url": url})]


async def test_payment_checkpoint_respects_auto_open_off():
    handler = CheckpointHandler(
        HumanCheckpointConfig(auto_open_browser=False), confirm=lambda *_: True
    )
    with patch.object(handler, "open_in_browser") as mock_browser_open:
        await handler.handle_checkpoint(CheckpointType.PAYMENT, {"payment_url": "https://x.test"})
    mock_browser_open.assert_not_called()


async def test_unattended_checkpoint_is_not_treated_as_done():
    handler = CheckpointHandler(HumanCheckpointConfig(), interactive=False)
    assert await handler.handle_checkpoint(CheckpointType.PAYMENT) is False


@pytest.mark.parametrize(
    "answer, expected", [("y", True), ("YES", True), ("", False), ("n", False)]
)
async def test_terminal_prompt_needs_an_explicit_yes(monkeypatch, answer, expected):
    monkeypatch.setattr("sys.stdin", type("Tty", (), {"isatty": lambda self: True})())
    monkeypatch.setattr("builtins.input", lambda prompt: answer)
    handler = CheckpointHandler(HumanCheckpointConfig())
    assert await handler.handle_checkpoint(CheckpointType.PAYMENT) is expected
