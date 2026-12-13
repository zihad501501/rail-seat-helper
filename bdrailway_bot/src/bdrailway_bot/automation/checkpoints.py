import asyncio
import os
import subprocess
import sys
import webbrowser
from collections.abc import Callable
from enum import StrEnum
from typing import Any

from bdrailway_bot.config.models import HumanCheckpointConfig
from bdrailway_bot.utils.logging import get_logger


class CheckpointType(StrEnum):
    CAPTCHA = "captcha"
    OTP = "otp"
    PAYMENT = "payment"
    UNKNOWN = "unknown"


class CheckpointHandler:
    """Manages human-in-the-loop checkpoints and automatic browser redirection."""

    def __init__(
        self,
        config: HumanCheckpointConfig,
        interactive: bool = True,
        confirm: Callable[[CheckpointType, dict[str, Any]], bool] | None = None,
    ):
        """`confirm` answers checkpoints instead of the terminal, e.g. from another UI."""
        self.config = config
        self.interactive = interactive
        self._confirm = confirm
        self._logger = get_logger("automation.checkpoints")
        self._callbacks: dict[CheckpointType, list[Callable]] = {}

    def open_in_browser(self, url: str) -> bool:
        """Open payment or checkpoint URL in the user's browser."""
        browser_choice = getattr(self.config, "payment_browser", None)
        browser_name = (browser_choice or "default").lower().strip()
        self._logger.info(f"Automatically opening payment URL in browser ({browser_name}): {url}")

        if browser_name not in ("default", "", "none"):
            # Check known Windows browser executables for specific choices
            paths = []
            if browser_name in ("chrome", "google-chrome"):
                paths = [
                    os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
                    os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"),
                    os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
                ]
            elif browser_name in ("edge", "msedge", "microsoft-edge"):
                paths = [
                    os.path.expandvars(
                        r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
                    ),
                    os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
                ]
            elif browser_name == "brave":
                paths = [
                    os.path.expandvars(
                        r"%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe"
                    ),
                    os.path.expandvars(
                        r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\Application\brave.exe"
                    ),
                ]
            elif browser_name == "firefox":
                paths = [
                    os.path.expandvars(r"%ProgramFiles%\Mozilla Firefox\firefox.exe"),
                    os.path.expandvars(r"%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe"),
                ]

            for p in paths:
                if os.path.exists(p):
                    try:
                        subprocess.Popen([p, url])
                        return True
                    except Exception as e:
                        self._logger.warning(f"Could not launch {p}: {e}")

        # Fallback to system default Windows browser
        try:
            return webbrowser.open(url)
        except Exception as e:
            self._logger.error(f"Failed to open browser: {e}")
            return False

    async def handle_checkpoint(
        self, checkpoint_type: CheckpointType, context: dict[str, Any] | None = None
    ) -> bool:
        """Hand over to the user. Returns True only once they confirm the action is done."""
        context = context or {}
        self._logger.warning(f"Human checkpoint required: {checkpoint_type.value}")

        payment_url = context.get("payment_url")
        if (
            checkpoint_type == CheckpointType.PAYMENT
            and payment_url
            and self.config.auto_open_browser
        ):
            self.open_in_browser(payment_url)

        # Notify registered callbacks (e.g. Web dashboard, Telegram, event listeners)
        for cb in self._callbacks.get(checkpoint_type, []):
            try:
                res = cb(checkpoint_type, context)
                if asyncio.iscoroutine(res):
                    await res
            except Exception as e:
                self._logger.warning(f"Error in checkpoint callback: {e}")

        if self._confirm:
            return bool(self._confirm(checkpoint_type, context))
        if not self.interactive:
            return False

        self._display_checkpoint_prompt(checkpoint_type, context)
        return await self._ask_user(checkpoint_type, context)

    def _display_checkpoint_prompt(self, checkpoint_type: CheckpointType, context: dict[str, Any]):
        line = "=" * 70
        if checkpoint_type == CheckpointType.PAYMENT:
            details = [
                f"  {label}: {context[key]}"
                for label, key in (
                    ("Train", "train_name"),
                    ("Class", "class_name"),
                    ("Seats", "seat_info"),
                    ("Fare (BDT)", "fare"),
                )
                if context.get(key)
            ]
            if context.get("is_simulation"):
                title = "SIMULATION: no seats were reserved and nothing will be charged"
            else:
                title = "PAYMENT REQUIRED: pay before the seat hold expires"
                details.append(
                    f"  Pay here: {context.get('payment_url') or 'on the railway website'}"
                )
            print("\n".join(["", line, f"  {title}", line, *details, line, ""]))
        elif checkpoint_type == CheckpointType.CAPTCHA:
            print(f"\n{line}\n  ACTION REQUIRED: solve the CAPTCHA in the browser window\n{line}\n")
        elif checkpoint_type == CheckpointType.OTP:
            msg = "ACTION REQUIRED: enter the OTP sent to your phone in the browser window"
            print(f"\n{line}\n  {msg}\n{line}\n")
        else:
            print(f"\n{line}\n  ACTION REQUIRED: {checkpoint_type.value}\n{line}\n")

    async def _ask_user(self, checkpoint_type: CheckpointType, context: dict[str, Any]) -> bool:
        if not (sys.stdin and sys.stdin.isatty()):
            self._logger.warning(
                "No terminal to confirm the checkpoint on; treating it as not done"
            )
            return False
        if context.get("is_simulation"):
            question = "Pretend the payment succeeded? [y/N] "
        elif checkpoint_type == CheckpointType.PAYMENT:
            question = "Have you completed the payment? [y/N] "
        else:
            question = "Done? [y/N] "
        try:
            answer = await asyncio.to_thread(input, question)
        except EOFError:
            return False
        return answer.strip().lower() in ("y", "yes")

    def on_checkpoint(self, checkpoint_type: CheckpointType, callback: Callable):
        if checkpoint_type not in self._callbacks:
            self._callbacks[checkpoint_type] = []
        self._callbacks[checkpoint_type].append(callback)
