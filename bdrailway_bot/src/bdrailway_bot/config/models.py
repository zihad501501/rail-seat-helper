"""Pydantic configuration models."""

from datetime import date, time

from pydantic import BaseModel, Field, ValidationInfo, model_validator

from bdrailway_bot.security.redaction import mask_value
from bdrailway_bot.utils.time import now_bd


class AccountConfig(BaseModel):
    username: str
    use_saved_session: bool = True


class JourneyPassengers(BaseModel):
    count: int = Field(ge=1, le=4)


class JourneyConfig(BaseModel):
    from_station: str
    to_station: str
    date: date
    passengers: JourneyPassengers

    @model_validator(mode="after")
    def validate_journey(self, info: ValidationInfo) -> "JourneyConfig":
        if self.from_station.strip().lower() == self.to_station.strip().lower():
            raise ValueError("Origin and destination must be different stations")
        # Commands that take their own --date may load a config whose saved date has passed.
        allow_past = bool(info.context and info.context.get("allow_past_journey"))
        if not allow_past and self.date < now_bd().date():
            raise ValueError("Journey date cannot be in the past")
        return self


class PreferencesConfig(BaseModel):
    classes: list[str]
    preferred_trains: list[str] = Field(default_factory=list)
    preferred_coaches: list[str] = Field(default_factory=list)
    seat_preference: str = "ANY"
    seat_type: str = "ANY"
    preferred_seats: list[str] = Field(default_factory=list)


class DepartureWindow(BaseModel):
    start: time
    end: time


class SelectionConfig(BaseModel):
    max_price: float | None = None
    allow_any_train: bool = False
    preferred_departure_window: DepartureWindow | None = None
    minimum_seats: int = 1
    preferred_coach: str | None = None
    seat_preference: str | None = "ANY"
    seat_type: str | None = "ANY"


class AutomationConfig(BaseModel):
    monitoring_enabled: bool = True
    poll_interval_seconds: int = Field(default=30, ge=10)
    max_retries: int = 3
    backoff_schedule: list[int] = Field(
        default_factory=lambda: [30, 30, 45, 60, 90, 120], min_length=1
    )


class HumanCheckpointConfig(BaseModel):
    captcha: bool = True
    otp: bool = True
    payment: bool = True
    auto_open_browser: bool = True
    payment_browser: str | None = "default"
    timeout: int = 900


class NotificationConfig(BaseModel):
    app_notifications_enabled: bool = True
    telegram_enabled: bool = False


class BrowserConfig(BaseModel):
    headless: bool = False
    slow_mo: int = 100
    user_data_dir: str = "browser_data"


class AppConfig(BaseModel):
    account: AccountConfig
    journey: JourneyConfig
    preferences: PreferencesConfig
    selection: SelectionConfig = Field(default_factory=SelectionConfig)
    automation: AutomationConfig = Field(default_factory=AutomationConfig)
    human_checkpoint: HumanCheckpointConfig = Field(default_factory=HumanCheckpointConfig)
    notifications: NotificationConfig = Field(default_factory=NotificationConfig)
    browser: BrowserConfig = Field(default_factory=BrowserConfig)


class PassengerProfile(BaseModel):
    name: str
    nid: str
    age: int = Field(ge=0, le=150)
    gender: str
    phone: str

    def masked_nid(self) -> str:
        return mask_value(self.nid)
