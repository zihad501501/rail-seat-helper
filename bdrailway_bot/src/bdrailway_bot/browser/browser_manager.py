import os

from bdrailway_bot.config.models import BrowserConfig
from bdrailway_bot.utils.exceptions import BrowserError
from bdrailway_bot.utils.logging import get_logger


class BrowserManager:
    """Manages Playwright browser instance for railway website interaction."""

    def __init__(self, config: BrowserConfig):
        self.config = config
        self._playwright = None
        self._browser = None
        self._context = None
        self._page = None
        self._logger = get_logger("browser.manager")
        self._session_file = "data/browser_state.json"

    async def start(self):
        """Initialize Playwright and launch browser."""
        from playwright.async_api import async_playwright

        self._playwright = await async_playwright().start()
        self._browser = await self._playwright.chromium.launch(
            headless=self.config.headless,
            slow_mo=self.config.slow_mo,
        )
        storage_state = self._get_session_path() if self._session_exists() else None
        self._context = await self._browser.new_context(
            storage_state=storage_state,
            viewport={"width": 1280, "height": 720},
        )
        self._page = await self._context.new_page()
        self._logger.info("Browser started")

    async def navigate(self, url: str):
        try:
            await self._page.goto(url, wait_until="domcontentloaded")
        except Exception as e:
            raise BrowserError(f"Failed to navigate to {url}: {str(e)}") from e

    async def wait_for_selector(self, selector: str, timeout: int = 30000):
        try:
            await self._page.wait_for_selector(selector, timeout=timeout)
        except Exception as e:
            raise BrowserError(f"Timeout waiting for {selector}: {str(e)}") from e

    async def click(self, selector: str):
        try:
            await self._page.click(selector)
        except Exception as e:
            raise BrowserError(f"Failed to click {selector}: {str(e)}") from e

    async def fill(self, selector: str, value: str):
        try:
            await self._page.fill(selector, value)
        except Exception as e:
            raise BrowserError(f"Failed to fill {selector}: {str(e)}") from e

    async def get_text(self, selector: str) -> str:
        try:
            return await self._page.inner_text(selector)
        except Exception as e:
            raise BrowserError(f"Failed to get text for {selector}: {str(e)}") from e

    async def is_visible(self, selector: str) -> bool:
        try:
            return await self._page.is_visible(selector)
        except Exception:
            return False

    async def save_session(self):
        if self._context:
            os.makedirs(os.path.dirname(self._session_file), exist_ok=True)
            await self._context.storage_state(path=self._session_file)
            self._logger.info("Browser session saved")

    async def wait_for_navigation(self):
        try:
            await self._page.wait_for_load_state("networkidle")
        except Exception as e:
            raise BrowserError(f"Error waiting for navigation: {str(e)}") from e

    async def screenshot(self, name: str):
        if self._page:
            path = f"data/screenshots/{name}.png"
            os.makedirs(os.path.dirname(path), exist_ok=True)
            await self._page.screenshot(path=path)
            self._logger.info(f"Screenshot saved to {path}")

    @property
    def page(self):
        return self._page

    async def close(self):
        if self._context:
            await self._context.close()
        if self._browser:
            await self._browser.close()
        if self._playwright:
            await self._playwright.stop()
        self._logger.info("Browser closed")

    def _get_session_path(self) -> str:
        return self._session_file

    def _session_exists(self) -> bool:
        return os.path.exists(self._session_file)
