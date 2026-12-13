"""Custom exceptions for bdrailway_bot."""


class BDRailwayError(Exception):
    """Base exception for BDRailway Bot."""

    pass


class AuthenticationError(BDRailwayError):
    """Login failures."""

    pass


class SessionExpiredError(AuthenticationError):
    """Session timeout."""

    pass


class LiveApiUnavailableError(BDRailwayError):
    """The live railway API integration has not been implemented."""

    pass


class RateLimitedError(BDRailwayError):
    """HTTP 429 Error."""

    def __init__(self, message: str, retry_after: float | None = None):
        super().__init__(message)
        self.retry_after = retry_after


class AvailabilityError(BDRailwayError):
    """No trains/seats available."""

    pass


class BookingError(BDRailwayError):
    """Booking failures."""

    pass


class DuplicateBookingError(BookingError):
    """Duplicate booking detected."""

    pass


class PaymentRequiredError(BDRailwayError):
    """Payment step reached."""

    pass


class HumanActionRequiredError(BDRailwayError):
    """Checkpoint needed."""

    def __init__(self, message: str, checkpoint_type: str):
        super().__init__(message)
        self.checkpoint_type = checkpoint_type


HumanActionRequired = HumanActionRequiredError


class CaptchaRequiredError(HumanActionRequiredError):
    """Captcha checkpoint needed."""

    def __init__(self, message: str):
        super().__init__(message, checkpoint_type="captcha")


class OTPRequiredError(HumanActionRequiredError):
    """OTP checkpoint needed."""

    def __init__(self, message: str):
        super().__init__(message, checkpoint_type="otp")


class PaymentAuthRequiredError(HumanActionRequiredError):
    """Payment auth checkpoint needed."""

    def __init__(self, message: str):
        super().__init__(message, checkpoint_type="payment")


class ConfigurationError(BDRailwayError):
    """Invalid configuration."""

    pass


class StationNotFoundError(BDRailwayError):
    """Unknown station."""

    pass


class BrowserError(BDRailwayError):
    """Playwright issues."""

    pass


class NetworkError(BDRailwayError):
    """Connection issues."""

    pass
