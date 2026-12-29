import sys

if sys.platform == "win32":
    try:
        if sys.stdout and hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        if sys.stderr and hasattr(sys.stderr, "reconfigure"):
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

import asyncio
import getpass
import json
import os
import subprocess
from datetime import datetime
from pathlib import Path

import click
from dotenv import load_dotenv
from rich.console import Console
from rich.table import Table

from bdrailway_bot.auth.credentials import CredentialManager
from bdrailway_bot.auth.login import LoginManager
from bdrailway_bot.auth.session import RailwaySession
from bdrailway_bot.automation.checkpoints import CheckpointHandler, CheckpointType
from bdrailway_bot.automation.selector import TrainSelector
from bdrailway_bot.automation.watcher import AvailabilityWatcher
from bdrailway_bot.automation.workflow import BookingWorkflow
from bdrailway_bot.config.models import AppConfig
from bdrailway_bot.config.settings import (
    load_config,
    load_config_data,
    load_passengers,
    parse_config,
)
from bdrailway_bot.database.database import get_engine, init_db
from bdrailway_bot.database.repository import BookingRepository
from bdrailway_bot.notifications.windows import WindowsNotifier
from bdrailway_bot.railway.booking import BookingResult, BookingStatus
from bdrailway_bot.railway.client import RailwayApiClient
from bdrailway_bot.railway.mock_client import MockRailwayClient
from bdrailway_bot.railway.playwright_client import PlaywrightRailwayClient
from bdrailway_bot.railway.stations import StationLookup
from bdrailway_bot.railway.trains import SearchRequest, SeatClass, build_search_request
from bdrailway_bot.security.redaction import mask_value, redact_dict
from bdrailway_bot.security.secrets import SecretManager
from bdrailway_bot.utils.exceptions import BDRailwayError
from bdrailway_bot.utils.logging import get_logger, setup_logging
from bdrailway_bot.utils.time import now_bd, to_bd

console = Console()
logger = get_logger(__name__)
WINDOWS_APP = Path(__file__).resolve().parents[3] / "windows_app" / "RailPilot.exe"


class AppContext:
    def __init__(
        self, config: AppConfig, config_path: Path, provider, engine, repository: BookingRepository
    ):
        self.config = config
        self.config_path = config_path
        self.provider = provider
        self.engine = engine
        self.repository = repository


@click.group()
@click.option(
    "--mock", is_flag=True, help="Simulate the railway: invented trains, seats and bookings"
)
@click.option(
    "--live-browser",
    is_flag=True,
    help="Drive a real visible browser (Chrome/Brave/Edge/Chromium) on eticket.railway.gov.bd",
)
@click.option(
    "--live-engine",
    default="default",
    type=click.Choice(["default", "chrome", "brave", "edge", "chromium"], case_sensitive=False),
    help="Browser engine for --live-browser",
)
@click.option(
    "--open-time",
    default=None,
    help="Wait until ticket opening time in BD time (HH:MM, e.g. 08:00)",
)
@click.option(
    "--auto-continue/--no-auto-continue",
    default=True,
    help="Click CONTINUE PURCHASE and pre-fill passengers after holding seats",
)
@click.option("--config", "config_path", default="config/config.yaml", help="Path to config file")
@click.option("--verbose", "-v", is_flag=True, help="Enable verbose logging")
@click.pass_context
def cli(ctx, mock, live_browser, live_engine, open_time, auto_continue, config_path, verbose):
    """RailPilot. Your Journey. Your Control.

    Railway journey and booking assistant for Bangladesh Railway. Unofficial.

    Use --live-browser for real visible browser booking up to payment,
    'bdrail desktop' for the Windows app, or --mock to simulate.
    """
    load_dotenv(Path(".env"))
    setup_logging(log_level="DEBUG" if verbose else (os.getenv("LOG_LEVEL") or "INFO"))

    path = Path(config_path)
    try:
        # A saved journey date that has passed is fine here: commands take their own --date.
        if path.exists():
            config = load_config(path, allow_past_journey=True)
        else:
            config = parse_config(load_config_data(path), allow_past_journey=True)
    except BDRailwayError as e:
        if ctx.invoked_subcommand not in ("dashboard", "desktop"):  # UIs let you repair it
            raise click.ClickException(f"Invalid config {path}: {e}") from e
        config = None

    if config and not config.account.username:
        config.account.username = os.getenv("RAILWAY_USERNAME") or ""

    if mock:
        provider = MockRailwayClient()
    elif live_browser:
        provider = PlaywrightRailwayClient(
            browser_config=config.browser if config else None,
            browser_choice=live_engine,
            open_time=open_time,
            auto_continue=auto_continue,
            on_status=lambda msg: console.print(f"[cyan]{msg}[/cyan]"),
        )
    else:
        provider = RailwayApiClient()

    engine = get_engine()
    init_db(engine)
    ctx.obj = AppContext(
        config=config,
        config_path=path,
        provider=provider,
        engine=engine,
        repository=BookingRepository(engine),
    )


