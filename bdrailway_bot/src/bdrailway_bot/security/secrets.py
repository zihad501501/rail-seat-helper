"""Secrets management."""

import contextlib
import os

import keyring
import keyring.errors
from cryptography.fernet import Fernet

SERVICE_NAME = "bdrailway-bot"


class SecretManager:
    def __init__(self, encryption_key: str | None = None):
        if encryption_key:
            self._key = encryption_key.encode()
        else:
            self._key = self._get_or_create_key()
        self._fernet = Fernet(self._key)

    def _get_or_create_key(self) -> bytes:
        """Tries env var, then generates and stores in keyring."""
        env_key = os.getenv("ENCRYPTION_KEY")
        if env_key:
            return env_key.encode()

        stored_key = keyring.get_password(SERVICE_NAME, "ENCRYPTION_KEY")
        if stored_key:
            return stored_key.encode()

        new_key = Fernet.generate_key()
        keyring.set_password(SERVICE_NAME, "ENCRYPTION_KEY", new_key.decode())
        return new_key

    def encrypt(self, plaintext: str) -> str:
        """Returns base64 Fernet token."""
        return self._fernet.encrypt(plaintext.encode()).decode()

    def decrypt(self, ciphertext: str) -> str:
        """Decrypts base64 Fernet token."""
        return self._fernet.decrypt(ciphertext.encode()).decode()

    def store_credential(self, key: str, value: str):
        """Stores in OS keyring."""
        keyring.set_password(SERVICE_NAME, key, value)

    def get_credential(self, key: str) -> str | None:
        """Retrieves from OS keyring."""
        return keyring.get_password(SERVICE_NAME, key)

    def delete_credential(self, key: str):
        """Removes from keyring."""
        with contextlib.suppress(keyring.errors.PasswordDeleteError):
            keyring.delete_password(SERVICE_NAME, key)

    def store_password(self, username: str, password: str):
        """Convenience for railway password."""
        self.store_credential(f"railway_{username}", password)

    def get_password(self, username: str) -> str | None:
        """Convenience retrieval."""
        return self.get_credential(f"railway_{username}")

    def delete_password(self, username: str):
        """Removes the stored railway password."""
        self.delete_credential(f"railway_{username}")
