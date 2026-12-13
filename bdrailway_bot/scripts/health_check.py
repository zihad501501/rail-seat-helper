"""Check that the project can run. Run from the project root."""

from __future__ import annotations

import os
import sys
from pathlib import Path


def check_python() -> str:
    return sys.version.split()[0]


def check_config() -> str:
    from bdrailway_bot.config.settings import load_config
    from bdrailway_bot.utils.time import now_bd

    config_path = Path("config/config.yaml")
    config = load_config(config_path, allow_past_journey=True)
    journey = config.journey
    note = (
        " (saved date in past; pick a new date before booking)"
        if journey.date < now_bd().date()
        else ""
    )
    return f"{journey.from_station} to {journey.to_station} on {journey.date}{note}"


def check_database() -> str:
    from dotenv import load_dotenv

    from bdrailway_bot.database.database import get_engine, init_db
    from bdrailway_bot.database.repository import BookingRepository

    load_dotenv(Path(".env"))
    engine = get_engine()
    init_db(engine)
    return f"{engine.url}, {len(BookingRepository(engine).get_all_bookings())} bookings"


def check_credential_store() -> str:
    import keyring

    keyring.get_password("bdrailway-bot", "health-check")
    return type(keyring.get_keyring()).__name__


def check_timetable() -> str:
    from bdrailway_bot.railway.timetable import all_site_stations, load_timetable

    data = load_timetable()
    return f"{len(data.get('trains', []))} trains, {len(all_site_stations())} stations"


def check_browsers() -> str:
    candidates = {
        "Chrome": [
            r"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
            r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe",
        ],
        "Edge": [
            r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
            r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
        ],
        "Brave": [
            r"%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe",
            r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\Application\brave.exe",
        ],
    }
    found = [
        name
        for name, paths in candidates.items()
        if any(Path(os.path.expandvars(p)).exists() for p in paths)
    ]
    return ", ".join(found) if found else "Playwright Chromium"


def main() -> int:
    healthy = True
    for name, check in [
        ("Python", check_python),
        ("Config", check_config),
        ("Timetable", check_timetable),
        ("Database", check_database),
        ("Credential store", check_credential_store),
        ("Browsers", check_browsers),
    ]:
        try:
            print(f"[ok]   {name}: {check()}")
        except Exception as e:
            healthy = False
            print(f"[FAIL] {name}: {e}")
    print("Health check passed." if healthy else "Health check failed.")
    return 0 if healthy else 1


if __name__ == "__main__":
    sys.exit(main())
