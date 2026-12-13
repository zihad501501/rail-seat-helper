"""Repository pattern for DB operations."""

from datetime import UTC, date, datetime, timedelta

from sqlalchemy.engine import Engine
from sqlmodel import Session, func, select

from bdrailway_bot.database.models import (
    BookingAttemptRecord,
    BookingRecord,
    JourneyRecord,
    PassengerRecord,
)


class BookingRepository:
    def __init__(self, engine: Engine):
        self.engine = engine

    def save_journey(self, origin: str, destination: str, date: date) -> JourneyRecord:
        with Session(self.engine) as session:
            journey = JourneyRecord(origin=origin, destination=destination, journey_date=date)
            session.add(journey)
            session.commit()
            session.refresh(journey)
            return journey

    def save_booking_attempt(
        self, journey_id: int, train_id: str, state: str
    ) -> BookingAttemptRecord:
        with Session(self.engine) as session:
            attempt = BookingAttemptRecord(journey_id=journey_id, train_id=train_id, state=state)
            session.add(attempt)
            session.commit()
            session.refresh(attempt)
            return attempt

    def update_booking_attempt(self, attempt_id: int, state: str):
        with Session(self.engine) as session:
            attempt = session.get(BookingAttemptRecord, attempt_id)
            if attempt:
                attempt.state = state
                attempt.updated_at = datetime.now(tz=UTC)
                session.commit()

    def save_booking(
        self, reference: str, journey_id: int, train_name: str, seat_info: str, status: str
    ) -> BookingRecord:
        with Session(self.engine) as session:
            existing = session.exec(
                select(BookingRecord).where(BookingRecord.booking_reference == reference)
            ).first()
            if existing:
                existing.journey_id = journey_id
                existing.train_name = train_name
                existing.seat_info = seat_info
                existing.status = status
                session.commit()
                session.refresh(existing)
                return existing

            booking = BookingRecord(
                booking_reference=reference,
                journey_id=journey_id,
                train_name=train_name,
                seat_info=seat_info,
                status=status,
            )
            session.add(booking)
            session.commit()
            session.refresh(booking)
            return booking

    def get_booking_by_reference(self, reference: str) -> BookingRecord | None:
        with Session(self.engine) as session:
            statement = select(BookingRecord).where(BookingRecord.booking_reference == reference)
            return session.exec(statement).first()

    def has_existing_booking(
        self, origin: str, destination: str, date: date, train_name: str
    ) -> bool:
        """Duplicate check."""
        with Session(self.engine) as session:
            statement = (
                select(BookingRecord)
                .join(JourneyRecord)
                .where(
                    JourneyRecord.origin == origin,
                    JourneyRecord.destination == destination,
                    JourneyRecord.journey_date == date,
                    BookingRecord.train_name == train_name,
                    func.lower(BookingRecord.status).in_(("success", "confirmed")),
                )
            )
            result = session.exec(statement).first()
            return result is not None

    def get_recent_attempts(self, journey_id: int, minutes: int = 30) -> list[BookingAttemptRecord]:
        time_threshold = datetime.now(tz=UTC) - timedelta(minutes=minutes)
        with Session(self.engine) as session:
            statement = select(BookingAttemptRecord).where(
                BookingAttemptRecord.journey_id == journey_id,
                BookingAttemptRecord.created_at >= time_threshold,
            )
            return list(session.exec(statement).all())

    def get_all_bookings(self) -> list[BookingRecord]:
        with Session(self.engine) as session:
            return list(session.exec(select(BookingRecord)).all())

    def get_bookings_with_journeys(self) -> list[tuple[BookingRecord, JourneyRecord]]:
        """Every booking with its journey, newest first."""
        with Session(self.engine) as session:
            statement = (
                select(BookingRecord, JourneyRecord)
                .join(JourneyRecord)
                .order_by(BookingRecord.id.desc())
            )
            return [(b, j) for b, j in session.exec(statement).all()]

    def save_passenger(
        self, name: str, nid_enc: str, phone_enc: str, age: int, gender: str
    ) -> PassengerRecord:
        with Session(self.engine) as session:
            passenger = PassengerRecord(
                name=name, nid_encrypted=nid_enc, phone_encrypted=phone_enc, age=age, gender=gender
            )
            session.add(passenger)
            session.commit()
            session.refresh(passenger)
            return passenger

    def get_passengers(self) -> list[PassengerRecord]:
        with Session(self.engine) as session:
            return list(session.exec(select(PassengerRecord)).all())
