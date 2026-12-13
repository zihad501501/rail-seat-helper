import asyncio
import uuid
from datetime import date
from enum import StrEnum

from bdrailway_bot.utils.exceptions import (
    AuthenticationError,
    AvailabilityError,
    CaptchaRequiredError,
    OTPRequiredError,
    PaymentAuthRequiredError,
    RateLimitedError,
)
from bdrailway_bot.utils.time import now_bd

from .availability import SeatAvailability, TrainAvailability
from .booking import BookingRequest, BookingResult, BookingSession, BookingStatus
from .client import RailwayProvider
from .seats import Seat, SeatSelection
from .stations import Station, StationLookup
from .trains import POPULAR_TRAINS, SearchRequest, SearchResponse, SeatClass, TrainResult


class MockScenario(StrEnum):
    AVAILABLE = "AVAILABLE"
    SOLD_OUT = "SOLD_OUT"
    NO_SEATS = "SOLD_OUT"
    CAPTCHA_REQUIRED = "CAPTCHA_REQUIRED"
    OTP_REQUIRED = "OTP_REQUIRED"
    PAYMENT_REQUIRED = "PAYMENT_REQUIRED"
    SUCCESS = "SUCCESS"
    TIMEOUT = "TIMEOUT"
    RATE_LIMITED = "RATE_LIMITED"
    SESSION_EXPIRED = "SESSION_EXPIRED"


# Invented fares, for simulation only.
MOCK_FARES = {
    SeatClass.AC_B.value: 1500.0,
    SeatClass.AC_S.value: 1200.0,
    SeatClass.SNIGDHA.value: 1000.0,
    SeatClass.F_BERTH.value: 900.0,
    SeatClass.F_CHAIR.value: 700.0,
    SeatClass.F_SEAT.value: 650.0,
    SeatClass.S_CHAIR.value: 450.0,
    SeatClass.SHOVAN.value: 350.0,
    SeatClass.SHULOV.value: 200.0,
}
BERTH_CLASSES = {SeatClass.AC_B.value, SeatClass.F_BERTH.value}

# Stations served by the Dhaka - Chattogram trains.
_CHATTOGRAM_LINE = {
    "Dhaka",
    "Kamalapur",
    "Airport (Biman Bandar)",
    "Tongi",
    "Brahmanbaria",
    "Cumilla",
    "Laksam",
    "Feni",
    "Chattogram",
}


def _trains_on_route(origin: str, destination: str) -> list[dict]:
    route = {origin, destination}
    direct = [t for t in POPULAR_TRAINS if set(t["route"].split(" - ")) == route]
    if not direct and route <= _CHATTOGRAM_LINE:
        return [t for t in POPULAR_TRAINS if t["route"] == "Dhaka - Chattogram"]
    if not direct:
        from .timetable import trains_between

        return [
            {"name": t.name.title(), "number": t.number, "route": f"{origin} - {destination}"}
            for t in trains_between(origin, destination)
        ]
    return direct


def _clock(minutes: int) -> str:
    return f"{minutes // 60 % 24:02d}:{minutes % 60:02d}"


