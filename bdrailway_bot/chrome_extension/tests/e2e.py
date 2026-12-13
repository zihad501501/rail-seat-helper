"""Runs the real extension against tests/fake_site.html. All other network access is blocked.

Usage: python tests/e2e.py [path to chrome.exe from Playwright's Chromium]
"""
import json
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from email.utils import formatdate
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
EXT = HERE.parent
SITE = "https://eticket.railway.gov.bd"
BD = timezone(timedelta(hours=6))
PAGE = (HERE / "fake_site.html").read_text(encoding="utf8")

TURNA = {"name": "TURNA (742)", "classes": {"F_BERTH": {"KA": ["oo.oo", "xx.oo"]}, "S_CHAIR": {"JA": ["ooooo"]}}}
SONAR = {"name": "SONAR BANGLA EXPRESS (788)", "classes": {"S_CHAIR": {"KA": ["xo.xx"], "THA": ["xx.oo", "xx.oo"]}}}
SOLD_OUT = {"name": "TURNA (742)", "classes": {"F_BERTH": {"KA": ["xxxx"]}}}


class World:
    """What the fake site shows, and how often it was asked."""

    def __init__(self, trips, lost=(), refused=(), signed_out=False, challenge=False, newest=None, busy=False):
        self.busy = busy
        self.newest = newest
        self.trips, self.lost, self.signed_out, self.challenge = trips, list(lost), signed_out, challenge
        self.refused = list(refused)
        self.searches = []
        self.asked = []

    def html(self, path):
        if path.startswith("/booking/train/search"):
            self.searches.append(time.time())
            query = parse_qs(urlsplit(path).query)
            self.asked.append((query["fromcity"][0], query["tocity"][0]))
        trips = self.trips(len(self.searches)) if callable(self.trips) else self.trips
        if isinstance(trips, dict):  # {(from, to): trips}
            trips = trips.get(self.asked[-1], []) if self.asked else []
        world = {"trips": trips, "lost": self.lost, "refused": self.refused, "signedOut": self.signed_out, "challenge": self.challenge, "newest": self.newest, "busy": self.busy}
        return PAGE.replace("__WORLD__", json.dumps(world))


class Rig:
    def __init__(self, pw, exe):
        self.world = World([])
        self.ctx = pw.chromium.launch_persistent_context(
            tempfile.mkdtemp(), headless=True, executable_path=exe, viewport={"width": 1100, "height": 800},
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}", "--host-resolver-rules=MAP * ~NOTFOUND"],
        )
        self.ctx.route("**/*", self.serve)
        self.heard = []  # What every page logged, kept after the page closes.
        self.ctx.on("page", lambda page: page.on("console", lambda m: self.heard.append(m.text)))
        self.sw = self.ctx.service_workers[0] if self.ctx.service_workers else self.ctx.wait_for_event("serviceworker")
        self.ext_id = self.sw.url.split("/")[2]

    def serve(self, route):
        url = route.request.url
        if url.startswith("chrome-extension://"):
            return route.continue_()
        if not url.startswith(SITE):
            return route.abort()
        path = url[len(SITE):]
        if path == "/favicon.ico":
            return route.fulfill(status=200, headers={"date": formatdate(usegmt=True)}, body="")
        return route.fulfill(content_type="text/html", body=self.world.html(path))

    def begin(self, world, **settings):
        self.world = world
        base = dict(zip(("date", "openTime"), opened_minutes_ago(2)))
        base |= {"from": "Dhaka", "to": "Chattogram", "seats": 2, "classes": ["F_BERTH"], "trains": [], "allowFewer": False, "window": False, "wanted": []}
        with self.ctx.expect_page() as info:
            result = self.sw.evaluate("s => start(s)", base | settings)
        assert result == {"ok": True}, result
        self.page = info.value
        return self.page

    def run(self):
        return self.sw.evaluate("async () => (await chrome.storage.local.get('run')).run")

    def until(self, test, seconds=20):
        end = time.time() + seconds
        while time.time() < end:
            if test():
                return
            self.page.wait_for_timeout(100)
        raise AssertionError(f"timed out; run={self.run()}; page log={self.log()}")

    def status(self, wanted, seconds=20):
        self.until(lambda: self.run()["status"] == wanted, seconds)

    def log(self):
        return self.page.evaluate("window.log || []")

    def selected(self):
        return sorted(self.page.evaluate("[...document.querySelectorAll('.seat-selected')].map(b => b.title)"))

    def finish(self):
        self.sw.evaluate("() => handlers.stop({})")
        self.page.close()


