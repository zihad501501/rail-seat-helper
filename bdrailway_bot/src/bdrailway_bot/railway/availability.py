from datetime import date

from pydantic import BaseModel


class SeatAvailability(BaseModel):
    class_name: str
    total_seats: int
    available_seats: int
    fare: float
    is_available: bool


class TrainAvailability(BaseModel):
    train_id: str
    train_name: str
    journey_date: date
    classes: list[SeatAvailability]

    def best_available(self, preferred_classes: list[str]) -> SeatAvailability | None:
        avail_dict = {
            c.class_name: c for c in self.classes if c.is_available and c.available_seats > 0
        }
        for pref in preferred_classes:
            if pref in avail_dict:
                return avail_dict[pref]
        return next((c for c in self.classes if c.is_available and c.available_seats > 0), None)

    def has_seats(self, class_name: str, count: int) -> bool:
        for c in self.classes:
            if c.class_name == class_name:
                return c.available_seats >= count
        return False
