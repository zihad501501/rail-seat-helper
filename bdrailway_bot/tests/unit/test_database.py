"""Tests for database repository."""

from datetime import date


def test_save_journey(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    assert j.id is not None
    assert j.origin == "Dhaka"
    assert j.destination == "Chattogram"


def test_save_booking_attempt(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    attempt = repository.save_booking_attempt(j.id, "TRAIN_001", "searching")
    assert attempt.id is not None
    assert attempt.state == "searching"


def test_update_booking_attempt(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    attempt = repository.save_booking_attempt(j.id, "TRAIN_001", "searching")
    repository.update_booking_attempt(attempt.id, "success")
    # Verify the state was updated by checking recent attempts
    recent = repository.get_recent_attempts(j.id, minutes=5)
    assert any(a.state == "success" for a in recent)


def test_save_booking(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    b = repository.save_booking("PNR123", j.id, "Subarna Express", "S1-23,S1-24", "success")
    assert b.id is not None
    assert b.booking_reference == "PNR123"


def test_has_existing_booking_true(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    repository.save_booking("PNR999", j.id, "Subarna Express", "S1-10", "success")
    assert repository.has_existing_booking(
        "Dhaka", "Chattogram", date(2026, 10, 2), "Subarna Express"
    )


def test_has_existing_booking_false(repository):
    assert not repository.has_existing_booking("Dhaka", "Sylhet", date(2026, 10, 2), "Nonexistent")


def test_get_all_bookings(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    repository.save_booking("PNR_A", j.id, "Train A", "S1-1", "success")
    repository.save_booking("PNR_B", j.id, "Train B", "S2-1", "failed")
    bookings = repository.get_all_bookings()
    assert len(bookings) >= 2


def test_get_booking_by_reference(repository):
    j = repository.save_journey("Dhaka", "Chattogram", date(2026, 10, 2))
    repository.save_booking("PNR_FIND", j.id, "Subarna Express", "S1-5", "success")
    found = repository.get_booking_by_reference("PNR_FIND")
    assert found is not None
    assert found.booking_reference == "PNR_FIND"


def test_get_booking_by_reference_not_found(repository):
    found = repository.get_booking_by_reference("NONEXISTENT")
    assert found is None


def test_confirmed_status_also_counts_as_existing_booking(repository):
    j = repository.save_journey("Dhaka", "Sylhet", date(2026, 10, 2))
    repository.save_booking("BD-1", j.id, "Parabat Express", "KA-1", "CONFIRMED")
    assert repository.has_existing_booking("Dhaka", "Sylhet", date(2026, 10, 2), "Parabat Express")