def opened_minutes_ago(minutes):
    at = datetime.now(BD) - timedelta(minutes=minutes)
    return (at + timedelta(days=10)).strftime("%Y-%m-%d"), at.strftime("%H:%M")


def test_holds_adjacent_seats_on_a_collapsed_train(rig):
    rig.begin(World([SONAR, TURNA]))
    rig.status("held")
    assert rig.selected() in (["KA-1", "KA-2"], ["KA-3", "KA-4"], ["KA-7", "KA-8"]), rig.selected()
    assert "CONTINUE" not in rig.log()
    loads = len(rig.world.searches)
    rig.page.wait_for_timeout(6000)
    assert len(rig.world.searches) == loads, "reloaded while seats were held"


def test_replaces_a_seat_lost_to_someone_else(rig):
    rig.begin(World([TURNA], lost=["KA-3"]), seats=4)
    rig.status("held")
    assert len(rig.selected()) == 4 and "KA-3" not in rig.selected(), rig.selected()


def test_keeps_held_seats_when_another_is_refused(rig):
    """On the live site a selected seat also keeps the `seat-available` class."""
    for bad in ("KA-2", "KA-4", "KA-7", "KA-8"):
        rig.begin(World([TURNA], refused=[bad]), seats=4)
        started = time.time()
        rig.status("held")
        assert len(rig.selected()) == 4 and bad not in rig.selected(), (bad, rig.selected())
        clicks = [entry for entry in rig.log() if entry.startswith("click")]
        assert len(clicks) == len(set(clicks)), f"clicked a held seat again: {clicks}"
        assert time.time() - started < 6, "waited too long on a refused seat"
        rig.page.close()
    rig.begin(World([SOLD_OUT]))


def test_switches_to_a_coach_with_room(rig):
    rig.begin(World([SONAR]), classes=["S_CHAIR"], seats=4)
    rig.status("held")
    assert len(rig.selected()) == 4 and all(s.startswith("THA-") for s in rig.selected()), rig.selected()


def test_lets_go_of_a_part_group_and_tries_the_next_choice(rig):
    few = {"name": "TURNA (742)", "classes": {"F_BERTH": {"KA": ["ooo"]}}}
    rig.begin(World([few, SONAR], lost=["KA-1", "KA-3"]), classes=["F_BERTH", "S_CHAIR"], seats=2)
    rig.status("held", 30)
    assert rig.selected() and all(s.startswith("THA-") for s in rig.selected()), rig.selected()


def test_keeps_looking_until_seats_come_back(rig):
    rig.begin(World(lambda n: [TURNA] if n >= 3 else [SOLD_OUT]))
    rig.status("held", 30)
    gaps = [b - a for a, b in zip(rig.world.searches, rig.world.searches[1:])]
    assert len(gaps) == 2 and min(gaps) > 3, gaps


def test_takes_the_exact_seats_asked_for(rig):
    rig.begin(World([SONAR]), classes=["S_CHAIR"], wanted=["THA-7", "THA-8"])
    rig.status("held")
    assert rig.selected() == ["THA-7", "THA-8"], rig.selected()


