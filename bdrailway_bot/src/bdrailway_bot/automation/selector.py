"""Train selection engine with configurable rules."""

from bdrailway_bot.config.models import SelectionConfig
from bdrailway_bot.railway.trains import SearchResponse, TrainResult
from bdrailway_bot.utils.logging import get_logger
from bdrailway_bot.utils.time import parse_time, time_in_window


class TrainSelector:
    """Selects the best matching train based on configurable rules."""

    def __init__(
        self,
        config: SelectionConfig,
        preferences_classes: list[str],
        preferred_trains: list[str],
    ):
        self.config = config
        self.preferred_classes = preferences_classes
        self.preferred_trains = preferred_trains
        self._logger = get_logger("automation.selector")

    def find_matches(self, response: SearchResponse) -> list[TrainResult]:
        """Find all trains matching selection criteria."""
        matches = []
        for train in response.trains:
            if self._matches_criteria(train):
                matches.append(train)
        self._logger.info(f"Found {len(matches)} matching trains out of {len(response.trains)}")
        return matches

    def select_best(self, trains: list[TrainResult]) -> TrainResult | None:
        """Select the single best train from candidates."""
        if not trains:
            return None

        scored = sorted(trains, key=lambda t: self._score_train(t), reverse=True)
        best = scored[0]
        self._logger.info(
            f"Selected best train: {best.train_name} (score: {self._score_train(best):.1f})"
        )
        return best

    def _matches_criteria(self, train: TrainResult) -> bool:
        """Check if a train matches all selection criteria."""
        # Check departure window if configured
        if self.config.preferred_departure_window:
            try:
                dep_time = parse_time(train.departure_time)
                if not time_in_window(
                    dep_time,
                    self.config.preferred_departure_window.start,
                    self.config.preferred_departure_window.end,
                ):
                    return False
            except (ValueError, AttributeError):
                pass  # Can't parse time, don't filter

        # Check preferred trains (if specified and allow_any_train is False)
        if (
            self.preferred_trains
            and not self.config.allow_any_train
            and self._preference_rank(train) is None
        ):
            return False

        return self.best_class(train) is not None

    def best_class(self, train: TrainResult) -> str | None:
        """The most preferred class with enough seats within the price limit.

        With no preferred classes configured, any class the train offers is acceptable.
        """
        candidates = self.preferred_classes or [
            c.get("class_name") for c in train.available_classes
        ]
        for cls_name in candidates:
            if not train.has_class(cls_name):
                continue
            if not train.is_available(cls_name, self.config.minimum_seats):
                continue
            if (
                self.config.max_price is not None
                and train.get_fare(cls_name) > self.config.max_price
            ):
                continue
            return cls_name
        return None

    def _preference_rank(self, train: TrainResult) -> int | None:
        """Position in the preferred list, ignoring case; None if not listed."""
        names = [n.strip().lower() for n in self.preferred_trains]
        name = train.train_name.strip().lower()
        return names.index(name) if name in names else None

    def _score_train(self, train: TrainResult) -> float:
        """Score based on preference matching."""
        score = 0.0

        # Train preference score
        rank = self._preference_rank(train)
        if rank is not None:
            score += (len(self.preferred_trains) - rank) * 10

        # Class preference score
        best_class = self.best_class(train)
        if best_class in self.preferred_classes:
            idx = self.preferred_classes.index(best_class)
            score += (len(self.preferred_classes) - idx) * 5

        # Availability bonus
        total_avail = sum(
            c.get("available_seats", 0)
            for c in train.available_classes
            if c.get("class_name") in self.preferred_classes
        )
        score += min(total_avail, 50) * 0.1  # Cap bonus at 5 points

        return score
