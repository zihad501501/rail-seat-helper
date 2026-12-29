"""The small HTTP service the website talks to.

Any website can send requests to 127.0.0.1, so listening there is not protection enough. Every
request must come from an allowed website (Origin) and name this computer (Host, which stops DNS
rebinding), and everything except pairing needs the token that pairing gives out.
"""

import hashlib
import secrets
import time
from collections.abc import Callable
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from bdrailway_bot.agent.runner import AgentRunner, AgentSettings

DEFAULT_PORT = 8765
CODE_SECONDS = 600
MAX_WRONG_CODES = 5
MAX_BODY = 16_384


def check_origin(origin: str) -> str:
    """A bare website address: https, or http on this computer. Raises ValueError otherwise."""
    parts = urlsplit(origin)
    local = parts.hostname in ("localhost", "127.0.0.1")
    if not parts.hostname or origin != f"{parts.scheme}://{parts.netloc}" or "@" in parts.netloc:
        raise ValueError("Give only the address of the site, such as https://example.com")
    if parts.scheme != "https" and not (parts.scheme == "http" and local):
        raise ValueError("The website must use https")
    return origin.lower()


class Pairing:
    """A one-time code for the person to copy across, exchanged for a token."""

    def __init__(
        self, show: Callable[[str], None], clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._show = show
        self._clock = clock
        self._wrong = 0
        self._token_hash: bytes | None = None
        self._new_code()

    def _new_code(self) -> None:
        self._code = f"{secrets.randbelow(10**8):08d}"
        self._expires = self._clock() + CODE_SECONDS
        self._show(self._code)

    @property
    def locked(self) -> bool:
        return self._wrong >= MAX_WRONG_CODES

    def exchange(self, code: str) -> str | None:
        if self.locked:
            return None
        if self._clock() > self._expires:
            self._new_code()
            return None
        if not secrets.compare_digest(code.encode(), self._code.encode()):
            self._wrong += 1
            return None
        self._wrong = 0
        token = secrets.token_urlsafe(32)
        self._token_hash = hashlib.sha256(token.encode()).digest()  # Replaces any earlier pairing.
        self._new_code()
        return token

    def allows(self, header: str) -> bool:
        scheme, _, token = header.partition(" ")
        if scheme != "Bearer" or not self._token_hash:
            return False
        return secrets.compare_digest(hashlib.sha256(token.encode()).digest(), self._token_hash)


class PairRequest(BaseModel):
    code: str = Field(pattern=r"^\d{8}$")


def create_app(
    runner: AgentRunner, pairing: Pairing, origins: list[str], port: int = DEFAULT_PORT
) -> FastAPI:
    allowed = {check_origin(o) for o in origins}
    hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        await runner.close()

    app = FastAPI(
        title="Rail Seat Helper agent",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )

    def refuse(status: int, detail: str) -> JSONResponse:
        return JSONResponse({"detail": detail}, status)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        origin = request.headers.get("origin", "")
        if request.headers.get("host", "") not in hosts or origin not in allowed:
            return refuse(403, "This website is not allowed")
        if request.method == "OPTIONS":
            reply = Response(status_code=204)
            reply.headers["Access-Control-Allow-Methods"] = "GET, POST"
            reply.headers["Access-Control-Allow-Headers"] = "authorization, content-type"
            reply.headers["Access-Control-Max-Age"] = "600"
            if request.headers.get("access-control-request-private-network") == "true":
                reply.headers["Access-Control-Allow-Private-Network"] = "true"
        elif request.url.path != "/pair" and not pairing.allows(
            request.headers.get("authorization", "")
        ):
            reply = refuse(401, "Pair with the agent first")
        elif request.method == "POST" and not _small_json(request):
            reply = refuse(413, "Send a small JSON body")
        else:
            reply = await call_next(request)
        reply.headers["Access-Control-Allow-Origin"] = origin
        reply.headers["Vary"] = "Origin"
        reply.headers["Cache-Control"] = "no-store"
        reply.headers["X-Content-Type-Options"] = "nosniff"
        return reply

    @app.exception_handler(RequestValidationError)
    async def invalid(_request: Request, _error: RequestValidationError):
        return refuse(422, "That request was not understood")  # Without echoing the input back.

    @app.post("/pair")
    async def pair(body: PairRequest):
        if pairing.locked:
            return refuse(429, "Too many wrong codes. Restart the agent")
        token = pairing.exchange(body.code)
        if token:
            return {"token": token}
        if pairing.locked:
            return refuse(429, "Too many wrong codes. Restart the agent")
        return refuse(401, "Wrong or expired code")

    @app.get("/state")
    async def state():
        return runner.state()

    @app.post("/start")
    async def start(settings: AgentSettings):
        return {"problems": await runner.start(settings)}

    @app.post("/stop")
    async def stop():
        await runner.stop()
        return {}

    @app.post("/done")
    async def done():
        await runner.done()
        return {}

    @app.post("/plan")
    async def plan(settings: AgentSettings):
        return {"problems": await runner.read_plan(settings)}

    @app.post("/plan/cancel")
    async def cancel_plan():
        await runner.cancel_plan()
        return {}

    return app


def _small_json(request: Request) -> bool:
    length = request.headers.get("content-length", "")
    return (
        length.isdigit()
        and int(length) <= MAX_BODY
        and request.headers.get("content-type", "").startswith("application/json")
    )