def test_saves_seat_plans_for_the_popup(rig):
    rig.begin(World([SONAR]), classes=["S_CHAIR"], seats=4)
    rig.status("held")
    maps = rig.sw.evaluate("async () => (await chrome.storage.local.get('seatMaps')).seatMaps")
    assert maps["788|S_CHAIR"]["all"] == ["KA", "THA"], maps
    assert maps["788|S_CHAIR"]["coaches"]["THA"] == [["THA-1", "THA-2", "", "THA-3", "THA-4"], ["THA-5", "THA-6", "", "THA-7", "THA-8"]], maps


def test_waits_for_the_opening_time(rig):
    soon = datetime.now(BD) + timedelta(minutes=1)
    opens = soon.replace(second=0, microsecond=0)
    if (opens - datetime.now(BD)).total_seconds() < 12:
        opens += timedelta(minutes=1)
    rig.begin(World(lambda n: [TURNA] if time.time() >= opens.timestamp() else []),
              date=(opens + timedelta(days=10)).strftime("%Y-%m-%d"), openTime=opens.strftime("%H:%M"))
    rig.page.wait_for_timeout(3000)
    assert rig.run()["status"] == "armed"
    rig.page.screenshot(path=str(Path(tempfile.gettempdir()) / "helper_armed.png"))
    rig.status("held", 90)
    after = [t - opens.timestamp() for t in rig.world.searches]
    assert len([t for t in after if t < 0]) <= 2, after
    first = min(t for t in after if t >= 0)
    assert first < 1.5, f"first search {first:.2f}s after opening"
    print(f"    first search {first:.2f}s after opening")


def test_carries_on_after_the_person_signs_in(rig):
    page = rig.begin(World([TURNA], signed_out=True))
    rig.until(lambda: "Sign in" in rig.run()["message"])
    page.wait_for_timeout(1000)
    assert page.url == SITE + "/login"
    page.click("#login")
    rig.status("held")


def test_waits_while_a_security_check_is_showing(rig):
    page = rig.begin(World([TURNA], challenge=True))
    rig.until(lambda: "security check" in rig.run()["message"])
    page.wait_for_timeout(2500)
    assert rig.log() == [], rig.log()
    page.evaluate("document.querySelector('#challenge').remove()")
    rig.status("held")


def test_stop_means_stop(rig):
    page = rig.begin(World([SOLD_OUT]))
    rig.until(lambda: "Checking again" in rig.run()["message"])
    rig.sw.evaluate("() => handlers.stop({})")
    loads = len(rig.world.searches)
    page.wait_for_timeout(7000)
    assert rig.run()["status"] == "stopped" and len(rig.world.searches) == loads


def test_never_reloads_a_purchase_page(rig):
    page = rig.begin(World([SOLD_OUT]))
    rig.until(lambda: "Checking again" in rig.run()["message"])
    page.evaluate("go('/booking/train/confirm')")
    rig.status("stopped")
    page.wait_for_timeout(6000)
    assert page.url.endswith("/booking/train/confirm")


