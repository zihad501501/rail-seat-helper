from pydantic import BaseModel


class Seat(BaseModel):
    seat_id: str
    seat_number: str
    coach: str
    class_name: str
    is_available: bool = True
    fare: float = 0.0
    seat_type: str = "WINDOW"  # WINDOW, AISLE, MIDDLE, LOWER_BERTH, UPPER_BERTH, CABIN
    row: int = 1
    column: str = "A"

    @property
    def is_booked(self) -> bool:
        return not self.is_available


class SeatSelection(BaseModel):
    seats: list[Seat]
    total_fare: float
    class_name: str
    coach: str


class CoachLayout(BaseModel):
    coach: str
    class_name: str
    total_seats: int
    available_seats: int
    booked_seats: int
    rows: int
    columns_left: list[str] = ["A", "B"]
    columns_right: list[str] = ["C", "D"]
    seats: list[Seat] = []
