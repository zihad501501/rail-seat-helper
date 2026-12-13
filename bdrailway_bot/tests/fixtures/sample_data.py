"""Sanitized sample data for tests."""

from datetime import date, datetime, timedelta

SAMPLE_TRAIN_RESULT = {
    "train_id": "701",
    "train_name": "Subarna Express",
    "departure_time": "15:00",
    "arrival_time": "20:30",
    "duration": "5h 30m",
    "available_classes": [
        {"class_name": "SNIGDHA", "available_seats": 20, "fare": 800},
        {"class_name": "SHOVAN", "available_seats": 50, "fare": 400},
    ],
}

SAMPLE_SEARCH_RESPONSE = {
    "search_time": datetime.now().isoformat(),
    "total_found": 3,
    "trains": [
        SAMPLE_TRAIN_RESULT,
        {
            "train_id": "703",
            "train_name": "Sonar Bangla Express",
            "departure_time": "07:00",
            "arrival_time": "12:15",
            "available_classes": [
                {"class_name": "SNIGDHA", "available_seats": 5, "fare": 800},
            ],
        },
        {
            "train_id": "705",
            "train_name": "Mohanagar Express",
            "departure_time": "21:00",
            "arrival_time": "03:30",
            "available_classes": [
                {"class_name": "SNIGDHA", "available_seats": 0, "fare": 750},
                {"class_name": "SHOVAN", "available_seats": 10, "fare": 350},
            ],
        },
    ],
}

SAMPLE_BOOKING_RESULT_SUCCESS = {
    "success": True,
    "booking_reference": "PNR12345678",
    "status": "confirmed",
    "message": "Booking successful",
    "train_name": "Subarna Express",
    "journey_date": (date.today() + timedelta(days=2)).isoformat(),
    "seat_info": "JA-12, JA-13",
    "fare": 1600.0,
    "timestamp": datetime.now().isoformat(),
}

SAMPLE_BOOKING_RESULT_FAILURE = {
    "success": False,
    "booking_reference": None,
    "status": "failed",
    "message": "Payment failed",
    "timestamp": datetime.now().isoformat(),
}

SAMPLE_PASSENGERS = [
    {
        "name": "Test User",
        "nid": "1234567890",
        "age": 30,
        "gender": "male",
        "phone": "01712345678",
    }
]

SAMPLE_CONFIG = {
    "account": {
        "username": "01711111111",
        "use_saved_session": True,
    },
    "journey": {
        "from_station": "Dhaka",
        "to_station": "Chattogram",
        "date": (date.today() + timedelta(days=2)).isoformat(),
        "passengers": {"count": 2},
    },
    "preferences": {
        "classes": ["SNIGDHA", "S_CHAIR"],
        "preferred_trains": ["Subarna Express"],
    },
    "selection": {
        "max_price": None,
        "allow_any_train": False,
        "minimum_seats": 2,
    },
    "automation": {
        "monitoring_enabled": True,
        "poll_interval_seconds": 30,
        "max_retries": 3,
    },
    "human_checkpoint": {
        "captcha": True,
        "otp": True,
        "payment": True,
    },
    "notifications": {
        "telegram_enabled": False,
    },
    "browser": {
        "headless": False,
        "slow_mo": 100,
        "user_data_dir": "browser_data",
    },
}