def test_popup_sets_everything_up(rig):
    rig.world = World([SONAR, TURNA])
    search = rig.ctx.new_page()
    date, open_time = opened_minutes_ago(2)
    site_date = datetime.strptime(date, "%Y-%m-%d").strftime("%d-%b-%Y")
    search.goto(f"{SITE}/booking/train/search?fromcity=Dhaka&tocity=Chattogram&doj={site_date}&class=F_BERTH")
    search.wait_for_timeout(2500)
    rig.sw.evaluate("() => chrome.storage.local.set({run: {status: 'idle'}, draft: null, settings: null})")
    popup = rig.ctx.new_page()
    popup.set_viewport_size({"width": 340, "height": 700})
    errors = []
    popup.on("pageerror", lambda e: errors.append(str(e)))
    popup.goto(f"chrome-extension://{rig.ext_id}/src/popup.html")
    popup.click("#start")
    popup.wait_for_selector("#problems:not([hidden])")
    assert "both stations" in popup.inner_text("#problems")
    popup.fill("#from", "Dhakaa"); popup.fill("#to", "chattogram")
    popup.click("#start")
    popup.wait_for_selector("#problems:not([hidden])")
    assert "not a railway station" in popup.inner_text("#problems")
    popup.fill("#from", "dhaka"); popup.fill("#date", date); popup.fill("#openTime", open_time)
    assert popup.locator("#from-list option").count() > 100
    assert popup.locator("#trains button:has-text('TURNA (742)')").count() == 1
    assert popup.locator("#trains button:has-text('TURNA (741)')").count() == 0, "shows a train going the other way"
    popup.click("#seats button:has-text('2')")
    popup.click("#classes button:has-text('F_BERTH')"); popup.click("#classes button:has-text('S_CHAIR')")
    popup.click("#trains button:has-text('TURNA')")
    popup.screenshot(path=str(Path(tempfile.gettempdir()) / "helper_popup.png"), full_page=True)
    assert popup.inner_text("#start") == "Look for seats now"
    with rig.ctx.expect_page() as info:
        popup.click("#start")
    rig.page = info.value
    rig.status("held")
    assert rig.log()[0] == "open TURNA (742) F_BERTH", rig.log()
    rig.page.wait_for_timeout(300)
    rig.page.screenshot(path=str(Path(tempfile.gettempdir()) / "helper_held.png"))
    assert popup.inner_text("#run-title") == "Seats held" and not errors, errors
    popup.close(); search.close()


def open_popup(rig, date, **draft):
    base = {"from": "Dhaka", "to": "Chattogram", "date": date, "openTime": "08:00", "seats": 2, "classes": ["S_CHAIR"],
            "trains": ["788"], "allowFewer": False, "window": False, "wanted": []}
    rig.sw.evaluate("draft => chrome.storage.local.set({run: {status: 'idle'}, draft})", base | draft)
    rig.page = popup = rig.ctx.new_page()
    popup.set_viewport_size({"width": 380, "height": 900})
    popup.goto(f"chrome-extension://{rig.ext_id}/src/popup.html")
    return popup


def running_dates(count):
    """Dates on sale that train 788 (off on Thursdays) runs, latest first."""
    now = datetime.now(BD)
    days = [now + timedelta(days=n) for n in range(10 if now.hour >= 8 else 9, 0, -1)]
    return [d.strftime("%Y-%m-%d") for d in days if d.strftime("%a") != "Thu"][:count]


def test_shows_the_seat_plan_and_books_the_chosen_seats(rig):
    rig.world = World([TURNA, SONAR])
    date = running_dates(1)[0]
    popup = open_popup(rig, date)
    tabs = len(rig.ctx.pages)
    assert popup.inner_text("#plan-title") == "SONAR BANGLA EXPRESS (788), S_CHAIR"
    popup.click("#plan-load")
    popup.wait_for_selector("#plan-coaches button:has-text('THA')")
    rig.until(lambda: popup.inner_text("#plan-load") == "Refresh seat plan")
    rig.until(lambda: len(rig.ctx.pages) == tabs)
    assert not [h for h in rig.heard if "click" in h or "CONTINUE" in h], rig.heard
    assert popup.locator("#plan-coaches button").all_inner_texts() == ["KA 1", "THA 4"]
    popup.click("#plan-coaches button:has-text('THA')")
    popup.add_style_tag(content="#plan-seats { max-height: 40px !important; }")  # As if the coach were long.
    top, below = (popup.locator(f"[data-seat=THA-{n}]").bounding_box() for n in (1, 5))
    assert top["y"] + top["height"] <= below["y"], "seat rows overlap"
    assert popup.locator("#plan-seats .booked").all_inner_texts() == ["1", "2", "5", "6"]
    popup.click("#plan-seats button:has-text('8')"); popup.click("#plan-seats button:has-text('4')")
    assert popup.input_value("#wanted") == "THA-8, THA-4"
    popup.screenshot(path=str(Path(tempfile.gettempdir()) / "helper_plan.png"), full_page=True)
    with rig.ctx.expect_page() as info:
        popup.click("#start")
    rig.page = info.value
    rig.status("held")
    assert rig.selected() == ["THA-4", "THA-8"], rig.selected()


