from enum import StrEnum

from bdrailway_bot.auth.credentials import CredentialManager
from bdrailway_bot.automation.checkpoints import CheckpointHandler, CheckpointType
from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.config.models import (
    AppConfig,
    HumanCheckpointConfig,
    PassengerProfile,
    SelectionConfig,
)
from bdrailway_bot.database.repository import BookingRepository
from bdrailway_bot.railway.booking import (
    BookingRequest,
    BookingResult,
    BookingSession,
    BookingStatus,
    PassengerInfo,
)
from bdrailway_bot.railway.client import RailwayProvider
from bdrailway_bot.railway.trains import SearchRequest, TrainResult, build_search_request
from bdrailway_bot.utils.exceptions import (
    AuthenticationError,
    AvailabilityError,
    BookingError,
    DuplicateBookingError,
)
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.time import now_bd


class BookingState(StrEnum):
    START = "start"
    AUTHENTICATING = "authenticating"
    SEARCHING = "searching"
    TRAIN_FOUND = "train_found"
    SELECTING = "selecting"
    PASSENGER_DETAILS = "passenger_details"
    CAPTCHA = "captcha"
    OTP = "otp"
    PAYMENT = "payment"
    CONFIRMING = "confirming"
    SUCCESS = "success"
    FAILED = "failed"


