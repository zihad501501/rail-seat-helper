# API Discovery Guide

This document describes how to discover and document the Bangladesh Railway e-ticketing API endpoints.

## Step-by-Step Chrome DevTools Inspection

1. Open Google Chrome in Incognito mode.
2. Navigate to `https://eticket.railway.gov.bd/`.
3. Open Developer Tools (F12 or Ctrl+Shift+I).
4. Go to the **Network** tab.
5. Check "Preserve log" and filter by "Fetch/XHR".
6. Perform the action (e.g., login, search).
7. Inspect the requests, payload, headers, and responses.

## Discovered Endpoints

| Function | Method | Endpoint | Auth | Request | Response | Notes |
|----------|--------|----------|------|---------|----------|-------|
| Login | POST | DISCOVERY_REQUIRED | Bearer/Cookie | JSON/Form | JSON | May include CAPTCHA |
| Stations | GET | DISCOVERY_REQUIRED | None | None | JSON | Cached on client side |
| Search | POST | DISCOVERY_REQUIRED | Bearer | JSON | JSON | - |
| Availability | GET/POST | DISCOVERY_REQUIRED | Bearer | Query/JSON | JSON | - |
| Seat Selection | POST | DISCOVERY_REQUIRED | Bearer | JSON | JSON | Locks seats |
| Booking | POST | DISCOVERY_REQUIRED | Bearer | JSON | JSON | Passenger info |
| Payment Init | POST | DISCOVERY_REQUIRED | Bearer | JSON | JSON | Redirect URL |
| Booking Confirm| POST | DISCOVERY_REQUIRED | Bearer | JSON | JSON | PNR generated |
| Logout | POST | DISCOVERY_REQUIRED | Bearer | None | JSON | Clears session |

## What to Record

- Full URL
- HTTP Method
- Required Headers (e.g., `Authorization`, `X-CSRF-Token`, `User-Agent`)
- Payload structure (JSON schema or Form fields)
- Response structure (Success and Error formats)
- HTTP Status Codes used

## Redaction Reminders

Never commit actual tokens, NIDs, phone numbers, or passwords to this file. Use `[REDACTED]` or fake data in examples.

## Security Notes

The API may use anti-bot measures such as:
- CAPTCHAs (Cloudflare/reCAPTCHA)
- Rate limiting by IP
- Referer and Origin header checking
- Custom encryption for sensitive payloads
