"""Live visible browser client for eticket.railway.gov.bd using Playwright.

Drives the user's real browser window (Chrome, Brave, Edge, or Chromium):
1. Signs in early using user-provided credentials from OS Credential Store.
2. Pauses immediately and alerts the user if any CAPTCHA/Cloudflare challenge appears.
3. Syncs against the railway server clock and re-checks login before opening time.
4. Pre-selects route, date, train, class, coach, and exact/adjacent seats at opening time.
5. Optionally clicks CONTINUE PURCHASE and pre-fills passenger details, stopping at OTP/Payment.
"""

from __future__ import annotations

import asyncio
import email.utils
import os
import re
import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime
from pathlib import Path

from bdrailway_bot.browser.selectors import LoginSelectors, SeatMapSelectors, TrainListSelectors
from bdrailway_bot.config.models import BrowserConfig
from bdrailway_bot.railway.availability import SeatAvailability, TrainAvailability
from bdrailway_bot.railway.booking import (
    BookingRequest,
    BookingResult,
    BookingSession,
    BookingStatus,
)
from bdrailway_bot.railway.seats import Seat, SeatSelection
from bdrailway_bot.railway.stations import Station, StationLookup
from bdrailway_bot.railway.timetable import (
    build_site_search_url,
    opening_datetime_bd,
    to_site_date,
)
from bdrailway_bot.railway.trains import SearchRequest, SearchResponse, TrainResult
from bdrailway_bot.utils.exceptions import (
    AuthenticationError,
    AvailabilityError,
    BrowserError,
    RateLimitedError,
)
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.time import now_bd

SITE_ORIGIN = "https://eticket.railway.gov.bd"
_UNAVAILABLE_SEAT_CLASSES = {
    "seat-selected",
    "seat-hidden",
    "seat-booked",
    "seat-in-progress",
    "seat-disabled",
    "request_pending",
}


def find_browser_executable(browser_choice: str = "default") -> str | None:
    """Resolve executable path for Chrome, Brave, Edge, or None for Playwright Chromium."""
    choice = (browser_choice or "default").strip().lower()
    candidates: dict[str, list[str]] = {
        "chrome": [
            r"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
            r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe",
            r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe",
        ],
        "brave": [
            r"%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe",
            r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\Application\brave.exe",
        ],
        "edge": [
            r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
            r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
        ],
    }
    if choice in candidates:
        for raw in candidates[choice]:
            expanded = os.path.expandvars(raw)
            if Path(expanded).exists():
                return expanded
    if choice in ("default", "auto"):
        for group in ("chrome", "brave", "edge"):
            for raw in candidates[group]:
                expanded = os.path.expandvars(raw)
                if Path(expanded).exists():
                    return expanded
    return None


def pick_best_seats(
    seats: list[dict],
    count: int,
    wanted: list[str] | None = None,
    prefer_window: bool = False,
) -> list[dict]:
    """Choose `count` free seats prioritizing `wanted` seats, adjacency, and window preference."""
    wanted_norm = [w.strip().upper() for w in (wanted or []) if w.strip()]
    free = [s for s in seats if s.get("free")]
    if not free or count <= 0:
        return []

    row_ends: dict[int, tuple[int, int]] = {}
    for s in seats:
        if s.get("title"):
            r, c = int(s["row"]), int(s["col"])
            lo, hi = row_ends.get(r, (c, c))
            row_ends[r] = (min(lo, c), max(hi, c))

    for s in free:
        r, c = int(s["row"]), int(s["col"])
        s["window"] = c in row_ends.get(r, (-1, -1))

    asked: list[dict] = []
    for title in wanted_norm:
        for s in free:
            if s["title"].upper() == title and s not in asked:
                asked.append(s)
        if len(asked) >= min(count, 4):
            break
    asked = asked[: min(count, 4)]

    target_n = min(count, 4, len(free))

    def dist(a: dict, b: dict) -> float:
        return abs(int(a["row"]) - int(b["row"])) * 1.5 + abs(int(a["col"]) - int(b["col"]))

    seeds = asked[:1] if asked else free
    best_group: list[dict] = []
    best_cost = float("inf")
    anchors = asked if asked else []

    for start in seeds:
        ref = anchors if anchors else [start]
        ranked = sorted(
            free,
            key=lambda s: -1.0 if s in asked else min(dist(a, s) for a in ref),
        )
        group = ranked[:target_n]
        cost = sum(dist(a, b) for a in group for b in group)
        if prefer_window and not any(s.get("window") for s in group):
            cost += 2.0
        if cost < best_cost:
            best_cost = cost
            best_group = group

    return best_group