def run_async(coro):
    """Run a command body, reporting expected failures without a traceback."""
    try:
        return asyncio.run(coro)
    except BDRailwayError as e:
        raise click.ClickException(str(e)) from e


def _make_request(from_station, to_station, journey_date: datetime, seat_class) -> SearchRequest:
    day = journey_date.date()
    if day < now_bd().date():
        raise click.UsageError(f"Journey date {day} is in the past")
    try:
        return build_search_request(from_station, to_station, day, seat_class)
    except ValueError as e:
        raise click.UsageError(str(e)) from e
    except BDRailwayError as e:
        raise click.UsageError(f"{e}. Use 'bdrail stations' to list valid stations.") from e


def _with_options(options):
    def decorate(f):
        for option in reversed(options):
            f = option(f)
        return f

    return decorate


journey_options = _with_options(
    [
        click.option("--from", "from_station", required=True, help="Origin station"),
        click.option("--to", "to_station", required=True, help="Destination station"),
        click.option(
            "--date",
            "journey_date",
            required=True,
            type=click.DateTime(["%Y-%m-%d"]),
            help="Journey date (YYYY-MM-DD)",
        ),
        click.option(
            "--class",
            "seat_class",
            default=None,
            type=click.Choice([c.value for c in SeatClass], case_sensitive=False),
            help="Seat class",
        ),
        click.option(
            "--passengers",
            "-n",
            "passengers",
            default=1,
            type=click.IntRange(1, 4),
            help="Number of tickets (1 to 4)",
        ),
    ]
)

booking_options = _with_options(
    [
        click.option("--train", "train_name", default=None, help="Only book this train"),
        click.option("--coach", default=None, help="Preferred coach (e.g. KA, KHA, GA)"),
        click.option(
            "--seat-pref",
            type=click.Choice(["WINDOW", "AISLE", "ANY"], case_sensitive=False),
            default=None,
            help="Seat placement preference",
        ),
        click.option(
            "--seat-type",
            type=click.Choice(
                ["ANY", "WINDOW", "AISLE", "LOWER_BERTH", "UPPER_BERTH", "CABIN"],
                case_sensitive=False,
            ),
            default=None,
            help="Seat type preference",
        ),
        click.option(
            "--seats",
            default=None,
            help="Desired specific seats (comma-separated, e.g. KA-12,KA-13)",
        ),
        click.option(
            "--auto-open/--no-auto-open",
            "auto_open",
            default=None,
            help="Automatically open payment page in browser",
        ),
        click.option(
            "--browser",
            type=click.Choice(
                ["default", "chrome", "edge", "firefox", "brave"], case_sensitive=False
            ),
            default=None,
            help="Browser to open payment in",
        ),
    ]
)


def _apply_booking_options(
    config: AppConfig,
    passengers,
    train_name,
    coach,
    seat_pref,
    seat_type,
    seats,
    auto_open,
    browser,
):
    """Override the saved config with whatever was given on the command line."""
    config.journey.passengers.count = passengers
    config.selection.minimum_seats = passengers
    if train_name:
        config.preferences.preferred_trains = [train_name]
        config.selection.allow_any_train = False
        config.selection.preferred_departure_window = None  # the train was named explicitly
    if coach:
        config.selection.preferred_coach = coach.upper()
    if coach or seats:
        # A new coach makes the saved seat numbers meaningless.
        config.preferences.preferred_seats = [
            s.strip().upper() for s in (seats or "").split(",") if s.strip()
        ]
    if seat_pref:
        config.selection.seat_preference = seat_pref.upper()
    if seat_type:
        config.selection.seat_type = seat_type.upper()
    if auto_open is not None:
        config.human_checkpoint.auto_open_browser = auto_open
    if browser:
        config.human_checkpoint.payment_browser = browser.lower()


