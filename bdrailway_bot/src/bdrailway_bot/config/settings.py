"""Settings loader."""

import copy
from datetime import date
from pathlib import Path

import yaml
from cryptography.fernet import InvalidToken
from pydantic import ValidationError

from bdrailway_bot.config.models import AppConfig, PassengerProfile
from bdrailway_bot.security.secrets import SecretManager
from bdrailway_bot.utils.exceptions import ConfigurationError
from bdrailway_bot.utils.time import now_bd

DEFAULT_CONFIG_PATH = Path("config/config.yaml")
DEFAULT_PREFERENCES_PATH = Path("config/preferences.yaml")

_ENCRYPTED_PREFIX = "enc:"
_ENCRYPTED_FIELDS = ("nid", "phone")


def default_config_data() -> dict:
    """Complete config used when no file exists, and to fill in missing sections."""
    return AppConfig(
        account={"username": ""},
        journey={
            "from_station": "Dhaka",
            "to_station": "Chattogram",
            "date": now_bd().date(),
            "passengers": {"count": 1},
        },
        preferences={"classes": ["SNIGDHA", "S_CHAIR"]},
    ).model_dump(mode="json")


def _merge(base: dict, override: dict) -> dict:
    merged = copy.deepcopy(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def _read_yaml(path: Path) -> dict:
    """Read a YAML mapping, falling back to its .example.yaml sibling."""
    if not path.exists():
        path = path.with_suffix(".example.yaml")
        if not path.exists():
            return {}
    with open(path, encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    if not isinstance(data, dict):
        raise ConfigurationError(f"{path} must contain a YAML mapping")
    return data


def write_yaml(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        yaml.safe_dump(data, f, default_flow_style=False, sort_keys=False, allow_unicode=True)


def load_config_data(config_path: Path = DEFAULT_CONFIG_PATH) -> dict:
    """Unvalidated config with every section present, for display and editing."""
    data = _merge(default_config_data(), _read_yaml(config_path))
    journey_date = data["journey"]["date"]
    if isinstance(journey_date, date):  # an unquoted YAML date
        data["journey"]["date"] = journey_date.isoformat()
    return data


def parse_config(data: dict, allow_past_journey: bool = False) -> AppConfig:
    """Validate config data, raising ConfigurationError with a readable message."""
    try:
        return AppConfig.model_validate(data, context={"allow_past_journey": allow_past_journey})
    except ValidationError as e:
        problems = []
        for err in e.errors():
            where = ".".join(str(part) for part in err["loc"])
            problems.append(f"{where}: {err['msg'].removeprefix('Value error, ')}")
        raise ConfigurationError("; ".join(problems)) from e


def load_config(
    config_path: Path = DEFAULT_CONFIG_PATH, allow_past_journey: bool = False
) -> AppConfig:
    """Loads YAML, validates with Pydantic."""
    if not config_path.exists():
        raise FileNotFoundError(f"Configuration file not found: {config_path}")
    return parse_config(load_config_data(config_path), allow_past_journey)


def load_passenger_data(
    preferences_path: Path = DEFAULT_PREFERENCES_PATH, secrets: SecretManager | None = None
) -> list[dict]:
    """Passenger profiles with NID and phone decrypted. Blank template rows are skipped."""
    passengers = []
    for row in _read_yaml(preferences_path).get("passengers") or []:
        if not (row.get("name") or row.get("nid")):
            continue
        row = dict(row)
        for field in _ENCRYPTED_FIELDS:
            value = str(row.get(field) or "")
            if value.startswith(_ENCRYPTED_PREFIX):
                secrets = secrets or SecretManager()
                try:
                    value = secrets.decrypt(value.removeprefix(_ENCRYPTED_PREFIX))
                except InvalidToken as e:
                    raise ConfigurationError(
                        f"Cannot decrypt saved passengers in {preferences_path}: "
                        "the encryption key has changed"
                    ) from e
            row[field] = value
        passengers.append(row)
    return passengers


def save_passenger_data(
    passengers: list[dict],
    preferences_path: Path = DEFAULT_PREFERENCES_PATH,
    secrets: SecretManager | None = None,
) -> None:
    """Write passenger profiles, encrypting NID and phone."""
    if passengers:
        secrets = secrets or SecretManager()
    rows = []
    for passenger in passengers:
        row = dict(passenger)
        for field in _ENCRYPTED_FIELDS:
            row[field] = _ENCRYPTED_PREFIX + secrets.encrypt(str(row.get(field) or ""))
        rows.append(row)
    write_yaml(preferences_path, {**_read_yaml(preferences_path), "passengers": rows})


def load_passengers(
    preferences_path: Path = DEFAULT_PREFERENCES_PATH,
) -> list[PassengerProfile]:
    """Loads passenger profiles."""
    return [PassengerProfile(**p) for p in load_passenger_data(preferences_path)]