class MockRailwayClient(RailwayProvider):
    """Simulated railway. All trains, seats, fares and references are invented."""

    is_simulation = True

    def __init__(self):
        self._scenario = MockScenario.AVAILABLE
        self._authenticated = False

    @property
    def scenario(self) -> MockScenario:
        return self._scenario

    @scenario.setter
    def scenario(self, value: MockScenario):
        if isinstance(value, str):
            try:
                self._scenario = MockScenario(value)
            except ValueError:
                self._scenario = getattr(MockScenario, value, MockScenario.AVAILABLE)
        else:
            self._scenario = value

    def set_scenario(self, scenario: MockScenario):
        self.scenario = scenario

    async def _simulate_delay(self):
        await asyncio.sleep(0.05)

    async def authenticate(self, username: str, password: str) -> bool:
        await self._simulate_delay()
        if self._scenario == MockScenario.SESSION_EXPIRED:
            raise AuthenticationError("Session expired")
        self._authenticated = True
        return True

    async def is_authenticated(self) -> bool:
        if self._scenario == MockScenario.SESSION_EXPIRED:
            return False
        return self._authenticated

    async def refresh_session(self) -> bool:
        await self._simulate_delay()
        if self._scenario == MockScenario.SESSION_EXPIRED:
            raise AuthenticationError("Session expired")
        self._authenticated = True
        return True

    async def logout(self) -> None:
        self._authenticated = False

    async def search_trains(self, request: SearchRequest) -> SearchResponse:
        await self._simulate_delay()
        if self._scenario == MockScenario.RATE_LIMITED:
            raise RateLimitedError("Rate limited: maximum attempts reached")

        seats_available = (
            0 if self._scenario in (MockScenario.SOLD_OUT, MockScenario.NO_SEATS) else 50
        )

        trains = []
        for i, info in enumerate(_trains_on_route(request.from_station, request.to_station)):
            departure = 7 * 60 + i * 135
            trains.append(
                TrainResult(
                    train_id=info["number"].split("/")[0],
                    train_name=info["name"],
                    departure_time=_clock(departure),
                    arrival_time=_clock(departure + 330),
                    available_classes=[
                        {"class_name": name, "available_seats": seats_available, "fare": fare}
                        for name, fare in MOCK_FARES.items()
                        if request.class_type in (None, name)
                    ],
                )
            )
        return SearchResponse(trains=trains, search_time=now_bd(), total_found=len(trains))

    async def get_availability(self, train: TrainResult, journey_date: date) -> TrainAvailability:
        await self._simulate_delay()
        seats_available = 0 if self._scenario == MockScenario.SOLD_OUT else 20
        classes = [
            SeatAvailability(
                class_name=name,
                total_seats=50,
                available_seats=seats_available,
                fare=fare,
                is_available=seats_available > 0,
            )
            for name, fare in MOCK_FARES.items()
        ]
        return TrainAvailability(
            train_id=train.train_id,
            train_name=train.train_name,
            journey_date=journey_date,
            classes=classes,
        )

    async def get_seats(
        self, train_id: str, class_name: str, journey_date: date, coach: str = "KA"
    ) -> list[Seat]:
        await self._simulate_delay()
        coach_code = (coach or "KA").upper().strip()
        class_name = class_name.upper().strip()
        fare = MOCK_FARES.get(class_name, MOCK_FARES[SeatClass.S_CHAIR.value])

        # 10 rows of 4 seats = 40 seats (A & D: Window, B & C: Aisle)
        seats: list[Seat] = []
        is_sold_out = self._scenario == MockScenario.SOLD_OUT

        # Realistic booked seats (KA-12 and KA-13 kept unbooked for compatibility)
        booked_set = {1, 3, 5, 8, 10, 15, 17, 20, 22, 24, 27, 29, 31, 35, 38}

        for row in range(1, 11):
            for col_idx, col in enumerate(["A", "B", "C", "D"]):
                num = (row - 1) * 4 + col_idx + 1
                seat_num = f"{coach_code}-{num:02d}"
                seat_type = "WINDOW" if col in ("A", "D") else "AISLE"
                if class_name in BERTH_CLASSES:
                    seat_type = "LOWER_BERTH" if col in ("A", "C") else "UPPER_BERTH"

                is_avail = not is_sold_out and (num not in booked_set)

                seats.append(
                    Seat(
                        seat_id=f"{coach_code}_{num}",
                        seat_number=seat_num,
                        coach=coach_code,
                        class_name=class_name,
                        is_available=is_avail,
                        fare=fare,
                        seat_type=seat_type,
                        row=row,
                        column=col,
                    )
                )
        return seats

    async def prepare_booking(self, request: BookingRequest) -> BookingSession:
        await self._simulate_delay()
        if self._scenario == MockScenario.CAPTCHA_REQUIRED:
            raise CaptchaRequiredError("Captcha required for booking")
        selection = await self._allocate_seats(request)
        return BookingSession(
            session_id=f"MOCK_SESSION_{uuid.uuid4().hex[:8].upper()}",
            booking_request=request.model_copy(update={"seat_selection": selection}),
            state="PENDING",
            requires_payment=True,
            created_at=now_bd(),
        )

    async def _allocate_seats(self, request: BookingRequest) -> SeatSelection:
        """Take the requested seats that are free, then fill up from the preferred coach."""
        wanted = [s.strip().upper() for s in request.preferred_seats if s.strip()]
        coaches = list(dict.fromkeys(s.rpartition("-")[0] for s in wanted if "-" in s))
        main_coach = (request.preferred_coach or (coaches[0] if coaches else "KA")).upper().strip()
        if main_coach not in coaches:
            coaches.append(main_coach)

        free: dict[str, Seat] = {}
        for coach in coaches:
            for seat in await self.get_seats(
                request.train_id, request.class_name, request.journey_date, coach
            ):
                if seat.is_available:
                    free[seat.seat_number] = seat

        chosen = [free[s] for s in dict.fromkeys(wanted) if s in free][: request.ticket_count]
        wishes = {w.upper() for w in (request.seat_type, request.seat_preference) if w} - {"ANY"}
        rest = [s for s in free.values() if s.coach == main_coach and s not in chosen]
        rest.sort(key=lambda s: s.seat_type not in wishes)  # stable: matching seats first
        chosen += rest[: request.ticket_count - len(chosen)]
        if len(chosen) < request.ticket_count:
            raise AvailabilityError(
                f"No available seats found: coach {main_coach} cannot seat {request.ticket_count}"
            )
        return SeatSelection(
            seats=chosen,
            total_fare=sum(s.fare for s in chosen),
            class_name=request.class_name,
            coach=main_coach,
        )

    async def confirm_booking(self, session: BookingSession) -> BookingResult:
        await self._simulate_delay()
        if self._scenario == MockScenario.OTP_REQUIRED:
            raise OTPRequiredError("OTP verification required")
        if self._scenario == MockScenario.PAYMENT_REQUIRED:
            raise PaymentAuthRequiredError("Payment required to confirm")
        if self._scenario == MockScenario.TIMEOUT:
            return BookingResult(
                success=False,
                booking_reference=None,
                status=BookingStatus.TIMEOUT,
                message="Timeout",
                timestamp=now_bd(),
            )

        ref = f"MOCK_{uuid.uuid4().hex[:8].upper()}"
        req = session.booking_request
        return BookingResult(
            success=True,
            booking_reference=ref,
            status=BookingStatus.CONFIRMED,
            message="Simulated booking: no real ticket was issued",
            train_name=req.train_name,
            journey_date=req.journey_date,
            seat_info=", ".join(s.seat_number for s in req.seat_selection.seats),
            fare=req.seat_selection.total_fare,
            timestamp=now_bd(),
        )

    async def check_booking_status(self, reference: str) -> BookingResult:
        await self._simulate_delay()
        return BookingResult(
            success=True,
            booking_reference=reference,
            status=BookingStatus.CONFIRMED,
            message="Confirmed",
            timestamp=now_bd(),
        )

    async def get_stations(self) -> list[Station]:
        await self._simulate_delay()
        lookup = StationLookup()
        return lookup.all_stations()