def test_finds_a_plan_on_another_date_when_yours_is_sold_out(rig):
    full = {"name": "SONAR BANGLA EXPRESS (788)", "classes": {"S_CHAIR": {"KA": ["xxxx"]}}}
    rig.world = World(lambda n: [SONAR] if n >= 2 else [full])
    popup = open_popup(rig, running_dates(3)[-1])
    popup.click("#plan-load")
    popup.wait_for_selector("#plan-seats button")
    rig.until(lambda: popup.inner_text("#plan-load") == "Refresh seat plan")
    assert popup.locator("#plan-seats .booked").count() == 0, "shows another date's bookings as yours"
    assert "layout only" in popup.inner_text("#plan-message"), popup.inner_text("#plan-message")


def test_seat_plan_waits_for_sign_in(rig):
    rig.world = World([SONAR], signed_out=True)
    popup = open_popup(rig, running_dates(1)[0])
    with rig.ctx.expect_page() as info:
        popup.click("#plan-load")
    site = info.value
    rig.until(lambda: "Sign in" in popup.inner_text("#plan-message"))
    site.click("#login")
    popup.wait_for_selector("#plan-seats button")


def test_seat_plan_says_why_it_failed(rig):
    rig.world = World([SONAR])
    popup = open_popup(rig, running_dates(1)[0], classes=["AC_B"])
    popup.click("#plan-load")
    rig.until(lambda: "has no AC_B. It has S_CHAIR" in popup.inner_text("#plan-message"))
    with rig.ctx.expect_page() as info:
        popup.click("#plan-load")
    info.value.close()
    rig.until(lambda: "closed" in popup.inner_text("#plan-message"))
    assert popup.is_enabled("#plan-load")


def test_checks_again_quickly_when_not_on_sale_yet(rig):
    rig.begin(World(lambda n: [TURNA] if n >= 3 else []))
    rig.status("held", 15)
    assert rig.run()["errors"] == 0


def test_never_takes_seats_on_another_date(rig):
    rig.begin(World([TURNA], newest="01-Jan-2027"))
    rig.until(lambda: "Not on sale yet" in rig.run()["message"])
    rig.page.wait_for_timeout(1500)
    assert rig.log() == [] and len(rig.world.searches) <= 2, (rig.log(), len(rig.world.searches))


def stored(rig, key):
    return rig.sw.evaluate("async key => (await chrome.storage.local.get(key))[key]", key)


def test_finds_the_opening_time_by_itself(rig):
    rig.world = World(lambda n: [TURNA] if n >= 2 else [])
    popup = open_popup(rig, "2027-01-01", trains=[])
    assert popup.inner_text("#learn-button") == "Find out for me"
    tabs = len(rig.ctx.pages)
    popup.click("#learn-button")
    rig.until(lambda: "closed" in json.dumps(stored(rig, "opens") or {}))
    rig.until(lambda: len(rig.ctx.pages) == tabs)
    assert popup.inner_text("#learn-button") == "Stop looking"
    popup.locator(".learn").screenshot(path=str(Path(tempfile.gettempdir()) / "helper_learn.png"))
    assert rig.sw.evaluate("async () => !!(await chrome.alarms.get('look'))")
    rig.sw.evaluate("() => look()")  # What the alarm does a minute later.
    rig.until(lambda: not stored(rig, "watch")["on"])
    rig.until(lambda: "Tickets opened at" in popup.inner_text("#learn-text"))
    rig.until(lambda: len(rig.ctx.pages) == tabs)
    learned = rig.sw.evaluate("async () => SeatCore.learnedOpening((await chrome.storage.local.get('opens')).opens['742']).time")
    assert popup.input_value("#openTime") == learned
    assert not rig.sw.evaluate("async () => !!(await chrome.alarms.get('look'))")
    other = "05:55" if learned != "05:55" else "06:55"
    popup.fill("#openTime", other); popup.reload()
    assert popup.input_value("#openTime") == other, "replaced a time the person typed"
    popup.click("#learn-button")
    assert popup.input_value("#openTime") == learned


