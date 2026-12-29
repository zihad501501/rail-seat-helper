"""The local agent: who may talk to it, and what it says about a booking."""

import asyncio
import json
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from bdrailway_bot.agent.runner import AgentRunner, AgentSettings, SimulatedRailway
from bdrailway_bot.agent.server import CODE_SECONDS, MAX_WRONG_CODES, Pairing, create_app
from bdrailway_bot.railway.mock_client import MockScenario
from bdrailway_bot.utils.exceptions import NetworkError, RateLimitedError
from bdrailway_bot.utils.time import now_bd

SITE = "https://seats.example"
BASE = "http://127.0.0.1:8765"


def settings(**extra) -> dict:
    return {
        "from": "Dhaka",
        "to": "Chattogram",
        "date": (now_bd().date() + timedelta(days=9)).isoformat(),
        "openTime": "08:00",
        "seats": 2,
        "classes": ["S_CHAIR"],
        "trains": [],
        "wanted": [],
        "passengers": ["Rahim Uddin"],
        **extra,
    }


def make_runner(provider=None, **extra) -> AgentRunner:
    options = {"poll_seconds": 0, "pretend_opening_seconds": 0, **extra}
    return AgentRunner(provider or SimulatedRailway(), **options)


@pytest.fixture
def codes():
    return []


@pytest.fixture
def client(codes):
    app = create_app(make_runner(), Pairing(codes.append), [SITE])
    with TestClient(app, base_url=BASE, headers={"Origin": SITE}) as c:
        yield c


