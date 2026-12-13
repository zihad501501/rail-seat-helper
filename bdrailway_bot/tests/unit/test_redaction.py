"""Tests for redaction module."""

from bdrailway_bot.security.redaction import mask_value, redact_dict, redact_sensitive


def test_redact_bearer_token():
    text = "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xyz.abc"
    redacted = redact_sensitive(text)
    assert "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" not in redacted
    assert "********" in redacted


def test_redact_nid():
    text = "NID: 12345678901234"
    redacted = redact_sensitive(text)
    # Full NID should not appear in redacted output
    assert "12345678901234" not in redacted


def test_redact_phone():
    text = "Phone: 01712345678"
    redacted = redact_sensitive(text)
    assert "01712345678" not in redacted


def test_redact_password():
    text = "Password: mysecretpassword"
    redacted = redact_sensitive(text)
    assert "mysecretpassword" not in redacted
    assert "********" in redacted


def test_redact_otp():
    text = "OTP: 123456"
    redacted = redact_sensitive(text)
    assert "123456" not in redacted
    assert "****" in redacted


def test_mask_value_default():
    result = mask_value("1234567890")
    assert result.endswith("7890")
    assert result.startswith("*")
    assert len(result) == 10


def test_mask_value_custom_visible():
    result = mask_value("1234567890", visible_chars=2)
    assert result.endswith("90")
    assert result.count("*") == 8


def test_mask_value_short_string():
    result = mask_value("abc")
    assert result == "***" or result.endswith("c")


def test_redact_dict_sensitive_keys():
    data = {"password": "secret123!", "name": "John", "phone": "01711111111"}
    redacted = redact_dict(data)
    assert "secret123!" not in str(redacted["password"])
    assert "01711111111" not in str(redacted["phone"])
    assert redacted["name"] == "John"


def test_redact_preserves_non_sensitive():
    data = {"train": "Subarna", "date": "2024-01-01"}
    assert redact_dict(data) == data


def test_redact_phone_without_a_label():
    assert "01712345678" not in redact_sensitive("Logging in as 01712345678 now")
