from datetime import date
from typing import Protocol, runtime_checkable

from bdrailway_bot.utils.exceptions import LiveApiUnavailableError

from .availability import TrainAvailability
from .booking import BookingRequest, BookingResult, BookingSession
from .seats import Seat
from .stations import Station
from .trains import SearchRequest, SearchResponse, TrainResult


@runtime_checkable
class RailwayProvider(Protocol):
    """Protocol defining the railway service interface."""

    # True when results are made up locally and no real ticket can ever be issued.
    is_simulation: bool

    async def authenticate(self, username: str, password: str) -> bool: ...
    async def is_authenticated(self) -> bool: ...
    async def refresh_session(self) -> bool: ...
    async def logout(self) -> None: ...
    async def search_trains(self, request: SearchRequest) -> SearchResponse: ...
    async def get_availability(
        self, train: TrainResult, journey_date: date
    ) -> TrainAvailability: ...
    async def get_seats(
        self, train_id: str, class_name: str, journey_date: date, coach: str = "KA"
    ) -> list[Seat]: ...
    async def prepare_booking(self, request: BookingRequest) -> BookingSession: ...
    async def confirm_booking(self, session: BookingSession) -> BookingResult: ...
    async def check_booking_status(self, reference: str) -> BookingResult: ...
    async def get_stations(self) -> list[Station]: ...


class RailwayApiClient:
    """Live Bangladesh Railway client. NOT IMPLEMENTED.

    The site's endpoints and response formats have not been captured yet (see
    docs/API_DISCOVERY.md). Every call raises instead of guessing: a made-up
    result here would look like a real reservation or ticket.
    """

    BASE_URL = "https://eticket.railway.gov.bd"
    is_simulation = False

    @staticmethod
    def _unavailable() -> LiveApiUnavailableError:
        return LiveApiUnavailableError(
            "Live railway access is not implemented yet: the site's API still has to be "
            "documented (see docs/API_DISCOVERY.md). Use 'bdrail --mock ...' for a simulation, "
            "or book at https://eticket.railway.gov.bd"
        )

    async def authenticate(self, username: str, password: str) -> bool:
        raise self._unavailable()

    async def is_authenticated(self) -> bool:
        raise self._unavailable()

    async def refresh_session(self) -> bool:
        raise self._unavailable()

    async def logout(self) -> None:
        raise self._unavailable()

    async def search_trains(self, request: SearchRequest) -> SearchResponse:
        raise self._unavailable()

    async def get_availability(self, train: TrainResult, journey_date: date) -> TrainAvailability:
        raise self._unavailable()

    async def get_seats(
        self, train_id: str, class_name: str, journey_date: date, coach: str = "KA"
    ) -> list[Seat]:
        raise self._unavailable()

    async def prepare_booking(self, request: BookingRequest) -> BookingSession:
        raise self._unavailable()

    async def confirm_booking(self, session: BookingSession) -> BookingResult:
        raise self._unavailable()

    async def check_booking_status(self, reference: str) -> BookingResult:
        raise self._unavailable()

    async def get_stations(self) -> list[Station]:
        raise self._unavailable()
