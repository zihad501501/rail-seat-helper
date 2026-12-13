import asyncio

from bdrailway_bot.browser.browser_manager import BrowserManager
from bdrailway_bot.browser.selectors import BookingSelectors, CommonSelectors, PaymentSelectors
from bdrailway_bot.utils.logging import get_logger


class BrowserCheckpointHandler:
    """Handles human-required interactions via browser."""

    def __init__(self, browser: BrowserManager):
        self.browser = browser
        self._logger = get_logger("browser.human")

    async def wait_for_captcha(self) -> bool:
        """Wait for user to solve CAPTCHA in browser."""
        self._logger.warning("Waiting for user to solve CAPTCHA in browser...")
        return await self._wait_for_navigation_or_element(BookingSelectors.SUBMIT_BUTTON)

    async def wait_for_otp(self) -> bool:
        """Wait for user to enter OTP in browser."""
        self._logger.warning("Waiting for user to enter OTP in browser...")
        return await self._wait_for_navigation_or_element(CommonSelectors.SUCCESS_MESSAGE)

    async def wait_for_payment(self) -> bool:
        """Wait for user to complete payment in browser."""
        self._logger.warning("Waiting for user to complete payment in browser...")
        return await self._wait_for_navigation_or_element(PaymentSelectors.CONFIRM_BUTTON)

    async def _wait_for_navigation_or_element(
        self, success_selector: str, timeout: int = 300000
    ) -> bool:
        """Wait for navigation or success element after human interaction."""
        interval = 2.0
        elapsed = 0.0
        while elapsed < timeout / 1000:
            if await self.browser.is_visible(success_selector):
                self._logger.info(f"Success element {success_selector} found.")
                return True
            await asyncio.sleep(interval)
            elapsed += interval
        self._logger.error("Timeout waiting for human interaction.")
        return False
