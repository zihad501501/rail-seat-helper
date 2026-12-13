import asyncio
from datetime import date as date_type
from pathlib import Path
from typing import Literal
from urllib.parse import urlencode

import uvicorn
from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.automation.workflow import BookingWorkflow
from bdrailway_bot.config.models import AppConfig
from bdrailway_bot.config.settings import (
    DEFAULT_CONFIG_PATH,
    DEFAULT_PREFERENCES_PATH,
    load_config_data,
    load_passenger_data,
    load_passengers,
    parse_config,
    save_passenger_data,
    write_yaml,
)
from bdrailway_bot.database.database import get_engine, init_db
from bdrailway_bot.database.repository import BookingRepository
from bdrailway_bot.railway.booking import BookingResult, BookingStatus
from bdrailway_bot.railway.mock_client import MockRailwayClient, MockScenario
from bdrailway_bot.railway.stations import StationLookup
from bdrailway_bot.railway.trains import POPULAR_TRAINS, build_search_request
from bdrailway_bot.security.redaction import mask_value
from bdrailway_bot.security.secrets import SecretManager
from bdrailway_bot.utils.exceptions import BookingError
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.time import now_bd, to_bd

# The dashboard only ever runs against MockRailwayClient: live access does not exist yet.
app = FastAPI(title="BD Railway Booking Dashboard (simulation)")
TEMPLATES_DIR = Path(__file__).parent / "templates"
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))
templates.env.filters["bd_time"] = lambda dt: to_bd(dt).strftime("%Y-%m-%d %H:%M")
logger = get_logger("web")

CONFIG_PATH = DEFAULT_CONFIG_PATH
PREFS_PATH = DEFAULT_PREFERENCES_PATH
CHECKOUT_PATH = "/payment/checkout"

HUNT_CHECKS = 3  # simulated sold-out checks before seats "open"
HUNT_INTERVAL_SECONDS = 2


class DashboardState:
    def __init__(self):
        self.current_state: str = "idle"  # idle, hunting, booking or payment
        self.latest_search: dict | None = None
        self.activity_log: list[dict] = []
        self.last_error: str | None = None
        self.pending_workflow: BookingWorkflow | None = None
        self.hunting_task: asyncio.Task | None = None

    @property
    def pending_payment_url(self) -> str | None:
        return CHECKOUT_PATH if self.pending_workflow else None

    def log(self, message: str, level: str = "info"):
        self.activity_log.append(
            {"time": now_bd().strftime("%H:%M:%S"), "message": message, "level": level}
        )
        if len(self.activity_log) > 50:
            self.activity_log.pop(0)


dashboard_state = DashboardState()


def _redirect(path: str, **params) -> RedirectResponse:
    query = f"?{urlencode(params)}" if params else ""
    return RedirectResponse(url=path + query, status_code=303)


def _repository() -> BookingRepository:
    engine = get_engine()
    init_db(engine)
    return BookingRepository(engine)


def _has_saved_password(username: str) -> bool:
    try:
        return bool(username and SecretManager().get_password(username))
    except Exception as e:
        logger.warning(f"Could not read the OS credential store: {e}")
        return False


@app.get("/", response_class=HTMLResponse)
async def dashboard(request: Request):
    config_data = load_config_data(CONFIG_PATH)
    return templates.TemplateResponse(
        request=request,
        name="dashboard.html",
        context={
            "state": dashboard_state,
            "config_data": config_data,
            "has_password": _has_saved_password(config_data["account"]["username"]),
            "journey_expired": str(config_data["journey"]["date"]) < now_bd().date().isoformat(),
            "active_page": "dashboard",
        },
    )


@app.get("/journey", response_class=HTMLResponse)
async def journey_page(request: Request, message: str | None = None, error: str | None = None):
    return templates.TemplateResponse(
        request=request,
        name="journey.html",
        context={
            "state": dashboard_state,
            "config_data": load_config_data(CONFIG_PATH),
            "stations": StationLookup().all_stations(),
            "popular_trains": POPULAR_TRAINS,
            "active_page": "journey",
            "message": message,
            "error": error,
            "today_str": now_bd().strftime("%Y-%m-%d"),
        },
    )