def _make_workflow(app: AppContext) -> BookingWorkflow:
    credentials = None
    if not app.provider.is_simulation:
        credentials = CredentialManager(SecretManager(), app.config.account.username)
    checkpoint = CheckpointHandler(app.config.human_checkpoint)
    if app.config.notifications.app_notifications_enabled:
        notifier = WindowsNotifier(enabled=True)
        checkpoint.on_checkpoint(
            CheckpointType.PAYMENT,
            lambda _kind, ctx: notifier.notify_payment_ready(ctx),
        )
    return BookingWorkflow(
        provider=app.provider,
        repository=app.repository,
        checkpoint_handler=checkpoint,
        config=app.config,
        passengers=load_passengers(app.config_path.parent / "preferences.yaml"),
        credentials=credentials,
    )


async def _run_booking(app: AppContext, request: SearchRequest) -> BookingResult:
    return await _make_workflow(app).run(request)


def _report(result: BookingResult, is_simulation: bool):
    """Print the outcome. Exits with an error unless a booking was made."""
    if result.success:
        title = (
            "Simulated booking complete (no real ticket)" if is_simulation else "Booking confirmed"
        )
        console.print(f"[bold green]{title}. Reference: {result.booking_reference}[/bold green]")
        console.print(f"{result.train_name}, seats {result.seat_info}, fare {result.fare:.0f} BDT")
        return
    if result.status == BookingStatus.PENDING:
        console.print(f"[yellow]Not booked: {result.message}.[/yellow]")
    else:
        console.print(f"[red]Booking failed: {result.message}[/red]")
    raise click.exceptions.Exit(1)


@cli.command()
@click.pass_context
def login(ctx):
    """Check that the saved account can sign in."""

    async def _login():
        creds = CredentialManager(SecretManager(), ctx.obj.config.account.username)
        return await LoginManager(RailwaySession(ctx.obj.provider, creds)).login()

    if not run_async(_login()):
        raise click.ClickException("Login failed")
    simulated = " (simulated)" if ctx.obj.provider.is_simulation else ""
    console.print(f"[green]Successfully logged in{simulated}.[/green]")


@cli.command()
@click.pass_context
def stations(ctx):
    """List available stations."""
    table = Table(title="Available Bangladesh Railway Stations")
    table.add_column("ID", justify="right", style="cyan")
    table.add_column("Code", style="magenta")
    table.add_column("English Name", style="green")
    table.add_column("Bangla Name", style="blue")

    lookup = StationLookup()
    for station in lookup.all_stations():
        table.add_row(str(station.id), station.code, station.name_en, station.name_bn)
    console.print(table)


@cli.command()
@journey_options
@click.pass_context
def search(ctx, from_station, to_station, journey_date, seat_class, passengers):
    """Search for available trains."""
    req = _make_request(from_station, to_station, journey_date, seat_class)
    response = run_async(ctx.obj.provider.search_trains(req))
    if not response.trains:
        console.print(
            f"[yellow]No trains found from {req.from_station} to {req.to_station}.[/yellow]"
        )
        return

    simulated = " (simulated)" if ctx.obj.provider.is_simulation else ""
    table = Table(
        title=(
            f"{req.from_station} to {req.to_station} on {req.journey_date}, "
            f"{passengers} ticket(s){simulated}"
        )
    )
    table.add_column("Train ID", style="cyan")
    table.add_column("Train Name", style="bold green")
    table.add_column("Departure", style="magenta")
    table.add_column("Arrival", style="blue")
    table.add_column("Classes & Availability", style="yellow")
    for train in response.trains:
        classes = [
            f"{c['class_name']}: {c['available_seats']} seats (৳{c['fare']:.0f})"
            for c in train.available_classes
            if train.is_available(c["class_name"], passengers)
        ]
        table.add_row(
            train.train_id,
            train.train_name,
            train.departure_time,
            train.arrival_time,
            ", ".join(classes) or f"No class has {passengers} seat(s)",
        )
    console.print(table)


@cli.command()
@journey_options
@booking_options
@click.pass_context
def watch(ctx, from_station, to_station, journey_date, seat_class, passengers, **options):
    """Monitor availability and start booking when seats are found."""
    app = ctx.obj
    req = _make_request(from_station, to_station, journey_date, seat_class)
    _apply_booking_options(app.config, passengers, **options)
    selector = TrainSelector(
        config=app.config.selection,
        preferences_classes=[req.class_type] if req.class_type else app.config.preferences.classes,
        preferred_trains=app.config.preferences.preferred_trains,
    )
    watcher = AvailabilityWatcher(app.provider, selector, app.config.automation)
    console.print(
        f"[cyan]Watching {req.from_station} to {req.to_station} on {req.journey_date} "
        f"for {passengers} ticket(s), every {app.config.automation.poll_interval_seconds}s. "
        "Press Ctrl+C to stop.[/cyan]"
    )

    async def _watch():
        train = await watcher.watch(req)
        if train is None:
            return None
        console.print(f"[bold green]Seats found on {train.train_name}. Booking...[/bold green]")
        return await _run_booking(app, req)

    result = run_async(_watch())
    if result is None:
        console.print("[yellow]No matching seats found.[/yellow]")
        raise click.exceptions.Exit(1)
    _report(result, app.provider.is_simulation)


