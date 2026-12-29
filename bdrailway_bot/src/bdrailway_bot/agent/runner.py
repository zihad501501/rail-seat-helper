"""Runs one booking at a time and describes it the way the website expects.

The agent stops once seats are held. OTP and payment belong to the person, and only they can say a
ticket was issued, so nothing here ever calls `confirm_booking`.
"""

import asyncio
import re
import time
from datetime import UTC, date, datetime, timedelta

from pydantic import BaseModel, Field, field_validator

from bdrailway_bot.auth.credentials import CredentialManager
from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.config.models import SelectionConfig
from bdrailway_bot.notifications.windows import WindowsNotifier
from bdrailway_bot.railway.booking import BookingRequest, PassengerInfo
from bdrailway_bot.railway.client import RailwayProvider
from bdrailway_bot.railway.mock_client import BERTH_CLASSES, MOCK_FARES, MockRailwayClient
from bdrailway_bot.railway.seats import Seat
from bdrailway_bot.railway.timetable import opening_datetime_bd, to_site_date, trains_between
from bdrailway_bot.railway.trains import (
    SearchRequest,
    SearchResponse,
    SeatClass,
    TrainResult,
    build_search_request,
)
from bdrailway_bot.security.redaction import mask_value, redact_sensitive
from bdrailway_bot.utils.exceptions import (
    AvailabilityError,
    BDRailwayError,
    NetworkError,
    RateLimitedError,
    StationNotFoundError,
)
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.time import now_bd

VERSION = "1.0.0"
LOG_LINES = 40
MIN_POLL_SECONDS = 10  # The railway limits how often it may be asked.
RATE_LIMIT_SECONDS = 120
PRETEND_OPENING_SECONDS = 12
COACHES = ("KA", "KHA", "GA")
_COUNTDOWN = re.compile(r"^Armed & signed in")  # The website shows its own countdown.
_SEAT = r"^[A-Z]{1,6}-\d{1,3}$"


class AgentSettings(BaseModel):
    """What the website may ask for. Unknown fields are dropped."""

    from_: str = Field(alias="from", default="", max_length=60)
    to: str = Field(default="", max_length=60)
    date: str = Field(default="", max_length=10)
    openTime: str = Field(default="", max_length=5)  # noqa: N815
    seats: int = Field(default=1, ge=1, le=4)
    allowFewer: bool = False  # noqa: N815
    window: bool = False
    autoContinue: bool = False  # noqa: N815
    notifyOnPayment: bool = True  # noqa: N815
    passengers: list[str] = Field(default_factory=list, max_length=3)
    classes: list[SeatClass] = Field(default_factory=list, max_length=len(SeatClass))
    trains: list[str] = Field(default_factory=list, max_length=20)
    wanted: list[str] = Field(default_factory=list, max_length=40)

    @field_validator("trains")
    @classmethod
    def train_numbers(cls, value: list[str]) -> list[str]:
        return [t for t in value if re.fullmatch(r"\d{1,5}", t)]

    @field_validator("wanted")
    @classmethod
    def seat_names(cls, value: list[str]) -> list[str]:
        return [s for s in value if re.fullmatch(_SEAT, s)]

    @field_validator("passengers")
    @classmethod
    def plain_names(cls, value: list[str]) -> list[str]:
        names = (re.sub(r"[\x00-\x1f<>]+", " ", n).strip()[:60] for n in value)
        return [n for n in names if n]

    def journey_date(self) -> "date | None":
        try:
            return datetime.strptime(self.date, "%Y-%m-%d").date()
        except ValueError:
            return None

    def problems(self) -> list[str]:
        """The same checks, in the same words, as SeatCore.validate in the extension."""
        found = []
        if not self.from_.strip() or not self.to.strip():
            found.append("Enter both stations.")
        else:
            try:
                build_search_request(self.from_, self.to, date.today())
            except StationNotFoundError:
                found.append("Enter both stations.")
            except ValueError:
                found.append("The two stations must be different.")
        day = self.journey_date()
        if not day:
            found.append("Choose a valid journey date.")
        elif day < now_bd().date():
            found.append("That journey date has passed.")
        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", self.openTime):
            found.append("Enter the time tickets open.")
        if not self.classes:
            found.append("Choose at least one class.")
        return found

    def public(self) -> dict:
        """What /state repeats back. Names stay out of it."""
        return {**self.model_dump(by_alias=True, mode="json"), "passengers": []}


