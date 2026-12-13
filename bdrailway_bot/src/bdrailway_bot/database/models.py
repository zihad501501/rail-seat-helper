"""SQLModel database models."""

from datetime import UTC, date, datetime

from sqlmodel import Field, SQLModel


def _utc_now() -> datetime:
    return datetime.now(UTC)


class AccountRecord(SQLModel, table=True):
    __tablename__ = "accounts"
    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(unique=True, index=True)
    created_at: datetime = Field(default_factory=_utc_now)
    last_login: datetime | None = None


class PassengerRecord(SQLModel, table=True):
    __tablename__ = "passenger_profiles"
    id: int | None = Field(default=None, primary_key=True)
    name: str
    nid_encrypted: str
    phone_encrypted: str
    age: int
    gender: str


class JourneyRecord(SQLModel, table=True):
    __tablename__ = "journeys"
    id: int | None = Field(default=None, primary_key=True)
    origin: str
    destination: str
    journey_date: date
    created_at: datetime = Field(default_factory=_utc_now)


class BookingAttemptRecord(SQLModel, table=True):
    __tablename__ = "booking_attempts"
    id: int | None = Field(default=None, primary_key=True)
    journey_id: int = Field(foreign_key="journeys.id")
    train_id: str
    state: str
    created_at: datetime = Field(default_factory=_utc_now)
    updated_at: datetime = Field(default_factory=_utc_now)


class BookingRecord(SQLModel, table=True):
    __tablename__ = "bookings"
    id: int | None = Field(default=None, primary_key=True)
    booking_reference: str | None = Field(default=None, unique=True, index=True)
    journey_id: int = Field(foreign_key="journeys.id")
    train_name: str
    seat_info: str
    status: str
    created_at: datetime = Field(default_factory=_utc_now)