def test_stops_looking_when_asked_or_when_checked(rig):
    rig.world = World([], challenge=True)
    popup = open_popup(rig, "2027-01-01", trains=[])
    popup.click("#learn-button")
    rig.until(lambda: "security check" in popup.inner_text("#learn-text"))
    rig.world = World([])
    popup.click("#learn-button")
    rig.until(lambda: stored(rig, "opens"))
    popup.click("#learn-button")
    rig.until(lambda: popup.inner_text("#learn-button") != "Stop looking")
    assert not rig.sw.evaluate("async () => !!(await chrome.alarms.get('look'))")


def test_asks_for_sign_in_once_while_looking(rig):
    rig.world = World([], signed_out=True)
    popup = open_popup(rig, "2027-01-01", trains=[])
    popup.click("#learn-button")
    rig.until(lambda: "Sign in" in popup.inner_text("#learn-text"))
    assert stored(rig, "watch")["on"] and not stored(rig, "opens")


def test_starting_a_booking_keeps_the_search_for_the_time(rig):
    rig.world = World([])
    popup = open_popup(rig, "2027-01-01", trains=[])
    popup.click("#learn-button")
    rig.until(lambda: stored(rig, "opens"))
    rig.begin(World([SOLD_OUT]))
    rig.until(lambda: "Checking again" in rig.run()["message"])
    rig.sw.evaluate("() => handlers.stop({})")
    rig.until(lambda: rig.run()["status"] == "stopped")
    assert rig.sw.evaluate("async () => !!(await chrome.alarms.get('look'))")


CHATTALA_FULL = {"name": "CHATTALA EXPRESS (802)", "classes": {"S_CHAIR": {"KA": ["xxxx"]}}}


def chattala(seats, fare):
    return {"name": "CHATTALA EXPRESS (802)", "fares": {"S_CHAIR": fare}, "classes": {"S_CHAIR": {"KA": [seats]}}}


def chattala_date():
    now = datetime.now(BD)  # Train 802 is off on Fridays.
    return next(d for d in ((now + timedelta(days=n)) for n in range(5, 9)) if d.strftime("%a") != "Fri").strftime("%Y-%m-%d")


def test_finds_other_ways_when_sold_out(rig):
    rig.world = World({
        ("Dhaka", "Cumilla"): [CHATTALA_FULL],
        ("Dhaka", "Feni"): [chattala("oo.oo", 300)],
        ("Dhaka", "Bhairab_Bazar"): [chattala("oo", 120)], ("Bhairab_Bazar", "Cumilla"): [chattala("oo", 140)],
    })
    popup = open_popup(rig, chattala_date(), to="Cumilla", trains=["802"])
    tabs = len(rig.ctx.pages)
    popup.click("#ways-find")
    rig.until(lambda: "Checking" in popup.inner_text("#ways-hint"))
    rig.until(lambda: popup.locator("#ways-list .way").count() == 2, 90)
    rig.until(lambda: len(rig.ctx.pages) == tabs)
    texts = popup.locator("#ways-list .way").all_inner_texts()
    assert "Ticket to Feni, you get off at Cumilla" in texts[0] and "৳300" in texts[0], texts
    assert "joined at Bhairab Bazar" in texts[1] and "৳260" in texts[1], texts
    assert len(rig.world.searches) <= 11 and rig.world.asked[0] == ("Dhaka", "Cumilla"), rig.world.asked
    gaps = [b - a for a, b in zip(rig.world.searches, rig.world.searches[1:])]
    assert min(gaps) > 1.5, gaps
    assert not [h for h in rig.heard if "open " in h or "click" in h], rig.heard
    popup.locator("#ways").screenshot(path=str(Path(tempfile.gettempdir()) / "helper_ways.png"))
    popup.locator("#ways-list .way").nth(1).locator("button").nth(0).click()
    assert popup.input_value("#to") == "Bhairab Bazar"
    popup.locator("#ways-list .way").nth(1).locator("button").nth(1).click()
    assert (popup.input_value("#from"), popup.input_value("#to")) == ("Bhairab Bazar", "Cumilla")
    popup.locator("#ways-list .way").nth(0).locator("button").click()
    assert popup.input_value("#to") == "Feni"
    with rig.ctx.expect_page() as info:
        popup.click("#start")
    rig.page = info.value
    rig.status("held")