class SimulatedRailway(MockRailwayClient):
    """The mock railway with the real timetable's trains and the extension's seat names."""

    async def search_trains(self, request: SearchRequest) -> SearchResponse:
        await super().search_trains(request)  # Applies the simulated delays and faults.
        running = trains_between(request.from_station, request.to_station, request.journey_date)
        trains = [
            TrainResult(
                train_id=t.number,
                train_name=t.name,
                departure_time=t.departs,
                arrival_time=t.arrives,
                available_classes=[
                    {"class_name": name, "available_seats": 25, "fare": fare}
                    for name, fare in MOCK_FARES.items()
                ],
            )
            for t in running
            if t.runs
        ]
        return SearchResponse(trains=trains, search_time=now_bd(), total_found=len(trains))

    async def get_seats(
        self, train_id: str, class_name: str, journey_date: date, coach: str = "KA"
    ) -> list[Seat]:
        seats = await super().get_seats(train_id, class_name, journey_date, coach)
        for seat in seats:
            name, _, number = seat.seat_number.rpartition("-")
            seat.seat_number = f"{name}-{int(number)}"
        return seats


def _ms(moment: datetime | None = None) -> int:
    return int((moment.timestamp() if moment else time.time()) * 1000)


class AgentRunner:
    """Owns the booking task and the state the website reads."""

    def __init__(
        self,
        provider: RailwayProvider,
        credentials: CredentialManager | None = None,
        poll_seconds: float = 30,
        pretend_opening_seconds: float = PRETEND_OPENING_SECONDS,
        notifier: WindowsNotifier | None = None,
    ):
        self.provider = provider
        self.credentials = credentials
        self.poll_seconds = (
            poll_seconds if provider.is_simulation else max(poll_seconds, MIN_POLL_SECONDS)
        )
        self.pretend_opening_seconds = pretend_opening_seconds
        self.notifier = notifier
        self._run: dict = {"status": "idle"}
        self._plan: dict = {"status": "idle"}
        self._settings: AgentSettings | None = None
        self._seat_maps: dict = {}
        self._task: asyncio.Task | None = None
        self._plan_task: asyncio.Task | None = None
        self._logger = get_logger("agent.runner")

    @property
    def busy(self) -> bool:
        """Held seats count: a new search would navigate the browser away from the payment page."""
        return self._run["status"] in ("armed", "watching", "held")

    def state(self) -> dict:
        username = self.credentials.get_username() if self.credentials else ""
        return {
            "version": VERSION,
            "source": "simulated" if self.provider.is_simulation else "live",
            "run": self._run,
            "settings": self._settings.public() if self._settings else None,
            "seatMaps": self._seat_maps,
            "plan": self._plan,
            "ways": {"status": "idle"},
            "login": {
                "saved": bool(self.credentials and self.credentials.has_credentials()),
                "maskedPhone": mask_value(username),
            },
        }

    def report(self, message: str) -> None:
        """Progress from the booking. Also used by the live browser client."""
        if self._run["status"] not in ("armed", "watching") or _COUNTDOWN.match(message):
            return
        message = redact_sensitive(message)
        if message == self._run.get("message"):
            return
        log = [*self._run["log"], [_ms(), message]][-LOG_LINES:]
        self._run = {**self._run, "message": message, "log": log}

    def _finish(self, status: str, message: str, **extra) -> None:
        self.report(message)
        self._run = {**self._run, "status": status, "message": message, **extra}

    async def start(self, settings: AgentSettings) -> list[str]:
        if self.busy:
            return ["A booking is already running. Stop it first."]
        if problems := settings.problems():
            return problems
        await self._cancel(self._plan_task)
        self._settings = settings
        simulated = self.provider.is_simulation
        opens = (
            datetime.now(UTC) + timedelta(seconds=self.pretend_opening_seconds)
            if simulated
            else opening_datetime_bd(settings.journey_date(), settings.openTime)
        )
        message = "Waiting for the pretend opening." if simulated else "Opening the railway site."
        self._run = {
            "status": "armed",
            "trip": f"{settings.from_} to {settings.to}, {to_site_date(settings.journey_date())}",
            "startedAt": _ms(),
            "openAt": _ms(opens),
            "held": [],
            "message": message,
            "log": [[_ms(), message]],
        }
        self._task = asyncio.create_task(self._book(settings))
        return []

    async def stop(self) -> None:
        await self._cancel(self._task)
        if self._run["status"] in ("armed", "watching"):
            self._finish("stopped", "Stopped.")

    async def done(self) -> None:
        if self._run["status"] in ("held", "stopped"):
            self._run = {"status": "idle"}

    async def read_plan(self, settings: AgentSettings) -> list[str]:
        if not self.provider.is_simulation:
            return ["The agent cannot read a seat plan before the opening."]
        problems = settings.problems()
        if not settings.trains:
            problems.append("Choose a train first.")
        if problems:
            return problems
        await self._cancel(self._plan_task)
        self._plan = {
            "status": "reading",
            "settings": settings.public(),
            "message": "Opening the railway site.",
        }
        self._plan_task = asyncio.create_task(self._read_plan(settings))
        return []

    async def cancel_plan(self) -> None:
        await self._cancel(self._plan_task)
        if self._plan["status"] == "reading":
            self._plan = {**self._plan, "status": "stopped", "message": "Stopped."}

    async def close(self) -> None:
        await self._cancel(self._task)
        await self._cancel(self._plan_task)
        await self.provider.logout()

    @staticmethod
    async def _cancel(task: asyncio.Task | None) -> None:
        if task and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def _book(self, settings: AgentSettings) -> None:
        try:
            await self._sign_in()
            await self._wait_for_opening(settings)
            self._run = {**self._run, "status": "watching"}
            while True:
                pause = self.poll_seconds
                try:
                    if await self._try_once(settings):
                        return
                    self._pause("No matching seats right now.", pause)
                except AvailabilityError:
                    self._pause("No matching seats right now.", pause)
                except NetworkError:
                    self._pause("The site did not answer.", pause)
                except RateLimitedError as e:
                    if not self.provider.is_simulation:
                        pause = max(e.retry_after or 0, RATE_LIMIT_SECONDS)
                    self._pause("The railway site asked me to slow down.", pause)
                await asyncio.sleep(pause)
        except BDRailwayError as e:
            self._finish("stopped", redact_sensitive(str(e)))
        except Exception as e:
            self._logger.exception("Booking stopped")
            self._finish("stopped", f"Stopped by an error: {type(e).__name__}")

    def _pause(self, why: str, seconds: float) -> None:
        self.report(f"{why} Checking again in about {seconds:.0f} s.")

    async def _sign_in(self) -> None:
        if await self.provider.is_authenticated():
            return
        saved = self.credentials and self.credentials.has_credentials()
        # Without a saved password the live browser waits for the person to sign in.
        await self.provider.authenticate(
            self.credentials.get_username() if saved else "",
            self.credentials.get_password() if saved else "",
        )

    async def _wait_for_opening(self, settings: AgentSettings) -> None:
        if self.provider.is_simulation:
            await asyncio.sleep(self.pretend_opening_seconds)
            self.report("Tickets are opening now.")
        else:
            await self.provider.wait_until_opening(settings.journey_date(), settings.openTime)

    async def _try_once(self, settings: AgentSettings) -> bool:
        self.report("Loading trains.")
        request = build_search_request(settings.from_, settings.to, settings.journey_date())
        response = await self.provider.search_trains(request)
        choice = self._choose(settings, response.trains)
        if not choice:
            return False
        train, class_name, count = choice
        name = f"{train.train_name} ({train.train_id})"
        self.report(f"Opening {class_name} on {name}.")
        self.provider.auto_continue = settings.autoContinue  # Only the live client reads this.
        session = await self.provider.prepare_booking(
            BookingRequest(
                journey_date=request.journey_date,
                from_station=request.from_station,
                to_station=request.to_station,
                train_id=train.train_id,
                train_name=train.train_name,
                class_name=class_name,
                ticket_count=count,
                passengers=self._passengers(settings, count),
                preferred_seats=settings.wanted,
                seat_preference="WINDOW" if settings.window else "ANY",
            )
        )
        held = [s.seat_number for s in session.booking_request.seat_selection.seats]
        self._finish("held", f"{name}, {class_name}: {', '.join(held)}", held=held)
        if self.notifier and settings.notifyOnPayment:
            self.notifier.notify_payment_ready(
                {
                    "is_simulation": self.provider.is_simulation,
                    "train_name": name,
                    "class_name": class_name,
                    "seat_info": ", ".join(held),
                    "from_station": request.from_station,
                    "to_station": request.to_station,
                }
            )
        return True

    @staticmethod
    def _choose(
        settings: AgentSettings, trains: list[TrainResult]
    ) -> tuple[TrainResult, str, int] | None:
        """The first wanted train, in the person's order, with room in a class they accept."""
        if settings.trains:
            by_number = {t.train_id: t for t in trains}
            trains = [by_number[n] for n in settings.trains if n in by_number]
        classes = [c.value for c in settings.classes]
        for needed in (settings.seats, 1) if settings.allowFewer else (settings.seats,):
            selector = TrainSelector(SelectionConfig(minimum_seats=needed), classes, [])
            for train in trains:
                if class_name := selector.best_class(train):
                    count = min(settings.seats, train.get_availability(class_name))
                    return train, class_name, count
        return None

    @staticmethod
    def _passengers(settings: AgentSettings, count: int) -> list[PassengerInfo]:
        """The first box on the railway's page is the account holder's own, so it stays empty."""
        names = ["", *settings.passengers][:count] if settings.passengers else []
        return [PassengerInfo(name=n, nid="", phone="", age=0, gender="") for n in names]

    async def _read_plan(self, settings: AgentSettings) -> None:
        """An invented seat plan, for the simulation only."""
        train, class_name = settings.trains[0], settings.classes[0].value
        seat_map: dict = {"all": list(COACHES), "coaches": {}, "booked": {}}
        # The same key as SeatCore.tripKey in the extension.
        trip = ">".join([settings.from_, settings.to, settings.date]).lower()
        for i, coach in enumerate(COACHES, 1):
            message = f"Reading coach {coach}, {i} of {len(COACHES)}."
            self._plan = {**self._plan, "message": message}
            seats = await self.provider.get_seats(train, class_name, settings.journey_date(), coach)
            names = [s.seat_number for s in seats]
            rows = [names[r : r + 4] for r in range(0, len(names), 4)]
            aisle = [] if class_name in BERTH_CLASSES else [""]
            seat_map["coaches"][coach] = [[*r[:2], *aisle, *r[2:]] for r in rows]
            seat_map["booked"][coach] = {
                "trip": trip,
                "at": _ms(),
                "seats": [s.seat_number for s in seats if not s.is_available],
            }
        self._seat_maps = {**self._seat_maps, f"{train}|{class_name}": seat_map}
        self._plan = {**self._plan, "status": "done", "message": ""}
