from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel

from .stations import StationLookup


class SeatClass(StrEnum):
    AC_B = "AC_B"
    AC_S = "AC_S"
    SNIGDHA = "SNIGDHA"
    F_BERTH = "F_BERTH"
    F_SEAT = "F_SEAT"
    F_CHAIR = "F_CHAIR"
    S_CHAIR = "S_CHAIR"
    AC_CHAIR = "AC_CHAIR"
    SHOVAN = "SHOVAN"
    SHULOV = "SHULOV"


class TrainResult(BaseModel):
    train_id: str
    train_name: str
    departure_time: str
    arrival_time: str
    duration: str | None = None
    available_classes: list[dict]
    off_day: str | None = None

    def has_class(self, cls_name: str) -> bool:
        return any(c.get("class_name") == cls_name for c in self.available_classes)

    def get_availability(self, cls_name: str) -> int:
        for c in self.available_classes:
            if c.get("class_name") == cls_name:
                return c.get("available_seats", 0)
        return 0

    def get_fare(self, cls_name: str) -> float:
        for c in self.available_classes:
            if c.get("class_name") == cls_name:
                return float(c.get("fare", 0.0))
        return 0.0

    def is_available(self, cls_name: str, min_seats: int) -> bool:
        return self.get_availability(cls_name) >= min_seats


class SearchRequest(BaseModel):
    from_station: str
    from_station_id: str
    to_station: str
    to_station_id: str
    journey_date: date
    class_type: str | None = None


def build_search_request(
    from_station: str, to_station: str, journey_date: date, class_type: str | None = None
) -> SearchRequest:
    """Resolve station names to IDs. Raises StationNotFoundError for unknown stations."""
    lookup = StationLookup()
    origin = lookup.find_or_raise(from_station)
    destination = lookup.find_or_raise(to_station)
    if origin.id == destination.id:
        raise ValueError("Origin and destination must be different stations")
    return SearchRequest(
        from_station=origin.name_en,
        from_station_id=origin.id,
        to_station=destination.name_en,
        to_station_id=destination.id,
        journey_date=journey_date,
        class_type=class_type,
    )


class SearchResponse(BaseModel):
    trains: list[TrainResult]
    search_time: datetime
    total_found: int

    def available_trains(self, min_seats: int = 1) -> list[TrainResult]:
        return [
            t
            for t in self.trains
            if any(c.get("available_seats", 0) >= min_seats for c in t.available_classes)
        ]

    def sort_by_departure(self):
        self.trains.sort(key=lambda t: t.departure_time)

    def sort_by_availability(self):
        self.trains.sort(
            key=lambda t: sum(c.get("available_seats", 0) for c in t.available_classes),
            reverse=True,
        )