@app.post("/journey")
async def update_journey(
    request: Request,
    account_username: str = Form(""),
    new_password: str = Form(""),
    from_station: str = Form(""),
    to_station: str = Form(""),
    date: str = Form(""),
    passengers_count: int = Form(1),
    preferred_trains_text: str = Form(""),
    departure_start: str = Form("06:00"),
    departure_end: str = Form("23:59"),
    max_price: str = Form(""),
    poll_interval_seconds: int = Form(30),
    # Browsers leave unticked checkboxes out of the form, so these must default to False.
    allow_any_train: bool = Form(False),
    monitoring_enabled: bool = Form(False),
    preferred_coach: str = Form(""),
    seat_preference: str = Form("ANY"),
    seat_type: str = Form("ANY"),
    preferred_seats_text: str = Form(""),
    auto_open_browser: bool = Form(False),
    payment_browser: str = Form("default"),
):
    try:
        selected_classes = (await request.form()).getlist("classes")
        if not selected_classes:
            raise ValueError("Choose at least one travel class")
        username = account_username.strip()
        if new_password and not username:
            raise ValueError("Enter your railway username to save a password")

        trains_list = [t.strip() for t in preferred_trains_text.split(",") if t.strip()]
        seats_list = [s.strip().upper() for s in preferred_seats_text.split(",") if s.strip()]
        tickets = max(1, min(4, passengers_count))

        config_data = load_config_data(CONFIG_PATH)
        config_data["account"]["username"] = username
        config_data["journey"].update(
            {
                "from_station": from_station,
                "to_station": to_station,
                "date": date,
                "passengers": {"count": tickets},
            }
        )
        config_data["preferences"].update(
            {
                "classes": selected_classes,
                "preferred_trains": trains_list,
                "preferred_coaches": [preferred_coach] if preferred_coach else [],
                "seat_preference": seat_preference,
                "seat_type": seat_type,
                "preferred_seats": seats_list,
            }
        )
        config_data["selection"].update(
            {
                "allow_any_train": allow_any_train,
                "minimum_seats": tickets,
                "preferred_coach": preferred_coach or None,
                "seat_preference": seat_preference,
                "seat_type": seat_type,
                "max_price": float(max_price) if max_price.strip() else None,
                "preferred_departure_window": {"start": departure_start, "end": departure_end},
            }
        )
        config_data["automation"].update(
            {
                "poll_interval_seconds": poll_interval_seconds,
                "monitoring_enabled": monitoring_enabled,
            }
        )
        config_data["human_checkpoint"].update(
            {
                "auto_open_browser": auto_open_browser,
                "payment_browser": payment_browser,
            }
        )

        # Never save a config the booking workflow would refuse to load.
        parse_config(config_data)
        build_search_request(from_station, to_station, date_type.fromisoformat(date))

        if new_password:
            SecretManager().store_password(username, new_password)
            dashboard_state.log(
                f"Password saved in the OS credential store for {mask_value(username)}"
            )
        write_yaml(CONFIG_PATH, config_data)
    except Exception as e:
        return _redirect("/journey", error=f"Not saved. {e}")

    dashboard_state.last_error = None
    dashboard_state.log(
        f"Configuration updated: {from_station} -> {to_station} on {date}, {tickets} ticket(s)"
    )
    return _redirect("/journey", message="Configuration saved successfully")


@app.get("/passengers", response_class=HTMLResponse)
async def passengers_page(request: Request, message: str | None = None, error: str | None = None):
    passengers = []
    try:
        passengers = load_passenger_data(PREFS_PATH)
    except Exception as e:
        error = str(e)
    return templates.TemplateResponse(
        request=request,
        name="passengers.html",
        context={
            "state": dashboard_state,
            "passengers": passengers,
            "active_page": "passengers",
            "message": message,
            "error": error,
        },
    )


@app.post("/passengers/add")
async def add_passenger(
    name: str = Form(...),
    nid: str = Form(...),
    phone: str = Form(...),
    age: int = Form(30),
    gender: str = Form("MALE"),
):
    try:
        passengers = load_passenger_data(PREFS_PATH)
        passengers.append(
            {
                "name": name.strip(),
                "nid": nid.strip(),
                "phone": phone.strip(),
                "age": age,
                "gender": gender,
            }
        )
        save_passenger_data(passengers, PREFS_PATH)
    except Exception as e:
        return _redirect("/passengers", error=str(e))
    dashboard_state.log(f"Added passenger profile: {name.strip()}")
    return _redirect("/passengers", message="Passenger added successfully")


