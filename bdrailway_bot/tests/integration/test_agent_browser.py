"""The agent's real-browser path, against the extension tests' copy of the railway site.

No request leaves the computer. Skipped where Playwright's Chromium is not installed; set
CHROMIUM_PATH to use another one.
"""

import asyncio
import json
import os
from datetime import timedelta
from email.utils import formatdate
from pathlib import Path

import pytest
from playwright.async_api import Error, async_playwright

from bdrailway_bot.agent.runner import AgentRunner, AgentSettings
from bdrailway_bot.railway.playwright_client import SITE_ORIGIN, PlaywrightRailwayClient
from bdrailway_bot.utils.time import now_bd

PAGE = (
    Path(__file__).parents[2].joinpath("chrome_extension/tests/fake_site.html").read_text("utf-8")
)
TURNA = {"name": "TURNA (742)", "classes": {"F_BERTH": {"KA": ["oo.oo", "xx.oo"]}}}


@pytest.fixture
async def railway():
    """The live client in a headless page where only the fake site answers."""
    world = {
        "trips": [TURNA],
        "lost": [],
        "refused": [],
        "signedOut": False,
        "challenge": False,
        "newest": None,
        "busy": False,
        "otpDelay": 100,
    }

    async def serve(route):
        if not route.request.url.startswith(SITE_ORIGIN):
            await route.abort()
        elif route.request.url.endswith("/favicon.ico"):
            await route.fulfill(headers={"date": formatdate(usegmt=True)}, body="")
        else:
            html = PAGE.replace("__WORLD__", json.dumps(world))
            await route.fulfill(content_type="text/html", body=html)

    async with async_playwright() as pw:
        try:
            browser = await pw.chromium.launch(
                executable_path=os.getenv("CHROMIUM_PATH"),
                args=["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND"],
            )
        except Error:
            pytest.skip("Playwright's Chromium is not installed")
        page = await browser.new_page()
        await page.route("**/*", serve)
        client = PlaywrightRailwayClient()
        client._page = page
        client.world = world
        yield client
        await browser.close()


def opened(**extra) -> AgentSettings:
    """A trip whose tickets went on sale two minutes ago."""
    at = now_bd() - timedelta(minutes=2)
    base = {
        "from": "Dhaka",
        "to": "Chattogram",
        "date": (at.date() + timedelta(days=10)).isoformat(),
        "openTime": f"{at:%H:%M}",
        "seats": 2,
        "classes": ["F_BERTH"],
        "trains": ["742"],
        "passengers": ["Karim Uddin"],
        **extra,
    }
    return AgentSettings(**base)


async def start(client, settings) -> AgentRunner:
    runner = AgentRunner(client)
    client.set_status_listener(runner.report)
    client._authenticated = True
    await client._page.goto(SITE_ORIGIN)
    assert await runner.start(settings) == []
    return runner


async def until(runner, wanted):
    async with asyncio.timeout(20):
        while not wanted(runner.state()["run"]):
            await asyncio.sleep(0.05)
    return runner.state()["run"]


async def test_holds_the_chosen_seats_and_leaves_payment_to_the_person(railway):
    runner = await start(railway, opened(wanted=["KA-3", "KA-4"], autoContinue=False))
    run = await until(runner, lambda r: r["status"] == "held")
    assert run["held"] == ["KA-3", "KA-4"]
    assert runner.state()["source"] == "live"
    log = await railway._page.evaluate("window.log")
    assert "CONTINUE" not in log


async def test_continues_and_fills_only_the_companions_name(railway):
    runner = await start(railway, opened(autoContinue=True))
    await until(runner, lambda r: r["status"] == "held")
    log = await railway._page.evaluate("window.log")
    assert "CONTINUE" in log
    assert "passenger Karim Uddin" in log
    assert not any(line.startswith("own name") for line in log)


async def test_slows_down_when_the_railway_asks(railway):
    railway.world["busy"] = True
    runner = await start(railway, opened())
    run = await until(runner, lambda r: "slow down" in r["message"])
    assert run["message"].endswith("Checking again in about 120 s.")
    await runner.stop()


async def test_waits_for_the_person_at_a_security_check(railway):
    railway.world["challenge"] = True
    runner = await start(railway, opened())
    await until(runner, lambda r: "security check" in r["message"])
    await asyncio.sleep(1)
    assert runner.state()["run"]["status"] == "watching"
    await railway._page.evaluate("document.querySelector('#challenge').remove()")
    await until(runner, lambda r: r["status"] == "held")