def test_slows_down_when_the_site_says_so(rig):
    rig.begin(World([], busy=True))
    rig.until(lambda: "slow down" in rig.run()["message"])
    assert "120 s" in rig.run()["message"], rig.run()["message"]
    rig.page.wait_for_timeout(3000)
    assert len(rig.world.searches) == 1
    rig.sw.evaluate("() => handlers.stop({})")
    popup = open_popup(rig, chattala_date(), to="Cumilla", trains=["802"])
    popup.click("#ways-find")
    rig.until(lambda: "slow down" in popup.inner_text("#ways-hint"))
    assert popup.is_enabled("#ways-find")


def test_saves_trips_and_remembers_runs(rig):
    rig.world = World([SONAR])
    date = running_dates(1)[0]
    popup = open_popup(rig, date)
    popup.click("#save-trip")
    popup.fill("#from", "Khulna")
    popup.click("#trips button:has-text('Dhaka → Chattogram')")
    assert popup.input_value("#from") == "Dhaka" and popup.input_value("#date") == date
    assert popup.locator("#trains button[aria-pressed=true]").inner_text().startswith("1")
    with rig.ctx.expect_page() as info:
        popup.click("#start")
    rig.page = info.value
    rig.status("held")
    history = stored(rig, "history")
    assert len(history) == 1 and history[0]["status"] == "held", history
    assert any("Selecting" in line for _, line in history[0]["log"]), history[0]["log"]
    popup.reload(); popup.click("#stop")
    popup.click("#history > summary")
    assert "Seats held. Dhaka to Chattogram" in popup.inner_text("#history-list")
    popup.click("#trips .remove")
    assert popup.locator("#trips button").count() == 0


def test_a_backup_seat_beats_any_other_seat(rig):
    rig.begin(World([SONAR]), classes=["S_CHAIR"], seats=1, wanted=["KA-1", "THA-8"])
    rig.status("held")
    assert rig.selected() == ["THA-8"], rig.selected()


def test_early_auto_login_and_auto_continue_to_payment(rig):
    rig.world = World([TURNA], signed_out=True)
    date, open_time = opened_minutes_ago(2)
    popup = open_popup(rig, date, openTime=open_time, trains=["742"], classes=["F_BERTH"], seats=2, wanted=["KA-3", "KA-4"])
    popup.click("#early-login-box > summary")
    popup.fill("#phone", "01712345678")
    popup.fill("#password", "MySecretPass99")
    popup.click("#save-login")
    rig.until(lambda: "017****5678" in popup.inner_text("#login-badge"))
    popup.fill("#passengers", "Rahim Uddin")
    with rig.ctx.expect_page() as info:
        popup.click("#start")
    rig.page = info.value
    rig.status("held")
    assert rig.selected() == ["KA-3", "KA-4"], rig.selected()
    assert "autologin 01712345678" in rig.heard or any("autologin 01712345678" in x for x in rig.heard), rig.heard
    assert "CONTINUE" in rig.log(), rig.log()
    rig.until(lambda: "payment" in " ".join(notices(rig)), 5)  # Before the names, which wait for the OTP.
    rig.until(lambda: "passenger Rahim Uddin" in rig.log())
    assert not [x for x in rig.log() if x.startswith("own name")], rig.log()
    popup.close()


def notices(rig):
    return list(rig.sw.evaluate("() => new Promise(done => chrome.notifications.getAll(done))"))


