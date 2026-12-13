from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel, Field

from .seats import SeatSelection


class BookingStatus(StrEnum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"
    TIMEOUT = "TIMEOUT"
    DUPLICATE = "DUPLICATE"


class PassengerInfo(BaseModel):
    name: str
    nid: str
    phone: str
    age: int
    gender: str


class BookingRequest(BaseModel):
    journey_date: date
    from_station: str
    to_station: str
    train_id: str
    train_name: str
    class_name: str
    ticket_count: int = Field(default=1, ge=1, le=4)
    passengers: list[PassengerInfo]
    seat_selection: SeatSelection | None = None
    preferred_coach: str | None = None
    seat_preference: str | None = "ANY"
    seat_type: str | None = "ANY"
    preferred_seats: list[str] = []


class BookingSession(BaseModel):
    session_id: str
    booking_request: BookingRequest
    state: str
    created_at: datetime
    requires_captcha: bool = False
    requires_otp: bool = False
    requires_payment: bool = False
    payment_url: str | None = None


class BookingResult(BaseModel):
    success: bool = True
    booking_reference: str | None = None
    status: BookingStatus = BookingStatus.PENDING
    message: str = ""
    train_name: str | None = None
    journey_date: date | None = None
    seat_info: str | None = None
    fare: float | None = None
    timestamp: datetime = Field(default_factory=datetime.now)

    def __init__(self, **data):
        # Support aliases
        if "reference" in data and "booking_reference" not in data:
            data["booking_reference"] = data.pop("reference")
        if "pnr" in data and "booking_reference" not in data:
            data["booking_reference"] = data.pop("pnr")
        if "reason" in data and "message" not in data:
            data["message"] = data.pop("reason")
        if "status" in data:
            val = data["status"]
            if isinstance(val, str):
                try:
                    data["status"] = BookingStatus(val.upper())
                except ValueError:
                    data["status"] = BookingStatus[val.upper()]
        super().__init__(**data)

    @property
    def pnr(self) -> str | None:
        return self.booking_reference

    @property
    def reference(self) -> str | None:
        return self.booking_reference

    @property
    def reason(self) -> str:
        return self.message