@app.post("/passengers/delete")
async def delete_passenger(index: int = Form(...)):
    try:
        passengers = load_passenger_data(PREFS_PATH)
        if not 0 <= index < len(passengers):
            raise ValueError("That passenger no longer exists")
        removed = passengers.pop(index)
        save_passenger_data(passengers, PREFS_PATH)
    except Exception as e:
        return _redirect("/passengers", error=str(e))
    dashboard_state.log(f"Removed passenger profile: {removed.get('name')}")
    return _redirect("/passengers", message="Passenger removed")


@app.get("/activity", response_class=HTMLResponse)
async def activity_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="activity.html",
        context={"state": dashboard_state, "active_page": "activity"},
    )


@app.get("/booking", response_class=HTMLResponse)
async def booking_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="booking.html",
        context={
            "state": dashboard_state,
            "bookings": _repository().get_bookings_with_journeys(),
            "active_page": "booking",
        },
    )


def _fail(message: str):
    dashboard_state.current_state = "idle"
    dashboard_state.last_error = message
    dashboard_state.log(message, "error")


def _load_journey() -> AppConfig:
    return parse_config(load_config_data(CONFIG_PATH))


async def _simulate_booking(config: AppConfig, provider: MockRailwayClient) -> BookingResult:
    """Run a simulated booking up to payment. The user finishes it on the checkout page."""
    dashboard_state.current_state = "booking"
    dashboard_state.last_error = None
    dashboard_state.pending_workflow = None
    workflow = BookingWorkflow(
        provider=provider,
        repository=_repository(),
        config=config,
        passengers=load_passengers(PREFS_PATH),
        interactive=False,
    )
    result = await workflow.run()
    if result.status == BookingStatus.PENDING:
        dashboard_state.current_state = "payment"
        dashboard_state.pending_workflow = workflow
        dashboard_state.log(
            f"Simulated hold: {result.train_name}, seats {result.seat_info}. Waiting for payment.",
            "warning",
        )
    else:
        _fail(f"Booking failed: {result.message}")
    return result


@app.post("/action/search")
async def action_search():
    try:
        config = _load_journey()
        journey = config.journey
        res = await MockRailwayClient().search_trains(
            build_search_request(journey.from_station, journey.to_station, journey.date)
        )
    except Exception as e:
        _fail(f"Search failed: {e}")
        return _redirect("/")
    selector = TrainSelector(
        config.selection, config.preferences.classes, config.preferences.preferred_trains
    )
    matching = {t.train_id for t in selector.find_matches(res)}
    dashboard_state.last_error = None
    dashboard_state.latest_search = {
        "route": f"{journey.from_station} to {journey.to_station}",
        "date": journey.date.isoformat(),
        "trains": [{**t.model_dump(), "matches": t.train_id in matching} for t in res.trains],
    }
    dashboard_state.log(
        f"Simulated search: {res.total_found} trains, {len(matching)} match your preferences"
    )
    return _redirect("/")


@app.post("/action/mock-book")
async def action_mock_book():
    if dashboard_state.current_state in ("hunting", "booking"):
        dashboard_state.log("A simulation is already running", "warning")
        return _redirect("/")
    dashboard_state.log("Starting booking simulation...")
    try:
        result = await _simulate_booking(_load_journey(), MockRailwayClient())
    except Exception as e:
        _fail(f"Booking failed: {e}")
        return _redirect("/")
    return _redirect(CHECKOUT_PATH if result.status == BookingStatus.PENDING else "/")


async def _run_hunt(config: AppConfig, checkout_url: str):
    """Simulate waiting for a sold-out train to release seats, then book it."""
    try:
        provider = MockRailwayClient()
        provider.scenario = MockScenario.SOLD_OUT
        journey = config.journey
        request = build_search_request(journey.from_station, journey.to_station, journey.date)
        selector = TrainSelector(
            config.selection, config.preferences.classes, config.preferences.preferred_trains
        )
        for check in range(1, HUNT_CHECKS + 1):
            matches = selector.find_matches(await provider.search_trains(request))
            dashboard_state.log(
                f"Simulated check {check}: {len(matches)} matching trains with seats"
            )
            await asyncio.sleep(HUNT_INTERVAL_SECONDS)

        dashboard_state.log("Simulated ticket release: seats are now available", "warning")
        provider.scenario = MockScenario.AVAILABLE
        result = await _simulate_booking(config, provider)
        if result.status == BookingStatus.PENDING and config.human_checkpoint.auto_open_browser:
            dashboard_state.pending_workflow.checkpoint.open_in_browser(checkout_url)
    except Exception as e:
        _fail(f"Seat watch failed: {e}")


