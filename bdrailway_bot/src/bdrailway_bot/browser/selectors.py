"""Verified CSS selectors for https://eticket.railway.gov.bd (Angular SPA)."""


class LoginSelectors:
    USERNAME_INPUT = (
        'input[placeholder*="mobile" i], input[formcontrolname*="mobile" i], '
        'input[name="mobile_number"], input#mobile_number, input[type="tel"]'
    )
    PASSWORD_INPUT = (
        'input[type="password"], input[formcontrolname*="password" i], input[name="password"]'
    )
    LOGIN_BUTTON = (
        'button.login-form-submit-btn, app-login button[type="submit"], '
        'form button[type="submit"], button#login'
    )
    CHALLENGE_WIDGET = (
        'iframe[src*="challenges.cloudflare.com"], .cf-turnstile, '
        'input[name="cf-turnstile-response"]'
    )
    OTP_INPUT = 'input[name*="otp" i], input[placeholder*="otp" i], input[formcontrolname*="otp" i]'
    ERROR_MESSAGE = ".error-message, .alert-danger, .swal2-popup"
    LOGGED_IN_INDICATOR = 'app-search-result, .railway-logged-user, a[href*="logout" i]'


class SearchSelectors:
    SEARCH_ROOT = "app-search-result"
    NO_TRAIN_MSG = ".no-ticket-found-first-msg"
    RATE_LIMIT_POPUP = ".swal2-popup"


class TrainListSelectors:
    TRAIN_CARD = "app-single-trip"
    TRAIN_NAME = "h2"
    COLLAPSIBLE_BODY = ".trip-collapsible"
    COLLAPSED_OPEN_CLASS = "trip-collapsed"
    COLLAPSE_TOGGLE_BTN = ".trip-collapse-btn"
    CLASS_CARD = ".single-seat-class"
    CLASS_NAME = ".seat-class-name"
    CLASS_FARE = ".seat-class-fare"
    AVAILABLE_COUNT = ".all-seats"
    BOOK_NOW_BUTTON = ".book-now-btn"


class SeatMapSelectors:
    LAYOUT_ROOT = "app-seat-layout"
    BOGIE_SELECT = "#select-bogie"
    SEAT_ROW = ".seat-row"
    SEAT_BUTTON = ".btn-seat"
    SEAT_AVAILABLE_CLASS = "seat-available"
    SEAT_SELECTED_CLASS = "seat-selected"
    SEAT_BOOKED_CLASS = "seat-booked"
    SEAT_HIDDEN_CLASS = "seat-hidden"
    SEAT_PENDING_CLASS = "request_pending"
    CONTINUE_PURCHASE_BTN = ".continue-btn"
    CLOSE_LAYOUT_BTN = ".btn-close-seat-layout"


class BookingSelectors:
    PASSENGER_NAME = 'input[name*="name" i], input[formcontrolname*="name" i]'
    PASSENGER_EMAIL = 'input[type="email"], input[formcontrolname*="email" i]'
    PASSENGER_NID = 'input[name*="nid" i], input[formcontrolname*="nid" i]'
    PASSENGER_PHONE = 'input[name*="phone" i], input[name*="mobile" i]'
    PASSENGER_AGE = 'input[name*="age" i]'
    PASSENGER_GENDER = 'select[name*="gender" i], select[formcontrolname*="gender" i]'
    CAPTCHA_CONTAINER = 'iframe[src*="challenges.cloudflare.com"], .cf-turnstile'
    SUBMIT_BUTTON = 'button.continue-btn, button[type="submit"]'


class PaymentSelectors:
    PAYMENT_OPTIONS = '.payment-method, [data-payment], .pg-card, [class*="payment"]'
    CONFIRM_BUTTON = (
        'button:has-text("PROCEED TO PAY"), button:has-text("Pay"), button:has-text("Confirm")'
    )
    AMOUNT_DISPLAY = ".total-amount, .fare-amount"


class CommonSelectors:
    LOADING_SPINNER = '.loading, .spinner, [class*="loading"]'
    SUCCESS_MESSAGE = ".success, .alert-success"
    ERROR_ALERT = ".error, .alert-danger, .alert-error, .swal2-popup"
    BOOKING_REFERENCE = '.booking-ref, .pnr-number, [class*="reference"]'
