"""Logging utilities."""

import sys
from pathlib import Path
from typing import TYPE_CHECKING

from loguru import logger

from bdrailway_bot.security.redaction import redact_sensitive

if TYPE_CHECKING:
    from loguru import Logger  # exists only in loguru's type stubs, not at runtime


def setup_logging(log_level: str = "INFO", log_dir: Path = Path("logs")):
    """Configures loguru with console and file sinks."""
    log_dir.mkdir(parents=True, exist_ok=True)

    logger.remove()

    def redaction_filter(record):
        record["message"] = redact_sensitive(record["message"])
        return True

    log_format = (
        "{time:YYYY-MM-DD HH:mm:ss.SSS} | {level:<8} | {name}:{function}:{line} | {message}"
    )

    logger.add(
        sys.stderr,
        level=log_level.upper(),
        format=log_format,
        filter=redaction_filter,
        colorize=True,
    )

    logger.add(
        log_dir / "app.log",
        level="DEBUG",
        format=log_format,
        filter=redaction_filter,
        rotation="10 MB",
        retention="30 days",
    )

    logger.add(
        log_dir / "error.log",
        level="ERROR",
        format=log_format,
        filter=redaction_filter,
        rotation="10 MB",
        retention="30 days",
    )


def get_logger(name: str) -> "Logger":
    """Returns a context-bound logger."""
    return logger.bind(name=name)
