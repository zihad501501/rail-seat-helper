from datetime import timedelta

from bdrailway_bot.auth.credentials import CredentialManager
from bdrailway_bot.railway.client import RailwayProvider
from bdrailway_bot.utils.exceptions import AuthenticationError
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.time import now_bd


class RailwaySession:
    """Manages authentication session lifecycle."""

    def __init__(self, provider: RailwayProvider, credentials: CredentialManager):
        self.provider = provider
        self.credentials = credentials
        self._authenticated = False
        self._last_auth_time = None
        self._logger = get_logger("auth.session")

    async def login(self) -> None:
        if not self.credentials.has_credentials():
            raise AuthenticationError(
                "No saved password for this account. Run 'bdrail config set-password' first."
            )

        self._authenticated = await self.provider.authenticate(
            self.credentials.get_username(), self.credentials.get_password()
        )
        if not self._authenticated:
            raise AuthenticationError("The railway site rejected the login")
        self._last_auth_time = now_bd()
        self._logger.info("Successfully authenticated")

    def is_authenticated(self) -> bool:
        if not self._authenticated:
            return False
        return not self._is_session_expired()

    async def refresh(self) -> None:
        if self._is_session_expired():
            self._logger.info("Session expired, refreshing...")
            await self.login()

    async def ensure_authenticated(self) -> None:
        if not self.is_authenticated():
            await self.login()

    async def logout(self) -> None:
        self._authenticated = False
        self._last_auth_time = None
        self._logger.info("Logged out")

    def _is_session_expired(self) -> bool:
        if not self._last_auth_time:
            return True
        # Assume session expires after 30 minutes
        return (now_bd() - self._last_auth_time) > timedelta(minutes=30)
