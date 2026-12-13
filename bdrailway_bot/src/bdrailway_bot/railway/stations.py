"""Station lookup across all 269 Bangladesh Railway stations."""

from __future__ import annotations

from dataclasses import dataclass

from bdrailway_bot.railway.timetable import (
    all_site_stations,
    display_station_name,
    normalize_station_name,
)
from bdrailway_bot.utils.exceptions import StationNotFoundError


@dataclass
class Station:
    id: str
    code: str
    name_en: str
    name_bn: str = ""
    site_name: str = ""

    def __post_init__(self) -> None:
        if not self.site_name:
            self.site_name = self.name_en

    def matches(self, query: str) -> bool:
        """Case-insensitive match against English name, site name, Bangla name, or code."""
        q = query.strip().lower()
        q_norm = normalize_station_name(query)
        return (
            q == self.name_en.lower()
            or q_norm == normalize_station_name(self.name_en)
            or q_norm == normalize_station_name(self.site_name)
            or (bool(self.name_bn) and q == self.name_bn)
            or q == self.code.lower()
            or (bool(q_norm) and q_norm in normalize_station_name(self.name_en))
        )


class StationLookup:
    """Manages station data with search capabilities across the full BR network."""

    def __init__(self) -> None:
        self._stations: list[Station] = []
        self._load_default_stations()

    def _load_default_stations(self) -> None:
        core = [
            Station("1", "DAC", "Dhaka", "ঢাকা", "Dhaka"),
            Station("2", "CTG", "Chattogram", "চট্টগ্রাম", "Chattogram"),
            Station("3", "KHL", "Khulna", "খুলনা", "Khulna"),
            Station("4", "RAJ", "Rajshahi", "রাজশাহী", "Rajshahi"),
            Station("5", "SYL", "Sylhet", "সিলেট", "Sylhet"),
            Station("6", "RNG", "Rangpur", "রংপুর", "Rangpur"),
            Station("7", "CML", "Cumilla", "কুমিল্লা", "Cumilla"),
            Station("8", "MYM", "Mymensingh", "ময়মনসিংহ", "Mymensingh"),
            Station("9", "JSR", "Jashore", "যশোর", "Jashore"),
            Station("10", "BRS", "Brahmanbaria", "ব্রাহ্মণবাড়িয়া", "Brahmanbaria"),
            Station("11", "COX", "Cox's Bazar", "কক্সবাজার", "Cox's Bazar"),
            Station("12", "TNL", "Tongi", "টঙ্গী", "Tongi"),
            Station("13", "NPR", "Narayanganj", "নারায়ণগঞ্জ", "Narayanganj"),
            Station("14", "GAZ", "Gazipur", "গাজীপুর", "Joydebpur"),
            Station("15", "KMT", "Kamalapur", "কমলাপুর", "Dhaka"),
            Station("16", "AKL", "Airport (Biman Bandar)", "বিমান বন্দর", "Biman_Bandar"),
            Station("17", "DIN", "Dinajpur", "দিনাজপুর", "Dinajpur"),
            Station("18", "BOG", "Bogura", "বগুড়া", "Bogura"),
            Station("19", "NTR", "Natore", "নাটোর", "Natore"),
            Station("20", "PAB", "Pabna", "পাবনা", "Pabna"),
            Station("21", "ISH", "Ishwardi", "ঈশ্বরদী", "Ishwardi"),
            Station("22", "NGA", "Noakhali", "নোয়াখালী", "Noakhali"),
            Station("23", "FEN", "Feni", "ফেনী", "Feni"),
            Station("24", "LAK", "Laksam", "লাকসাম", "Laksam"),
            Station("25", "SAN", "Santahar", "সান্তাহার", "Santahar"),
        ]
        known_norms = {normalize_station_name(s.name_en) for s in core} | {
            normalize_station_name(s.site_name) for s in core
        }
        used_codes = {s.code.upper() for s in core}

        next_id = len(core) + 1
        for site_station in all_site_stations():
            norm = normalize_station_name(site_station)
            if norm in known_norms:
                continue
            pretty = display_station_name(site_station)
            letters = "".join(ch for ch in pretty.upper() if ch.isalpha())
            base_code = (letters[:3] or f"S{next_id:02d}").ljust(3, "X")
            code = base_code
            suffix = 1
            while code in used_codes:
                code = f"{base_code[:2]}{suffix}"
                suffix += 1
            used_codes.add(code)
            known_norms.add(norm)
            core.append(Station(str(next_id), code, pretty, "", site_station))
            next_id += 1

        self._stations = core

    def find(self, query: str) -> Station | None:
        """Find a station by name, site identifier, code, or Bangla name."""
        q = query.strip().lower()
        if not q:
            return None
        q_norm = normalize_station_name(query)
        # Exact matches win so a short code like 'NGA' never collides with partial names.
        for station in self._stations:
            if q in (station.name_en.lower(), station.name_bn, station.code.lower()) or q_norm in (
                normalize_station_name(station.name_en),
                normalize_station_name(station.site_name),
            ):
                return station
        return next((s for s in self._stations if s.matches(q)), None)

    def find_or_raise(self, query: str) -> Station:
        """Find station or raise StationNotFoundError."""
        station = self.find(query)
        if station is None:
            raise StationNotFoundError(f"Station not found: {query}")
        return station

    def search(self, query: str) -> list[Station]:
        """Search stations matching partial query."""
        return [s for s in self._stations if s.matches(query)]

    def all_stations(self) -> list[Station]:
        return list(self._stations)

    def update_stations(self, stations: list[Station]) -> None:
        """Update station list (e.g., from live API data)."""
        self._stations = stations