POPULAR_TRAINS = [
    {
        "name": "Subarna Express",
        "name_bn": "সুবর্ণ এক্সপ্রেস",
        "number": "701/702",
        "route": "Dhaka - Chattogram",
    },
    {
        "name": "Sonar Bangla Express",
        "name_bn": "সোনার বাংলা এক্সপ্রেস",
        "number": "787/788",
        "route": "Dhaka - Chattogram",
    },
    {
        "name": "Mohanagar Provati",
        "name_bn": "মহানগর প্রভাতী",
        "number": "703/704",
        "route": "Dhaka - Chattogram",
    },
    {
        "name": "Mohanagar Express",
        "name_bn": "মহানগর এক্সপ্রেস",
        "number": "721/722",
        "route": "Dhaka - Chattogram",
    },
    {
        "name": "Turna Express",
        "name_bn": "তূর্ণা এক্সপ্রেস",
        "number": "741/742",
        "route": "Dhaka - Chattogram",
    },
    {
        "name": "Chattala Express",
        "name_bn": "চট্টলা এক্সপ্রেস",
        "number": "801/802",
        "route": "Dhaka - Chattogram",
    },
    {
        "name": "Cox's Bazar Express",
        "name_bn": "কক্সবাজার এক্সপ্রেস",
        "number": "813/814",
        "route": "Dhaka - Cox's Bazar",
    },
    {
        "name": "Tourist Express",
        "name_bn": "পর্যটক এক্সপ্রেস",
        "number": "815/816",
        "route": "Dhaka - Cox's Bazar",
    },
    {
        "name": "Parabat Express",
        "name_bn": "পারাবত এক্সপ্রেস",
        "number": "709/710",
        "route": "Dhaka - Sylhet",
    },
    {
        "name": "Kalni Express",
        "name_bn": "কালনী এক্সপ্রেস",
        "number": "773/774",
        "route": "Dhaka - Sylhet",
    },
    {
        "name": "Upaban Express",
        "name_bn": "উপবন এক্সপ্রেস",
        "number": "739/740",
        "route": "Dhaka - Sylhet",
    },
    {
        "name": "Jayantika Express",
        "name_bn": "জয়ন্তিকা এক্সপ্রেস",
        "number": "717/718",
        "route": "Dhaka - Sylhet",
    },
    {
        "name": "Banalata Express",
        "name_bn": "বনলতা এক্সপ্রেস",
        "number": "791/792",
        "route": "Dhaka - Rajshahi",
    },
    {
        "name": "Silk City Express",
        "name_bn": "সিল্কসিটি এক্সপ্রেস",
        "number": "753/754",
        "route": "Dhaka - Rajshahi",
    },
    {
        "name": "Padma Express",
        "name_bn": "পদ্মা এক্সপ্রেস",
        "number": "759/760",
        "route": "Dhaka - Rajshahi",
    },
    {
        "name": "Dhumketu Express",
        "name_bn": "ধূমকেতু এক্সপ্রেস",
        "number": "769/770",
        "route": "Dhaka - Rajshahi",
    },
    {
        "name": "Sundarban Express",
        "name_bn": "সুন্দরবন এক্সপ্রেস",
        "number": "725/726",
        "route": "Dhaka - Khulna",
    },
    {
        "name": "Chitra Express",
        "name_bn": "চিত্রা এক্সপ্রেস",
        "number": "763/764",
        "route": "Dhaka - Khulna",
    },
    {
        "name": "Benapole Express",
        "name_bn": "বেনাপোল এক্সপ্রেস",
        "number": "795/796",
        "route": "Dhaka - Benapole",
    },
    {
        "name": "Ekota Express",
        "name_bn": "একতা এক্সপ্রেস",
        "number": "705/706",
        "route": "Dhaka - Panchagarh",
    },
    {
        "name": "Drutojan Express",
        "name_bn": "দ্রুতযান এক্সপ্রেস",
        "number": "757/758",
        "route": "Dhaka - Panchagarh",
    },
    {
        "name": "Panchagarh Express",
        "name_bn": "পঞ্চগড় এক্সপ্রেস",
        "number": "793/794",
        "route": "Dhaka - Panchagarh",
    },
    {
        "name": "Rangpur Express",
        "name_bn": "রংপুর এক্সপ্রেস",
        "number": "771/772",
        "route": "Dhaka - Rangpur",
    },
    {
        "name": "Kurigram Express",
        "name_bn": "কুড়িগ্রাম এক্সপ্রেস",
        "number": "797/798",
        "route": "Dhaka - Kurigram",
    },
    {
        "name": "Teesta Express",
        "name_bn": "তিস্তা এক্সপ্রেস",
        "number": "707/708",
        "route": "Dhaka - Dewanganj",
    },
    {
        "name": "Brahmaputra Express",
        "name_bn": "ব্রহ্মপুত্র এক্সপ্রেস",
        "number": "743/744",
        "route": "Dhaka - Dewanganj",
    },
    {
        "name": "Jamuna Express",
        "name_bn": "যমুনা এক্সপ্রেস",
        "number": "745/746",
        "route": "Dhaka - Tarakandi",
    },
    {
        "name": "Agnibeena Express",
        "name_bn": "অগ্নিবীণা এক্সপ্রেস",
        "number": "735/736",
        "route": "Dhaka - Tarakandi",
    },
]