def test_carries_on_after_a_restart(rig):
    """A restart loses the tab. A booking still waiting is set up again; one long past its opening is not."""
    opens = datetime.now(BD) + timedelta(hours=1)
    rig.begin(World([TURNA]), date=(opens + timedelta(days=10)).strftime("%Y-%m-%d"), openTime=opens.strftime("%H:%M"))
    old = rig.run()["tabId"]
    with rig.ctx.expect_page() as info:
        rig.sw.evaluate("() => afterRestart()")
    rig.page = info.value
    assert rig.run()["status"] == "armed" and rig.run()["tabId"] != old, rig.run()
    rig.until(lambda: "search" in rig.page.url)

    rig.sw.evaluate("async () => { const { run } = await chrome.storage.local.get('run'); await chrome.storage.local.set({ run: { ...run, status: 'watching', openAt: Date.now() - 3600000 } }); await afterRestart(); }")
    assert rig.run()["status"] == "stopped", rig.run()


def test_carries_on_after_the_railway_tab_crashes(rig):
    """The browser tells nobody when a page dies, and the booking would sit there doing nothing."""
    opens = datetime.now(BD) + timedelta(minutes=5)
    rig.begin(World([TURNA]), date=(opens + timedelta(days=10)).strftime("%Y-%m-%d"), openTime=opens.strftime("%H:%M"))
    rig.until(lambda: "Signed in early" in rig.run()["message"])
    dead = rig.run()["tabId"]
    with rig.ctx.expect_page(timeout=10_000) as info:
        try:
            rig.page.goto("chrome://crash", timeout=2000)
        except Exception:  # noqa: BLE001 - the page is gone, as intended
            pass
    rig.page = info.value
    rig.until(lambda: "Signed in early" in rig.run()["message"])
    assert rig.run()["status"] == "armed" and rig.run()["tabId"] != dead, rig.run()
    assert not rig.sw.evaluate("id => chrome.tabs.get(id).catch(() => null)", dead), "left the dead tab behind"


def test_keeps_the_computer_awake_overnight(rig):
    """Set up the evening before, the computer must still be awake at opening. Days ahead it may sleep."""
    for hours, wanted in ((10, ["system"]), (30, [])):
        opens = datetime.now(BD) + timedelta(hours=hours)
        rig.sw.evaluate("() => { globalThis.awake = []; chrome.power.requestKeepAwake = (level) => awake.push(level); }")
        rig.begin(World([TURNA]), date=(opens + timedelta(days=10)).strftime("%Y-%m-%d"), openTime=opens.strftime("%H:%M"))
        assert rig.sw.evaluate("() => awake") == wanted, hours
        rig.finish()


def test_one_payment_alert_or_none_when_switched_off(rig):
    for on in (True, False):
        rig.sw.evaluate("() => new Promise(done => chrome.notifications.getAll(async all => { for (const id in all) await chrome.notifications.clear(id); done(); }))")
        rig.begin(World([TURNA]), notifyOnPayment=on)
        rig.status("held")
        rig.page.wait_for_timeout(1200)
        assert len(notices(rig)) == (1 if on else 0), (on, notices(rig))
        assert rig.sw.evaluate("() => chrome.offscreen.hasDocument()"), "no sound"


def main():
    only = sys.argv[2] if len(sys.argv) > 2 else ""
    tests = [(n, f) for n, f in globals().items() if n.startswith("test_") and only in n]
    failed = 0
    with sync_playwright() as pw:
        for name, test in tests:
            rig = Rig(pw, sys.argv[1] if len(sys.argv) > 1 else None)
            try:
                test(rig)
                print("ok  ", name, flush=True)
                rig.finish()
            except Exception as error:  # noqa: BLE001 - report and carry on with the other tests
                failed += 1
                print("FAIL", name, "-", str(error)[:700], flush=True)
            rig.ctx.close()
    print(f"{len(tests) - failed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
