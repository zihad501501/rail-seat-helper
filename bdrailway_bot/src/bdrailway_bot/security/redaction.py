"""Redaction module to secure sensitive data in logs and outputs."""

import copy
import re

SENSITIVE_PATTERNS = {
    "bearer_token": (
        re.compile(r"Authorization: Bearer [a-zA-Z0-9\-\._~+/]+=*"),
        r"Authorization: Bearer ********",
    ),
    "nid": (
        re.compile(r"(?i)\b(nid|national\s*id)[\s\:\=]*(\d{6,13})(\d{4})\b"),
        r"\1 \2****",
    ),  # simplistic NID mask, will use function for logic
    "phone": (re.compile(r"(?i)\b(phone|mobile)[\s\:\=]*(01\d{5})(\d{4})\b"), r"\1 ********\3"),
    "bare_phone": (re.compile(r"(?<!\d)(?:\+?88)?01[3-9]\d{4}(\d{4})(?!\d)"), r"*******\1"),
    "password": (re.compile(r"(?i)\b(password|pwd)[\s\:\=]*(\S+)\b"), r"\1 ********"),
    "otp": (re.compile(r"(?i)\b(otp|code)[\s\:\=]*(\d{4,6})\b"), r"\1 ****"),
    "card": (re.compile(r"\b(?:\d[ -]*?){13,16}\b"), r"****-****-****-****"),
    "cvv": (re.compile(r"(?i)\b(cvv|cvc)[\s\:\=]*(\d{3,4})\b"), r"\1 ***"),
}


def redact_sensitive(text: str) -> str:
    """Replaces sensitive patterns with masked versions."""
    if not isinstance(text, str):
        text = str(text)

    redacted_text = text
    for name, (pattern, replacement) in SENSITIVE_PATTERNS.items():
        if name in ("nid", "phone"):
            # Custom masking to keep last 4
            def mask_match(m):
                prefix = m.group(1)
                secret = m.group(2)
                visible = m.group(3)
                return f"{prefix} {'*' * len(secret)}{visible}"

            redacted_text = pattern.sub(mask_match, redacted_text)
        elif name == "password":

            def mask_pass(m):
                return f"{m.group(1)} ********"

            redacted_text = pattern.sub(mask_pass, redacted_text)
        elif name == "otp":

            def mask_otp(m):
                return f"{m.group(1)} ****"

            redacted_text = pattern.sub(mask_otp, redacted_text)
        else:
            redacted_text = pattern.sub(replacement, redacted_text)

    return redacted_text


def mask_value(value: str, visible_chars: int = 4) -> str:
    """Generic masker."""
    if not value:
        return ""
    if len(value) <= visible_chars:
        return "*" * len(value)
    return "*" * (len(value) - visible_chars) + value[-visible_chars:]


def redact_dict(data: dict) -> dict:
    """Deep copy and redact sensitive keys in dicts."""
    copied = copy.deepcopy(data)
    sensitive_keys = {"username", "password", "token", "nid", "phone", "otp", "cvv", "card"}

    def _redact_recursive(d):
        if isinstance(d, dict):
            for k, v in d.items():
                if any(sk in k.lower() for sk in sensitive_keys) and isinstance(v, str):
                    d[k] = mask_value(v)
                else:
                    _redact_recursive(v)
        elif isinstance(d, list):
            for item in d:
                _redact_recursive(item)

    _redact_recursive(copied)
    return copied