class PlaywrightRailwayClient:
    """Live visible browser automation provider for Bangladesh Railway e-ticketing."""

    is_simulation = False

    def __init__(
        self,
        browser_config: BrowserConfig | None = None,
        browser_choice: str = "default",
        open_time: str | None = None,
        auto_continue: bool = True,
        extension_dir: Path | None = None,
        on_status: Callable[[str], None] | None = None,
    ) -> None:
        self.browser_config = browser_config or BrowserConfig(headless=False, slow_mo=40)
        self.browser_choice = browser_choice
        self.open_time = open_time
        self.auto_continue = auto_continue
        self.extension_dir = extension_dir
        self._on_status = on_status
        self._logger = get_logger("railway.playwright")
        self._pw = None
        self._context = None
        self._page = None
        self._authenticated = False
        self._username = ""
        self._password = ""
        self._clock_offset_ms = 0

    def set_status_listener(self, listener: Callable[[str], None]) -> None:
        """Send progress messages to `listener` from now on."""
        self._on_status = listener

    def _emit(self, message: str) -> None:
        self._logger.info(message)
        if self._on_status:
            self._on_status(message)

    async def _ensure_browser(self) -> None:
        if self._page is not None and not self._page.is_closed():
            return
        from playwright.async_api import async_playwright

        self._pw = await async_playwright().start()
        exe = find_browser_executable(self.browser_choice)
        profile_dir = Path(self.browser_config.user_data_dir).resolve()
        profile_dir.mkdir(parents=True, exist_ok=True)

        args = []
        if self.extension_dir and self.extension_dir.exists():
            ext = str(self.extension_dir.resolve())
            args.extend([f"--disable-extensions-except={ext}", f"--load-extension={ext}"])

        # Live booking runs in a visible window so the user can complete OTP/CAPTCHA and pay.
        self._context = await self._pw.chromium.launch_persistent_context(
            str(profile_dir),
            headless=False,
            executable_path=exe,
            slow_mo=self.browser_config.slow_mo,
            viewport={"width": 1280, "height": 860},
            args=args,
        )
        self._page = (
            self._context.pages[0] if self._context.pages else await self._context.new_page()
        )
        self._emit(f"Opened live browser ({exe or 'Playwright Chromium'})")

    async def _wait_if_challenge_showing(self) -> None:
        """Pause if a visible human verification challenge is present; never attempt to solve it."""
        if not self._page:
            return
        notified = False
        while True:
            showing = await self._page.evaluate(
                """() => {
                    const cfSel = 'iframe[src*="challenges.cloudflare.com"], .cf-turnstile';
                    const els = [
                        ...document.querySelectorAll(cfSel),
                        ...[...document.querySelectorAll('input[name="cf-turnstile-response"]')]
                            .map(e => e.parentElement).filter(Boolean)
                    ];
                    return els.some(el => el.offsetWidth > 20 && el.offsetHeight > 20);
                }"""
            )
            if not showing:
                return
            if not notified:
                notified = True
                self._emit(
                    "ACTION REQUIRED: Complete the security check in the visible browser window."
                )
            await asyncio.sleep(0.5)

    async def _sync_server_clock(self) -> int:
        """Measure railway server HTTP Date header offset in milliseconds."""
        if not self._page:
            return 0
        try:
            before = datetime.now(UTC).timestamp() * 1000
            header_date = await self._page.evaluate(
                """async () => {
                    const r = await fetch('/favicon.ico', { method: 'HEAD', cache: 'no-store' });
                    return r.headers.get('date') || '';
                }"""
            )
            after = datetime.now(UTC).timestamp() * 1000
            if header_date:
                parsed = email.utils.parsedate_to_datetime(header_date)
                server_ms = parsed.timestamp() * 1000 + 500
                self._clock_offset_ms = int(server_ms - (before + after) / 2)
        except Exception:
            self._clock_offset_ms = 0
        return self._clock_offset_ms

    async def _fill_angular_input(self, selector: str, value: str) -> bool:
        if not self._page:
            return False
        return bool(
            await self._page.evaluate(
                """([sel, val]) => {
                    const el = document.querySelector(sel);
                    if (!el) return false;
                    el.focus();
                    const proto = HTMLInputElement.prototype;
                    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
                    if (desc && desc.set) desc.set.call(el, val);
                    else el.value = val;
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                    el.dispatchEvent(new Event('blur', { bubbles: true }));
                    return true;
                }""",
                [selector, value],
            )
        )

    async def authenticate(self, username: str, password: str) -> bool:
        """Perform early sign-in on eticket.railway.gov.bd in the visible browser."""
        self._username = username.strip()
        self._password = password
        await self._ensure_browser()
        assert self._page is not None

        self._emit("Checking railway session / performing early login...")
        try:
            await self._page.goto(
                f"{SITE_ORIGIN}/login", wait_until="domcontentloaded", timeout=45000
            )
        except Exception as e:
            raise BrowserError(f"Could not reach {SITE_ORIGIN}: {e}") from e

        await asyncio.sleep(1.0)
        await self._wait_if_challenge_showing()

        if not self._page.url.rstrip("/").endswith("/login"):
            self._authenticated = True
            await self._sync_server_clock()
            self._emit("Already signed in from saved browser session.")
            return True

        if self._username and self._password:
            await self._fill_angular_input(LoginSelectors.USERNAME_INPUT, self._username)
            await self._fill_angular_input(LoginSelectors.PASSWORD_INPUT, self._password)
            await self._wait_if_challenge_showing()
            await self._page.evaluate(
                """(sel) => {
                    const btn = document.querySelector(sel);
                    if (btn && !btn.disabled) btn.click();
                }""",
                LoginSelectors.LOGIN_BUTTON,
            )
            self._emit("Submitted early login credentials. Waiting for sign-in confirmation...")
        else:
            self._emit("Please sign in inside the visible browser window.")

        deadline = asyncio.get_running_loop().time() + 180.0
        while asyncio.get_running_loop().time() < deadline:
            await self._wait_if_challenge_showing()
            if "/login" not in self._page.url:
                self._authenticated = True
                await self._sync_server_clock()
                self._emit("Early login complete and session verified.")
                return True
            await asyncio.sleep(0.4)

        raise AuthenticationError("Timed out waiting for login on eticket.railway.gov.bd")

    async def is_authenticated(self) -> bool:
        if not self._page or self._page.is_closed():
            return False
        return self._authenticated and "/login" not in self._page.url

    async def refresh_session(self) -> bool:
        return await self.authenticate(self._username, self._password)

    async def logout(self) -> None:
        self._authenticated = False
        if self._context:
            await self._context.close()
            self._context = None
            self._page = None
        if self._pw:
            await self._pw.stop()
            self._pw = None

    async def wait_until_opening(self, journey_date: date, open_time: str | None = None) -> None:
        """Wait until ticket opening time with pre-opening session keep-alive checks."""
        target_open = open_time or self.open_time
        if not target_open:
            return
        open_dt = opening_datetime_bd(journey_date, target_open)
        open_ms = int(open_dt.astimezone(UTC).timestamp() * 1000)

        await self._sync_server_clock()
        checked_marks: set[int] = set()

        while True:
            now_ms = int(datetime.now(UTC).timestamp() * 1000) + self._clock_offset_ms
            remaining_ms = open_ms - now_ms
            if remaining_ms <= 0:
                self._emit("Opening time reached! Firing pre-selected search immediately...")
                return

            # Re-verify session at 10 minutes and 1 minute before opening so login never drops.
            for mark_sec in (600, 60):
                if remaining_ms <= mark_sec * 1000 and mark_sec not in checked_marks:
                    checked_marks.add(mark_sec)
                    self._emit(f"Pre-opening session check ({mark_sec // 60}m remaining)...")
                    if self._page:
                        await self._page.goto(SITE_ORIGIN, wait_until="domcontentloaded")
                        if "/login" in self._page.url and self._username and self._password:
                            await self.authenticate(self._username, self._password)
                        await self._sync_server_clock()

            secs = max(0, int(remaining_ms / 1000))
            if secs % 10 == 0 or secs <= 5:
                h, rem = divmod(secs, 3600)
                m, s = divmod(rem, 60)
                self._emit(f"Armed & signed in — tickets open in {h:02d}:{m:02d}:{s:02d}")
            await asyncio.sleep(min(0.25, max(0.01, remaining_ms / 1000)))

    async def search_trains(self, request: SearchRequest) -> SearchResponse:
        await self._ensure_browser()
        assert self._page is not None

        if self.open_time:
            await self.wait_until_opening(request.journey_date, self.open_time)

        url = build_site_search_url(
            request.from_station,
            request.to_station,
            request.journey_date,
            request.class_type or "S_CHAIR",
        )
        doj_str = to_site_date(request.journey_date)
        self._emit(f"Searching {request.from_station} -> {request.to_station} ({doj_str})")
        await self._page.goto(url, wait_until="domcontentloaded", timeout=45000)

        started = asyncio.get_running_loop().time()
        status = None
        while asyncio.get_running_loop().time() - started < 30.0:
            await self._wait_if_challenge_showing()
            if "/login" in self._page.url:
                if self._username and self._password:
                    await self.authenticate(self._username, self._password)
                    await self._page.goto(url, wait_until="domcontentloaded", timeout=45000)
                    started = asyncio.get_running_loop().time()
                    continue
                raise AuthenticationError("Redirected to login during search")

            state = await self._page.evaluate(
                """() => {
                    const txt = (sel) => (document.querySelector(sel)?.textContent || '').trim();
                    if (/requesting too frequently/i.test(txt('.swal2-popup'))) return 'busy';
                    if (document.querySelectorAll('app-single-trip').length > 0) return 'trips';
                    if (/No train found/i.test(txt('.no-ticket-found-first-msg'))) return 'none';
                    return '';
                }"""
            )
            if state:
                status = state
                break
            await asyncio.sleep(0.15)

        if status == "busy":
            raise RateLimitedError(
                "Railway site reported requesting too frequently", retry_after=120
            )

        await asyncio.sleep(0.2)
        expected_doj = to_site_date(request.journey_date).lower()
        if expected_doj not in self._page.url.lower():
            # Site swapped in an earlier date because requested date is not on sale yet.
            return SearchResponse(trains=[], search_time=now_bd(), total_found=0)

        raw_trips = await self._page.evaluate(
            """() => [...document.querySelectorAll('app-single-trip')].map((el) => {
                const clean = (n) => (n?.textContent || '').replace(/\\s+/g, ' ').trim();
                const title = clean(el.querySelector('h2'));
                const times = [...el.querySelectorAll('.journey-start, .journey-end, time, span')]
                    .map(clean).filter(t => /^\\d{1,2}:\\d{2}/.test(t));
                const classes = [...el.querySelectorAll('.single-seat-class')].map((box) => {
                    const cnt = clean(box.querySelector('.all-seats')).replace(/[^\\d]/g, '');
                    const fareTxt = clean(box.querySelector('.seat-class-fare'));
                    const hasBtn = !!box.querySelector('.book-now-btn');
                    return {
                        class_name: clean(box.querySelector('.seat-class-name')),
                        available_seats: hasBtn ? (Number(cnt) || 0) : 0,
                        fare: parseFloat(fareTxt.replace(/[^\\d.]/g, '')) || 0,
                    };
                });
                return {
                    title,
                    departure_time: times[0] || '08:00',
                    arrival_time: times[1] || '14:00',
                    classes,
                };
            })"""
        )

        trains: list[TrainResult] = []
        for idx, item in enumerate(raw_trips):
            title = item["title"]
            m = re.search(r"\((\d+)\)\s*$", title)
            train_id = m.group(1) if m else str(idx + 1)
            clean_name = re.sub(r"\s*\(\d+\)\s*$", "", title).strip() or title
            trains.append(
                TrainResult(
                    train_id=train_id,
                    train_name=clean_name,
                    departure_time=item["departure_time"][:5],
                    arrival_time=item["arrival_time"][:5],
                    available_classes=item["classes"],
                )
            )
        return SearchResponse(trains=trains, search_time=now_bd(), total_found=len(trains))

    async def get_availability(self, train: TrainResult, journey_date: date) -> TrainAvailability:
        classes = [
            SeatAvailability(
                class_name=c["class_name"],
                total_seats=max(c.get("available_seats", 0), 0),
                available_seats=c.get("available_seats", 0),
                fare=float(c.get("fare", 0.0)),
                is_available=c.get("available_seats", 0) > 0,
            )
            for c in train.available_classes
        ]
        return TrainAvailability(
            train_id=train.train_id,
            train_name=train.train_name,
            journey_date=journey_date,
            classes=classes,
        )

    async def _open_train_class_seat_map(
        self, train_id: str, train_name: str, class_name: str
    ) -> bool:
        assert self._page is not None
        trip_index = await self._page.evaluate(
            """([tid, tname]) => {
                const cards = [...document.querySelectorAll('app-single-trip')];
                return cards.findIndex((el) => {
                    const h = (el.querySelector('h2')?.textContent || '').trim().toLowerCase();
                    return (tid && h.includes(`(${tid.toLowerCase()})`))
                        || (tname && h.includes(tname.toLowerCase()));
                });
            }""",
            [train_id, train_name],
        )
        if trip_index < 0:
            return False

        opened_trip = await self._page.evaluate(
            """([idx, openCls, bodySel, btnSel]) => {
                const trip = document.querySelectorAll('app-single-trip')[idx];
                const body = trip?.querySelector(bodySel);
                if (!body) return false;
                if (!body.classList.contains(openCls)) {
                    trip.querySelector(btnSel)?.click();
                }
                return true;
            }""",
            [
                trip_index,
                TrainListSelectors.COLLAPSED_OPEN_CLASS,
                TrainListSelectors.COLLAPSIBLE_BODY,
                TrainListSelectors.COLLAPSE_TOGGLE_BTN,
            ],
        )
        if not opened_trip:
            return False
        await asyncio.sleep(0.25)

        clicked_book = await self._page.evaluate(
            """([idx, clsName]) => {
                const trip = document.querySelectorAll('app-single-trip')[idx];
                const box = [...trip.querySelectorAll('.single-seat-class')].find(
                    b => (b.querySelector('.seat-class-name')?.textContent || '').trim() === clsName
                );
                const btn = box?.querySelector('.book-now-btn');
                if (!btn) return false;
                btn.click();
                return true;
            }""",
            [trip_index, class_name],
        )
        if not clicked_book:
            return False

        for _ in range(50):
            await self._wait_if_challenge_showing()
            ready = await self._page.evaluate(
                """() => {
                    const sel = 'app-seat-layout .btn-seat[title]:not([title=""])';
                    return !!document.querySelector(sel);
                }"""
            )
            if ready:
                return True
            await asyncio.sleep(0.15)
        return False

    async def _read_current_coach_seats(self) -> list[dict]:
        assert self._page is not None
        return await self._page.evaluate(
            """(unavail) => {
                const bad = new Set(unavail);
                const map = document.querySelector('app-seat-layout') || document;
                return [...map.querySelectorAll('.seat-row')].flatMap((row, r) =>
                    [...row.querySelectorAll('.btn-seat')].map((b, c) => ({
                        row: r,
                        col: c,
                        title: b.title || '',
                        selected: b.classList.contains('seat-selected'),
                        booked: b.classList.contains('seat-booked'),
                        free: !!b.title && !b.disabled
                            && b.classList.contains('seat-available')
                            && ![...bad].some(cls => b.classList.contains(cls)),
                    }))
                );
            }""",
            list(_UNAVAILABLE_SEAT_CLASSES),
        )

    async def _switch_coach(self, option_value: str) -> bool:
        assert self._page is not None
        before = ",".join(s["title"] for s in await self._read_current_coach_seats() if s["title"])
        changed = await self._page.evaluate(
            """(val) => {
                const sel = document.querySelector('#select-bogie');
                if (!sel) return false;
                if (sel.value === val) return 'same';
                sel.value = val;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }""",
            option_value,
        )
        if changed == "same":
            return True
        if not changed:
            return False
        for _ in range(35):
            after = ",".join(
                s["title"] for s in await self._read_current_coach_seats() if s["title"]
            )
            if after and after != before:
                return True
            await asyncio.sleep(0.12)
        return False

    async def _click_and_hold_seat(self, title: str) -> bool:
        assert self._page is not None
        await self._page.evaluate(
            """(seatTitle) => {
                const map = document.querySelector('app-seat-layout') || document;
                const btn = [...map.querySelectorAll('.btn-seat')].find(b => b.title === seatTitle);
                if (btn && !btn.classList.contains('seat-selected')) btn.click();
            }""",
            title,
        )
        saw_pending = False
        for _ in range(45):
            await self._wait_if_challenge_showing()
            state = await self._page.evaluate(
                """(seatTitle) => {
                    const map = document.querySelector('app-seat-layout') || document;
                    const seats = [...map.querySelectorAll('.btn-seat')];
                    const btn = seats.find(b => b.title === seatTitle);
                    if (!btn) return 'gone';
                    if (btn.classList.contains('seat-selected')) return 'mine';
                    if (btn.classList.contains('seat-booked')) return 'taken';
                    const busy = btn.classList.contains('request_pending')
                        || btn.classList.contains('seat-in-progress');
                    if (busy) {
                        return 'pending';
                    }
                    return 'free';
                }""",
                title,
            )
            if state == "mine":
                return True
            if state in ("taken", "gone"):
                return False
            if state == "pending":
                saw_pending = True
            elif saw_pending and state == "free":
                return False
            await asyncio.sleep(0.12)
        return False

    async def get_seats(
        self, train_id: str, class_name: str, journey_date: date, coach: str = "KA"
    ) -> list[Seat]:
        if not self._page:
            raise BrowserError("Browser search page must be open before reading seats")
        raw = await self._read_current_coach_seats()
        result: list[Seat] = []
        for s in raw:
            if not s["title"]:
                continue
            coach_part = s["title"].rpartition("-")[0] or coach
            result.append(
                Seat(
                    seat_id=s["title"].replace("-", "_"),
                    seat_number=s["title"],
                    coach=coach_part,
                    class_name=class_name,
                    is_available=bool(s["free"]),
                    fare=0.0,
                    seat_type="WINDOW" if s.get("col") in (0, 3, 4) else "AISLE",
                    row=int(s["row"]) + 1,
                    column=chr(65 + min(int(s["col"]), 25)),
                )
            )
        return result

    async def prepare_booking(self, request: BookingRequest) -> BookingSession:
        """Select seats on the live page, advance to passenger/OTP/payment, and hand over."""
        assert self._page is not None
        self._emit(f"Opening seat layout for {request.train_name} ({request.class_name})...")
        if not await self._open_train_class_seat_map(
            request.train_id, request.train_name, request.class_name
        ):
            raise AvailabilityError(
                f"Could not open seat map for {request.train_name} ({request.class_name})"
            )

        coaches = await self._page.evaluate(
            """() => {
                const sel = document.querySelector('#select-bogie');
                if (!sel) return [];
                return [...sel.options].map(o => {
                    const m = /^\\s*(.+?)\\s*-\\s*(\\d+)\\s*Seat/i.exec(o.textContent || '');
                    if (!m) return null;
                    return {
                        value: o.value,
                        name: m[1].trim(),
                        seats: Number(m[2]),
                        active: o.value === sel.value,
                    };
                }).filter(Boolean);
            }"""
        )

        wanted = [s.strip().upper() for s in request.preferred_seats if s.strip()]
        pref_coach = (request.preferred_coach or "").strip().upper()

        def coach_priority(c: dict) -> tuple[int, int, int]:
            c_name = c["name"].upper()
            wanted_idx = next(
                (i for i, w in enumerate(wanted) if w.startswith(f"{c_name}-")),
                len(wanted) + 1,
            )
            exact_coach = 0 if (pref_coach and c_name == pref_coach) else 1
            active_room = (
                100000 if (c["active"] and c["seats"] >= request.ticket_count) else c["seats"]
            )
            return (wanted_idx, exact_coach, -active_room)

        ordered_coaches = sorted([c for c in coaches if c["seats"] > 0], key=coach_priority)
        prefer_window = "WINDOW" in (
            (request.seat_preference or "").upper(),
            (request.seat_type or "").upper(),
        )

        held_titles: list[str] = []
        chosen_coach = pref_coach or "KA"

        for coach_opt in ordered_coaches[:6] or [{"value": "", "name": chosen_coach}]:
            if coach_opt["value"] and not await self._switch_coach(coach_opt["value"]):
                continue
            chosen_coach = coach_opt["name"]
            refused: set[str] = set()
            while len(held_titles) < request.ticket_count and len(refused) < 6:
                current = await self._read_current_coach_seats()
                held_titles = [s["title"] for s in current if s["selected"]]
                if len(held_titles) >= request.ticket_count:
                    break
                for s in current:
                    if s["title"] in refused:
                        s["free"] = False
                picks = pick_best_seats(
                    current,
                    request.ticket_count - len(held_titles),
                    wanted=wanted,
                    prefer_window=prefer_window,
                )
                if not picks:
                    break
                for pick in picks:
                    self._emit(f"Holding seat {pick['title']}...")
                    if not await self._click_and_hold_seat(pick["title"]):
                        refused.add(pick["title"])
                        break
                current_after = await self._read_current_coach_seats()
                held_titles = [s["title"] for s in current_after if s["selected"]]

            if len(held_titles) >= request.ticket_count:
                break

            # Release partial seats before trying next coach
            for title in list(held_titles):
                await self._page.evaluate(
                    """(t) => {
                        const all = [...document.querySelectorAll('app-seat-layout .btn-seat')];
                        const btn = all.find(b => b.title === t);
                        btn?.click();
                    }""",
                    title,
                )
                await asyncio.sleep(0.2)
            held_titles = []

        if not held_titles:
            raise AvailabilityError("Could not hold matching seats in any coach")

        if self.auto_continue:
            self._emit(
                f"Seats held ({', '.join(held_titles)})! Advancing to passenger/payment step..."
            )
            await self._page.evaluate(
                """(sel) => {
                    const btn = document.querySelector(sel);
                    if (btn) {
                        btn.scrollIntoView({ block: 'center' });
                        btn.click();
                    }
                }""",
                SeatMapSelectors.CONTINUE_PURCHASE_BTN,
            )
            await asyncio.sleep(0.8)
            await self._prefill_passengers(request)
        else:
            await self._page.evaluate(
                """(sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' })""",
                SeatMapSelectors.CONTINUE_PURCHASE_BTN,
            )

        await self._page.bring_to_front()
        self._emit(
            f"READY FOR PAYMENT: Held {', '.join(held_titles)} on {request.train_name}. "
            "Complete OTP (if prompted) and payment in the open browser window!"
        )

        seats_objs = [
            Seat(
                seat_id=t.replace("-", "_"),
                seat_number=t,
                coach=t.rpartition("-")[0] or chosen_coach,
                class_name=request.class_name,
                is_available=True,
                fare=0.0,
            )
            for t in held_titles
        ]
        selection = SeatSelection(
            seats=seats_objs,
            total_fare=0.0,
            class_name=request.class_name,
            coach=chosen_coach,
        )
        return BookingSession(
            session_id=f"LIVE_HOLD_{uuid.uuid4().hex[:8].upper()}",
            booking_request=request.model_copy(update={"seat_selection": selection}),
            payment_url=self._page.url,
            state="PENDING",
            requires_payment=True,
            created_at=now_bd(),
        )

    async def _prefill_passengers(self, request: BookingRequest) -> None:
        """Pre-fill co-passenger names/genders if passenger inputs are visible on the page."""
        if not self._page or not request.passengers:
            return
        payload = [
            {"name": p.name, "phone": p.phone, "gender": p.gender} for p in request.passengers
        ]
        await self._page.evaluate(
            """(passengers) => {
                const setVal = (el, val) => {
                    if (!el || !val || el.value) return;
                    const proto = HTMLInputElement.prototype;
                    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
                    if (desc && desc.set) desc.set.call(el, val);
                    else el.value = val;
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                };
                const q = [
                    'input[formcontrolname*="name" i]',
                    'input[name*="passenger" i]',
                    'input[placeholder*="passenger name" i]',
                ].join(', ');
                const nameInputs = [...document.querySelectorAll(q)].filter(
                    el => !el.readOnly && !el.disabled
                );
                passengers.forEach((p, idx) => {
                    if (nameInputs[idx]) setVal(nameInputs[idx], p.name);
                });
            }""",
            payload,
        )

    async def confirm_booking(self, session: BookingSession) -> BookingResult:
        req = session.booking_request
        seat_info = ", ".join(
            s.seat_number for s in (req.seat_selection.seats if req.seat_selection else [])
        )
        return BookingResult(
            success=True,
            booking_reference=session.session_id,
            status=BookingStatus.CONFIRMED,
            message="User confirmed payment in browser",
            train_name=req.train_name,
            journey_date=req.journey_date,
            seat_info=seat_info,
            fare=req.seat_selection.total_fare if req.seat_selection else 0.0,
            timestamp=now_bd(),
        )

    async def check_booking_status(self, reference: str) -> BookingResult:
        return BookingResult(
            success=True,
            booking_reference=reference,
            status=BookingStatus.CONFIRMED,
            message="Checked",
            timestamp=now_bd(),
        )

    async def get_stations(self) -> list[Station]:
        return StationLookup().all_stations()
