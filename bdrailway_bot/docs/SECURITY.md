# Security Guidelines

## Credential Storage
The railway password is stored in the OS credential store (`bdrail config set-password`), never in a file. The account username (a phone number) is in `config/config.yaml`, so do not share that file.

## Encryption at Rest
Passenger NIDs and phone numbers in `config/preferences.yaml` are encrypted with Fernet. The key is in the OS credential store unless `ENCRYPTION_KEY` is set. The SQLite database stores journeys and booking references, not credentials.

## Payment Details
The app never asks for or accepts a PIN, OTP or card number. Pay only on the official site.

## Log Redaction
All loguru output is filtered through the `redaction` module.
- Bearer tokens are truncated.
- NID numbers are masked except the last 4 digits when labelled as an NID.
- Phone numbers are masked except the last 4 digits.
- Passwords and OTPs are replaced with asterisks (`***`).

## Session Security
Cookies and tokens must be invalidated on failure and not reused across stale sessions. Browser profiles (if Playwright is used) must be stored in secure, restricted directories.

## .env Exclusion
The `.env` file and `*.db` files are listed in `.gitignore` to prevent accidental exposure.

## What is never stored / logged
- Full Plaintext Passwords
- Full Credit Card / Payment Details
- Full NID in logs
