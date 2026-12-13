"""Unit tests for Windows payment-ready app notifications."""

from bdrailway_bot.automation.checkpoints import CheckpointHandler, CheckpointType
from bdrailway_bot.config.models import HumanCheckpointConfig, NotificationConfig
from bdrailway_bot.notifications.windows import WindowsNotifier, format_payment_notification


def test_notification_config_defaults_to_app_notifications_enabled():
    cfg = NotificationConfig()
    assert cfg.app_notifications_enabled is True
    assert cfg.telegram_enabled is False


def test_format_payment_notification_includes_preselected_seats_train_and_route():
    title, body = format_payment_notification(
        {
            "is_simulation": False,
            "train_name": "Sonar Bangla Express",
            "class_name": "SNIGDHA",
            "seat_info": "KA-12, KA-13",
            "from_station": "Dhaka",
            "to_station": "Chattogram",
            "fare": 1710.0,
        }
    )
    assert "Payment Ready" in title
    assert "[Simulation]" not in title
    assert "Sonar Bangla Express (SNIGDHA)" in body
    assert "KA-12, KA-13" in body
    assert "Dhaka -> Chattogram" in body
    assert "BDT 1710" in body
    assert "complete payment" in body.lower()


def test_format_payment_notification_marks_simulation():
    title, _ = format_payment_notification(
        {
            "is_simulation": True,
            "train_name": "Turna Express",
            "class_name": "F_BERTH",
            "seat_info": "KA-1, KA-2",
        }
    )
    assert title.startswith("[Simulation]")


async def test_payment_checkpoint_fires_windows_payment_notification():
    fired = []
    notifier = WindowsNotifier(enabled=True)
    checkpoint = CheckpointHandler(
        HumanCheckpointConfig(auto_open_browser=False),
        interactive=False,
    )
    checkpoint.on_checkpoint(
        CheckpointType.PAYMENT,
        lambda _kind, ctx: fired.append(notifier.notify_payment_ready(ctx)),
    )

    done = await checkpoint.handle_checkpoint(
        CheckpointType.PAYMENT,
        {
            "is_simulation": False,
            "train_name": "Parabat Express",
            "class_name": "S_CHAIR",
            "seat_info": "THA-4, THA-8",
            "from_station": "Dhaka",
            "to_station": "Sylhet",
        },
    )
    assert done is False  # Stops at payment for user
    assert len(fired) == 1
    title, body = fired[0]
    assert "Payment Ready" in title
    assert "THA-4, THA-8" in body