@cli.command()
@journey_options
@booking_options
@click.pass_context
def book(ctx, from_station, to_station, journey_date, seat_class, passengers, **options):
    """Book the best matching train now."""
    app = ctx.obj
    req = _make_request(from_station, to_station, journey_date, seat_class)
    _apply_booking_options(app.config, passengers, **options)
    console.print(
        f"[cyan]Booking {passengers} ticket(s), {req.from_station} to {req.to_station} "
        f"on {req.journey_date}...[/cyan]"
    )
    _report(run_async(_run_booking(app, req)), app.provider.is_simulation)


@cli.command("coach-seats")
@click.option("--coach", default="KA", help="Coach identifier (e.g. KA, KHA, GA)")
@click.option(
    "--class", "seat_class", default="SNIGDHA", help="Seat class (e.g. SNIGDHA, S_CHAIR, AC_B)"
)
@click.pass_context
def coach_seats(ctx, coach, seat_class):
    """View interactive visual coach layout with booked and unbooked seats."""

    async def _view():
        coach_code = coach.upper().strip()
        console.print(
            f"[bold cyan]Fetching Seat Map for Coach {coach_code} ({seat_class})...[/bold cyan]\n"
        )
        seats = await ctx.obj.provider.get_seats(
            train_id="1", class_name=seat_class, journey_date=now_bd().date(), coach=coach_code
        )

        table = Table(
            title=f"Coach {coach_code} Seat Availability Map ({seat_class})", show_lines=True
        )
        table.add_column("Row", justify="center", style="bold cyan")
        table.add_column("Window (A)", justify="center")
        table.add_column("Aisle (B)", justify="center")
        table.add_column("|| Walkway ||", justify="center", style="dim")
        table.add_column("Aisle (C)", justify="center")
        table.add_column("Window (D)", justify="center")

        # Group by row
        rows = {}
        for s in seats:
            rows.setdefault(s.row, {})[s.column] = s

        def format_seat(seat):
            if not seat:
                return " - "
            if not seat.is_available:
                return f"[red][X] {seat.seat_number}[/red]\n[dim red](Booked)[/dim red]"
            return f"[bold green][✓] {seat.seat_number}[/bold green]\n[green](Available)[/green]"

        for r_num in sorted(rows.keys()):
            r = rows[r_num]
            table.add_row(
                f"Row {r_num}",
                format_seat(r.get("A")),
                format_seat(r.get("B")),
                "🚶",
                format_seat(r.get("C")),
                format_seat(r.get("D")),
            )

        console.print(table)
        unbooked_count = sum(1 for s in seats if s.is_available)
        booked_count = sum(1 for s in seats if not s.is_available)
        console.print(
            f"\n[green]🟢 Unbooked (Available): {unbooked_count}[/green] | "
            f"[red]🔴 Booked (Occupied): {booked_count}[/red] | Total: {len(seats)}"
        )

    run_async(_view())


@cli.command()
@click.pass_context
def status(ctx):
    """Show the mode, account and journey in use."""
    app = ctx.obj
    journey = app.config.journey
    expired = " [red](in the past)[/red]" if journey.date < now_bd().date() else ""
    mode = "simulation" if app.provider.is_simulation else "live (not implemented yet, use --mock)"
    console.print(f"Mode: {mode}")
    console.print(f"Account: {mask_value(app.config.account.username) or 'not set'}")
    console.print(
        f"Saved journey: {journey.from_station} to {journey.to_station} on {journey.date}{expired}"
    )
    console.print(f"Recorded bookings: {len(app.repository.get_all_bookings())}")


@cli.command()
@click.pass_context
def bookings(ctx):
    """List all bookings."""
    table = Table(title="Recorded Bookings")
    table.add_column("ID", justify="right", style="cyan")
    table.add_column("Reference", style="bold green")
    table.add_column("Train", style="magenta")
    table.add_column("Seats", style="yellow")
    table.add_column("Status", style="blue")
    table.add_column("Created", style="white")

    records = ctx.obj.repository.get_all_bookings()
    if not records:
        console.print("[yellow]No bookings found in database.[/yellow]")
        return

    for b in records:
        table.add_row(
            str(b.id),
            b.booking_reference or "N/A",
            b.train_name,
            b.seat_info,
            b.status,
            to_bd(b.created_at).strftime("%Y-%m-%d %H:%M") if b.created_at else "",
        )
    console.print(table)