@app.post("/action/start-auto-grab")
async def action_start_auto_grab(request: Request):
    if dashboard_state.current_state in ("hunting", "booking"):
        dashboard_state.log("A simulation is already running", "warning")
        return _redirect("/")
    try:
        config = _load_journey()
    except Exception as e:
        _fail(f"Seat watch failed: {e}")
        return _redirect("/")
    dashboard_state.current_state = "hunting"
    dashboard_state.last_error = None
    dashboard_state.pending_workflow = None
    dashboard_state.log("Seat watch simulation started", "warning")
    checkout_url = str(request.base_url).rstrip("/") + CHECKOUT_PATH
    dashboard_state.hunting_task = asyncio.create_task(_run_hunt(config, checkout_url))
    return _redirect("/")


@app.post("/action/stop-auto-grab")
async def action_stop_auto_grab():
    task = dashboard_state.hunting_task
    if task and not task.done():
        task.cancel()
    if dashboard_state.current_state in ("hunting", "booking"):
        dashboard_state.current_state = "idle"
        dashboard_state.log("Seat watch stopped")
    return _redirect("/")


@app.get(CHECKOUT_PATH, response_class=HTMLResponse)
async def payment_checkout_page(request: Request):
    workflow = dashboard_state.pending_workflow
    return templates.TemplateResponse(
        request=request,
        name="payment_checkout.html",
        context={
            "state": dashboard_state,
            "reservation": workflow.payment_details() if workflow else None,
            "active_page": "dashboard",
        },
    )


class PaymentChoice(BaseModel):
    method: Literal["bKash", "Nagad", "Card"] = "bKash"


@app.post("/payment/complete")
async def payment_complete(choice: PaymentChoice):
    """Finish the simulated reservation. No payment details are requested or accepted."""
    workflow = dashboard_state.pending_workflow
    if workflow is None:
        raise HTTPException(409, "No reservation is waiting for payment")
    dashboard_state.pending_workflow = None
    try:
        result = await workflow.complete_payment()
    except BookingError as e:
        raise HTTPException(409, str(e)) from e
    if not result.success:
        _fail(f"Booking failed: {result.message}")
        raise HTTPException(502, result.message)

    dashboard_state.current_state = "idle"
    dashboard_state.log(
        f"Simulated {choice.method} payment. Reference {result.booking_reference}, "
        f"seats {result.seat_info} (not a real ticket)",
        "success",
    )
    return {
        "success": True,
        "simulated": True,
        "booking_reference": result.booking_reference,
        "method": choice.method,
        "train_name": result.train_name,
        "seat_info": result.seat_info,
        "fare": result.fare,
        "message": result.message,
    }


@app.post("/payment/cancel")
async def payment_cancel():
    if dashboard_state.pending_workflow:
        dashboard_state.pending_workflow = None
        dashboard_state.current_state = "idle"
        dashboard_state.log("Simulated reservation cancelled")
    return _redirect("/")


@app.get("/api/status")
async def api_status():
    return {
        "status": dashboard_state.current_state,
        "payment_url": dashboard_state.pending_payment_url,
    }


@app.get("/api/activity")
async def api_activity():
    return {"log": dashboard_state.activity_log}


@app.get("/api/coach-seats")
async def api_coach_seats(coach: str = "KA", class_name: str = "SNIGDHA"):
    seats = await MockRailwayClient().get_seats(
        train_id="1", class_name=class_name, journey_date=now_bd().date(), coach=coach
    )
    available_count = sum(1 for s in seats if s.is_available)
    return {
        "coach": coach.upper(),
        "class_name": class_name,
        "simulated": True,
        "total_seats": len(seats),
        "available_seats": available_count,
        "booked_seats": len(seats) - available_count,
        "seats": [{**s.model_dump(), "is_booked": s.is_booked} for s in seats],
    }


def run_dashboard(host="127.0.0.1", port=8000, config_path: Path | None = None):
    global CONFIG_PATH, PREFS_PATH
    if config_path:
        CONFIG_PATH = config_path
        PREFS_PATH = config_path.parent / "preferences.yaml"
    uvicorn.run(app, host=host, port=port)
