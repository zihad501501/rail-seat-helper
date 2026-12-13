from enum import StrEnum

from pydantic import BaseModel


class PaymentMethod(StrEnum):
    BKASH = "BKASH"
    NAGAD = "NAGAD"
    ROCKET = "ROCKET"
    CARD = "CARD"
    NEXUS = "NEXUS"


class PaymentInfo(BaseModel):
    method: PaymentMethod | None = None
    amount: float
    currency: str = "BDT"
    transaction_id: str | None = None
    status: str = "pending"


class PaymentCheckpoint(BaseModel):
    payment_url: str | None = None
    payment_info: PaymentInfo
    requires_human: bool = True
    instructions: str = "Complete payment on the official page."
