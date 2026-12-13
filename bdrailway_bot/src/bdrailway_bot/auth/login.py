from bdrailway_bot.auth.session import RailwaySession
from bdrailway_bot.browser.browser_manager import BrowserManager
from bdrailway_bot.browser.selectors import LoginSelectors
from bdrailway_bot.utils.exceptions import AuthenticationError
from bdrailway_bot.utils.logging import get_logger

LOGIN_TIMEOUT_MS = 300_000


class LoginManager:
    """Orchestrates the login process across API and browser modes."""

    def __init__(self, session: RailwaySession, browser: BrowserManager | None = None):
        self.session = session
        self.browser = browser
        self._logger = get_logger("auth.login")

    async def login_api(self) -> bool:
        self._logger.info("Attempting API login")
        try:
            await self.session.login()
            return True
        except AuthenticationError as e:
            self._logger.error(f"API login failed: {str(e)}")
            return False

    async def login_browser(self) -> bool:
        if not self.browser:
            self._logger.error("Browser manager not provided for browser login")
            return False

        self._logger.info("Attempting Browser login")
        try:
            await self.browser.start()
            await self.browser.navigate("https://eticket.railway.gov.bd/login")

            username = self.session.credentials.get_username()
            password = self.session.credentials.get_password()

            await self.browser.fill(LoginSelectors.USERNAME_INPUT, username)
            await self.browser.fill(LoginSelectors.PASSWORD_INPUT, password)
            await self.browser.click(LoginSelectors.LOGIN_BUTTON)

            # The user may have to solve a CAPTCHA or enter an OTP in the window, so
            # only report success once the site shows a signed-in page.
            await self.browser.wait_for_selector(
                LoginSelectors.LOGGED_IN_INDICATOR, timeout=LOGIN_TIMEOUT_MS
            )
            await self.browser.save_session()
            self._logger.info("Browser login successful")
            return True
        except Exception as e:
            self._logger.error(f"Browser login failed: {str(e)}")
            return False

    async def login(self, prefer_api: bool = True) -> bool:
        """Try API first, fall back to browser."""
        if prefer_api:
            if await self.login_api():
                return True
            if not self.browser:
                return False
            self._logger.info("Falling back to browser login")
            return await self.login_browser()
        else:
            return await self.login_browser()