@pytest.fixture
def paired(client, codes):
    token = client.post("/pair", json={"code": codes[-1]}).json()["token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client


async def until(runner, status):
    async with asyncio.timeout(5):
        while runner.state()["run"]["status"] != status:
            await asyncio.sleep(0.01)
    return runner.state()["run"]


# Who may talk to it


@pytest.mark.parametrize(
    "headers",
    [
        {"Origin": "https://evil.example"},
        {"Origin": "null"},
        {"Origin": ""},
        {"Origin": f"{SITE}.evil.example"},
        {"Origin": "http://seats.example"},
        {"Host": "evil.example:8765"},
        {"Host": "127.0.0.1:9999"},
    ],
)
def test_refuses_other_websites_and_rebound_hosts(paired, headers):
    for reply in (paired.get("/state", headers=headers), paired.options("/start", headers=headers)):
        assert reply.status_code == 403
        assert "access-control-allow-origin" not in reply.headers


def test_everything_but_pairing_needs_the_token(client):
    assert client.get("/state").status_code == 401
    for path in ("/start", "/stop", "/done", "/plan", "/plan/cancel"):
        assert client.post(path, json=settings()).status_code == 401
    bad = {"Authorization": "Bearer nope"}
    assert client.get("/state", headers=bad).status_code == 401


def test_preflight_allows_the_paired_website(client):
    asks = {"Access-Control-Request-Private-Network": "true"}
    reply = client.options("/start", headers=asks)
    assert reply.status_code == 204
    assert reply.headers["access-control-allow-origin"] == SITE
    assert reply.headers["access-control-allow-private-network"] == "true"
    assert "access-control-allow-credentials" not in reply.headers


def test_a_code_works_once(client, codes):
    code = codes[-1]
    first = client.post("/pair", json={"code": code}).json()["token"]
    assert client.post("/pair", json={"code": code}).status_code == 401
    second = client.post("/pair", json={"code": codes[-1]}).json()["token"]
    # A new pairing replaces the old one.
    old, new = ({"Authorization": f"Bearer {t}"} for t in (first, second))
    assert client.get("/state", headers=old).status_code == 401
    assert client.get("/state", headers=new).status_code == 200


def test_locks_after_wrong_codes(client, codes):
    wrong = f"{(int(codes[-1]) + 1) % 10**8:08d}"
    replies = [client.post("/pair", json={"code": wrong}) for _ in range(MAX_WRONG_CODES)]
    assert [r.status_code for r in replies] == [401] * (MAX_WRONG_CODES - 1) + [429]
    assert client.post("/pair", json={"code": codes[-1]}).status_code == 429


def test_codes_expire(codes):
    now = [0.0]
    pairing = Pairing(codes.append, clock=lambda: now[0])
    now[0] = CODE_SECONDS + 1
    assert pairing.exchange(codes[0]) is None
    assert len(codes) == 2
    assert pairing.exchange(codes[1])


def test_rejects_odd_bodies_without_repeating_them(paired):
    assert paired.post("/start", content="x" * 20_000).status_code == 413
    assert paired.post("/start", content="from=Dhaka").status_code == 413
    reply = paired.post("/start", json=settings(seats=99, classes=["<script>"]))
    assert reply.status_code == 422
    assert "script" not in reply.text
    assert paired.get("/docs").status_code == 404


# What it says about a booking


def test_state_keeps_names_and_passwords_out(paired):
    assert paired.post("/start", json=settings()).json() == {"problems": []}
    text = paired.get("/state").text
    assert "Rahim" not in text and "password" not in text.lower()
    assert json.loads(text)["source"] == "simulated"


async def test_a_simulated_run_stops_at_held_and_never_confirms(monkeypatch):
    runner = make_runner()

    async def confirm(_session):
        raise AssertionError("the agent must never confirm a booking")

    monkeypatch.setattr(runner.provider, "confirm_booking", confirm)
    assert await runner.start(AgentSettings(**settings(wanted=["KA-12", "KA-13"]))) == []
    run = await until(runner, "held")
    assert run["held"] == ["KA-12", "KA-13"]
    assert run["message"].endswith("S_CHAIR: KA-12, KA-13")

    # A new search would leave the payment page, so it has to wait.
    again = await runner.start(AgentSettings(**settings()))
    assert again == ["A booking is already running. Stop it first."]
    await runner.done()
    assert runner.state()["run"] == {"status": "idle"}


async def test_books_only_the_trains_asked_for():
    runner = make_runner()
    await runner.start(AgentSettings(**settings(trains=["742"])))
    assert "(742)" in (await until(runner, "held"))["message"]

    runner = make_runner()
    await runner.start(AgentSettings(**settings(trains=["99999"])))
    await until(runner, "watching")
    await asyncio.sleep(0.2)
    assert runner.state()["run"]["status"] == "watching"
    await runner.stop()
    assert runner.state()["run"]["message"] == "Stopped."


async def test_keeps_looking_after_faults():
    railway = SimulatedRailway()
    search, faults = railway.search_trains, [RateLimitedError("slow"), NetworkError("down")]

    async def flaky(request):
        if faults:
            raise faults.pop(0)
        return await search(request)

    railway.search_trains = flaky
    runner = make_runner(railway)
    await runner.start(AgentSettings(**settings()))
    messages = [m for _, m in (await until(runner, "held"))["log"]]
    assert any(m.startswith("The railway site asked me to slow down.") for m in messages)
    assert any(m.startswith("The site did not answer.") for m in messages)


async def test_a_captcha_stops_the_run():
    railway = SimulatedRailway()
    railway.set_scenario(MockScenario.CAPTCHA_REQUIRED)
    runner = make_runner(railway)
    await runner.start(AgentSettings(**settings()))
    assert "aptcha" in (await until(runner, "stopped"))["message"]


@pytest.mark.parametrize(
    "bad, problem",
    [
        ({"from": ""}, "Enter both stations."),
        ({"from": "Atlantis"}, "Enter both stations."),
        ({"to": "Dhaka"}, "The two stations must be different."),
        ({"date": "2020-01-01"}, "That journey date has passed."),
        ({"date": "soon"}, "Choose a valid journey date."),
        ({"openTime": "25:00"}, "Enter the time tickets open."),
        ({"classes": []}, "Choose at least one class."),
    ],
)
def test_explains_bad_settings(bad, problem):
    assert AgentSettings(**settings(**bad)).problems() == [problem]


def test_drops_names_that_are_not_seats_or_trains():
    s = AgentSettings(**settings(trains=["742", "x;y"], wanted=["KA-1", "<b>"], passengers=["A<b"]))
    assert (s.trains, s.wanted, s.passengers) == (["742"], ["KA-1"], ["A b"])


async def test_reads_a_plan_only_in_simulation():
    runner = make_runner()
    assert await runner.read_plan(AgentSettings(**settings())) == ["Choose a train first."]
    assert await runner.read_plan(AgentSettings(**settings(trains=["742"]))) == []
    async with asyncio.timeout(5):
        while runner.state()["plan"]["status"] != "done":
            await asyncio.sleep(0.01)
    plan = runner.state()["seatMaps"]["742|S_CHAIR"]
    assert plan["coaches"]["KA"][0] == ["KA-1", "KA-2", "", "KA-3", "KA-4"]
    assert "KA-1" in plan["booked"]["KA"]["seats"]
    assert plan["booked"]["KA"]["trip"].startswith("dhaka>chattogram>20")

    runner.provider.is_simulation = False
    assert await runner.read_plan(AgentSettings(**settings(trains=["742"])))


def test_live_runs_never_ask_more_often_than_every_ten_seconds():
    railway = SimulatedRailway()
    railway.is_simulation = False
    assert make_runner(railway, poll_seconds=0).poll_seconds == 10


def test_the_live_countdown_is_not_logged():
    runner = make_runner()
    runner._run = {"status": "armed", "log": [], "message": ""}
    runner.report("Armed & signed in — tickets open in 00:00:10")
    runner.report("Signed in as 01712345678")
    assert len(runner._run["log"]) == 1
    assert "0171234" not in runner._run["message"]


def test_the_command_checks_the_website_address():
    from click.testing import CliRunner

    from bdrailway_bot.main import cli

    for bad in ("http://seats.example", "https://seats.example/en", "*", "https://a@b.example"):
        result = CliRunner().invoke(cli, ["--mock", "agent", "--allow-origin", bad])
        assert result.exit_code == 2, bad
