from bdrailway_bot.security.secrets import SecretManager
from bdrailway_bot.utils.logging import get_logger


class CredentialManager:
    """Railway account credentials. The password lives in the OS credential store."""

    def __init__(self, secret_manager: SecretManager, username: str = ""):
        self.secrets = secret_manager
        self._username = username.strip()
        self._logger = get_logger("auth.credentials")

    def get_username(self) -> str:
        return self._username

    def get_password(self) -> str:
        if not self._username:
            return ""
        return self.secrets.get_password(self._username) or ""

    def store_credentials(self, username: str, password: str):
        self._username = username.strip()
        self.secrets.store_password(self._username, password)
        self._logger.info("Credentials stored securely")

    def has_credentials(self) -> bool:
        return bool(self.get_username() and self.get_password())

    def clear_credentials(self):
        self.secrets.delete_password(self._username)
        self._logger.info("Credentials cleared")