class BookingWorkflow:
    """Manages the end-to-end booking workflow as a state machine.

    `run` stops in the PAYMENT state with a PENDING result when the user has not confirmed
    payment. Call `complete_payment` once they have. A booking is only ever recorded there.
    """

    def __init__(
        self,
        provider: RailwayProvider | None = None,
        repository: BookingRepository | None = None,
        checkpoint_handler: CheckpointHandler | None = None,
        config: AppConfig | None = None,
        passengers: list[PassengerProfile] | None = None,
        client: RailwayProvider | None = None,
        interactive: bool = True,
        credentials: CredentialManager | None = None,
    ):
        self.provider = provider or client
        if self.provider is None:
            raise ValueError("BookingWorkflow needs a railway provider")
        self.repository = repository
        self.config = config
        self.passengers = passengers or []
        self.credentials = credentials
        self.checkpoint = checkpoint_handler or CheckpointHandler(
            config.human_checkpoint if config else HumanCheckpointConfig(),
            interactive=interactive,
        )

        self._state = BookingState.START
        self._request: SearchRequest | None = None
        self._booking_session: BookingSession | None = None
        self._selected_train: TrainResult | None = None
        self._selected_class: str | None = None
        self._logger = get_logger("automation.workflow")

    @property
    def state(self) -> BookingState:
        return self._state

    @property
    def session(self) -> BookingSession | None:
        """The held reservation, available once payment is due."""
        return self._booking_session

    @property
    def ticket_count(self) -> int:
        return self.config.journey.passengers.count if self.config else 1

    async def run(self, search_request: SearchRequest | None = None) -> BookingResult:
        """Execute the booking workflow up to payment, and confirm if payment is done."""
        try:
            self._request = search_request or self._request_from_config()

            self._transition(BookingState.AUTHENTICATING)
            await self._authenticate()

            self._transition(BookingState.SEARCHING)
            await self._search()
            self._transition(BookingState.TRAIN_FOUND)

            self._transition(BookingState.SELECTING)
            self._check_duplicate()

            self._transition(BookingState.PASSENGER_DETAILS)
            booking_request = self._build_booking_request()

            # CAPTCHA and OTP are raised by the provider as HumanActionRequired errors.
            self._booking_session = await self.provider.prepare_booking(booking_request)
            self._warn_about_changed_seats()

            self._transition(BookingState.PAYMENT)
            if not await self.checkpoint.handle_checkpoint(
                CheckpointType.PAYMENT, context=self.payment_details()
            ):
                return self._pending_result()
        except Exception as e:
            return self._fail(e)

        return await self.complete_payment()

    async def complete_payment(self) -> BookingResult:
        """Confirm the held reservation after the user has paid, and record it."""
        if self._state != BookingState.PAYMENT:
            raise BookingError("No reservation is waiting for payment")
        self._transition(BookingState.CONFIRMING)
        try:
            result = await self.provider.confirm_booking(self._booking_session)
        except Exception as e:
            return self._fail(e)

        if not result.success:
            self._transition(BookingState.FAILED)
            return result
        self._transition(BookingState.SUCCESS)
        self._record_booking(result)
        return result

    def payment_details(self) -> dict:
        """What the user is paying for."""
        request = self._booking_session.booking_request
        selection = request.seat_selection
        return {
            "is_simulation": self.provider.is_simulation,
            "session_id": self._booking_session.session_id,
            "payment_url": self._booking_session.payment_url,
            "from_station": request.from_station,
            "to_station": request.to_station,
            "journey_date": request.journey_date.isoformat(),
            "train_name": request.train_name,
            "class_name": request.class_name,
            "passengers_count": request.ticket_count,
            "seat_info": self._seat_info(),
            "fare": selection.total_fare if selection else None,
        }

    def _request_from_config(self) -> SearchRequest:
        if not self.config:
            raise ValueError("SearchRequest or valid JourneyConfig is required")
        journey = self.config.journey
        return build_search_request(journey.from_station, journey.to_station, journey.date)

    async def _authenticate(self):
        if await self.provider.is_authenticated():
            return
        if self.provider.is_simulation:
            username, password = "simulation", "simulation"
        elif self.credentials and self.credentials.has_credentials():
            username = self.credentials.get_username()
            password = self.credentials.get_password()
        else:
            raise AuthenticationError(
                "No saved railway password. Run 'bdrail config set-password' first."
            )
        if not await self.provider.authenticate(username, password):
            raise AuthenticationError("The railway site rejected the login")

    async def _search(self):
        selection = self.config.selection if self.config else SelectionConfig()
        selection = selection.model_copy(
            update={"minimum_seats": max(selection.minimum_seats, self.ticket_count)}
        )
        if self._request.class_type:
            classes = [self._request.class_type]
        else:
            classes = self.config.preferences.classes if self.config else []
        trains = self.config.preferences.preferred_trains if self.config else []
        selector = TrainSelector(selection, classes, trains)

        response = await self.provider.search_trains(self._request)
        train = selector.select_best(selector.find_matches(response))
        if train is None:
            raise AvailabilityError(self._no_match_message(response.trains, selector))
        self._selected_train = train
        self._selected_class = selector.best_class(train)

    def _no_match_message(self, found: list[TrainResult], selector: TrainSelector) -> str:
        route = f"{self._request.from_station} to {self._request.to_station}"
        if not found:
            return (
                f"No available seats found: no trains run from {route} "
                f"on {self._request.journey_date}"
            )
        wanted = [f"{selector.config.minimum_seats} seat(s)"]
        if selector.preferred_classes:
            wanted.append(f"class {' or '.join(selector.preferred_classes)}")
        if selector.preferred_trains and not selector.config.allow_any_train:
            wanted.append(f"train {' or '.join(selector.preferred_trains)}")
        if window := selector.config.preferred_departure_window:
            wanted.append(f"departing {window.start:%H:%M}-{window.end:%H:%M}")
        if selector.config.max_price is not None:
            wanted.append(f"fare up to {selector.config.max_price:g}")
        return f"No available seats found from {route} matching: {', '.join(wanted)}"

    def _build_booking_request(self) -> BookingRequest:
        options = {}
        if self.config:
            selection, preferences = self.config.selection, self.config.preferences
            options = {
                "preferred_coach": selection.preferred_coach,
                "seat_preference": selection.seat_preference,
                "seat_type": selection.seat_type,
                "preferred_seats": preferences.preferred_seats,
            }
        return BookingRequest(
            journey_date=self._request.journey_date,
            from_station=self._request.from_station,
            to_station=self._request.to_station,
            train_id=self._selected_train.train_id,
            train_name=self._selected_train.train_name,
            class_name=self._selected_class,
            ticket_count=self.ticket_count,
            passengers=[
                PassengerInfo(**p.model_dump()) for p in self.passengers[: self.ticket_count]
            ],
            **options,
        )

    def _seat_info(self) -> str:
        selection = self._booking_session.booking_request.seat_selection
        return ", ".join(s.seat_number for s in selection.seats) if selection else ""

    def _warn_about_changed_seats(self):
        request = self._booking_session.booking_request
        if not request.seat_selection:
            return
        got = {s.seat_number for s in request.seat_selection.seats}
        missing = [s for s in request.preferred_seats if s.strip().upper() not in got]
        if missing and len(request.preferred_seats) <= request.ticket_count:
            self._logger.warning(
                f"Requested seats not available: {', '.join(missing)}. Got {self._seat_info()}"
            )

    def _pending_result(self) -> BookingResult:
        details = self.payment_details()
        return BookingResult(
            success=False,
            status=BookingStatus.PENDING,
            message="Payment has not been confirmed, so nothing is booked yet",
            train_name=details["train_name"],
            journey_date=details["journey_date"],
            seat_info=details["seat_info"],
            fare=details["fare"],
            timestamp=now_bd(),
        )

    def _fail(self, error: Exception) -> BookingResult:
        self._logger.error(f"Workflow failed: {error}")
        self._transition(BookingState.FAILED)
        return BookingResult(
            success=False,
            status=(
                BookingStatus.DUPLICATE
                if isinstance(error, DuplicateBookingError)
                else BookingStatus.FAILED
            ),
            message=str(error),
            timestamp=now_bd(),
        )

    def _record_booking(self, result: BookingResult):
        if not self.repository:
            return
        request = self._booking_session.booking_request
        try:
            journey = self.repository.save_journey(
                origin=request.from_station,
                destination=request.to_station,
                date=request.journey_date,
            )
            self.repository.save_booking(
                reference=result.booking_reference,
                journey_id=journey.id,
                train_name=request.train_name,
                seat_info=result.seat_info or self._seat_info(),
                status="success",
            )
        except Exception as e:
            # The booking itself went through, so report it even if saving it failed.
            self._logger.error(
                f"Booking {result.booking_reference} succeeded but could not be saved: {e}"
            )

    def _check_duplicate(self):
        # Simulations are meant to be repeated and cost nothing.
        if not self.repository or self.provider.is_simulation:
            return
        if self.repository.has_existing_booking(
            origin=self._request.from_station,
            destination=self._request.to_station,
            date=self._request.journey_date,
            train_name=self._selected_train.train_name,
        ):
            raise DuplicateBookingError(
                f"Duplicate booking detected: you already have {self._selected_train.train_name} "
                f"on {self._request.journey_date}"
            )

    def _transition(self, new_state: BookingState):
        self._logger.info(f"State: {self._state.value} -> {new_state.value}")
        self._state = new_state