@cli.group()
@click.pass_context
def config(ctx):
    """Configuration management."""
    pass


@config.command("set-password")
@click.pass_context
def set_password(ctx):
    """Securely store railway account password in OS Credential Manager."""
    username = ctx.obj.config.account.username or input("Enter Railway Username (Mobile): ")
    password = getpass.getpass("Enter Railway Password: ")
    if not username or not password:
        raise click.ClickException("Username and password are both required")
    CredentialManager(SecretManager()).store_credentials(username, password)
    console.print(f"[green]Password stored securely in OS Credential Store for {username}.[/green]")


@config.command("show")
@click.pass_context
def show_config(ctx):
    """Show current configuration (sensitive values masked)."""
    raw_dict = ctx.obj.config.model_dump()
    redacted = redact_dict(raw_dict)
    console.print(json.dumps(redacted, indent=2, default=str))


@cli.command()
@click.option("--host", default="127.0.0.1", help="Host address to bind to")
@click.option("--port", default=8000, help="Port to run web dashboard on")
@click.pass_context
def dashboard(ctx, host, port):
    """Start the web dashboard (simulation only)."""
    from bdrailway_bot.web.app import run_dashboard

    console.print(f"[bold green]Dashboard (simulation) at http://{host}:{port}[/bold green]")
    run_dashboard(host=host, port=port, config_path=ctx.obj.config_path)


def _check_origins(_ctx, _param, value):
    from bdrailway_bot.agent.server import check_origin

    try:
        return [check_origin(origin) for origin in value]
    except ValueError as e:
        raise click.BadParameter(str(e)) from e


@cli.command()
@click.option(
    "--allow-origin",
    "origins",
    multiple=True,
    required=True,
    callback=_check_origins,
    help="Address of the website that may use the agent, e.g. https://example.com",
)
@click.option("--port", default=8765, type=click.IntRange(1024, 65535), help="Port on 127.0.0.1")
@click.pass_context
def agent(ctx, origins, port):
    """Let the website use this tool, on this computer only.

    Real browser by default. Use 'bdrail --mock agent ...' to simulate.
    """
    import uvicorn

    from bdrailway_bot.agent.runner import AgentRunner, SimulatedRailway
    from bdrailway_bot.agent.server import Pairing, create_app

    app = ctx.obj
    credentials = None
    if app.provider.is_simulation:
        provider = SimulatedRailway()
    else:
        provider = app.provider
        if not isinstance(provider, PlaywrightRailwayClient):
            provider = PlaywrightRailwayClient(browser_config=app.config.browser)
        provider.open_time = None  # The agent waits for the opening itself.
        credentials = CredentialManager(SecretManager(), app.config.account.username)
    runner = AgentRunner(
        provider,
        credentials,
        poll_seconds=app.config.automation.poll_interval_seconds,
        notifier=WindowsNotifier(enabled=app.config.notifications.app_notifications_enabled),
    )
    if not provider.is_simulation:
        provider.set_status_listener(runner.report)

    mode = "SIMULATION: seats are invented" if provider.is_simulation else "real browser"
    console.print(f"[bold]RailPilot agent on http://127.0.0.1:{port}[/bold] ({mode})")
    console.print(f"Allowed website: {', '.join(origins)}")
    console.print("Keep this window open. Press Ctrl+C to quit.")
    pairing = Pairing(
        lambda code: console.print(
            f"Pairing code: [bold yellow]{code[:4]} {code[4:]}[/bold yellow]", highlight=False
        )
    )
    uvicorn.run(
        create_app(runner, pairing, origins, port),
        host="127.0.0.1",
        port=port,
        log_level="warning",
        server_header=False,
    )


@cli.command()
def desktop():
    """Open the RailPilot Windows app."""
    # Copies built before the new name are still called RailSeatHelper.exe.
    names = (WINDOWS_APP, WINDOWS_APP.with_name("RailSeatHelper.exe"))
    windows_app = next((path for path in names if path.exists()), None)
    if windows_app is None:
        raise click.ClickException(
            "RailPilot.exe is not built. Run: python windows_app/build_windows_exe.py"
        )
    subprocess.Popen([str(windows_app)])


if __name__ == "__main__":
    cli()
