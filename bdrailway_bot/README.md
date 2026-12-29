# Source code (`bdrailway_bot`)

To use the apps, see [the guide](../README.md). This folder holds what they are made from:

- `chrome_extension/`: the booking code, used by the extension and both apps
- `windows_app/`: the small Windows program that opens it in its own window
- `android_app/`: the Android app that runs it
- `src/`: a separate Python command line tool and simulation dashboard. The apps don't use it.
  Its `agent` command lets [the website](../web/README.md) use it

---

## Table of Contents
1. [First-Time Setup & Health Check](#1-first-time-setup--health-check)
2. [Storing Your Credentials Securely](#2-storing-your-credentials-securely)
3. [Starting the Windows App or Web Dashboard](#3-starting-the-windows-app-or-web-dashboard)
4. [Complete CLI Command Reference (`bdrail`)](#4-complete-cli-command-reference-bdrail)
5. [Configuration Files (`config.yaml` & `preferences.yaml`)](#5-configuration-files-configyaml--preferencesyaml)
6. [Rebuilding All Platform Packages](#6-rebuilding-all-platform-packages)
7. [Running Tests & Linter](#7-running-tests--linter)

---

## 1. First-Time Setup & Health Check

Requires **Python 3.12+** on Windows:

```powershell
Set-Location "D:\Projects\railway ticketing\bdrailway_bot"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python scripts\setup.py
python scripts\health_check.py
```

`health_check.py` verifies:
- Python 3.12+ interpreter
- `config/config.yaml` schema validity
- Bundled live timetable (**164 trains, 269 stations**)
- SQLite booking history database (`bdrailway.db`)
- Windows Credential Vault (`WinVaultKeyring`)
- Installed Chromium browsers (**Chrome**, **Edge**, **Brave**, or Playwright Chromium)

---

## 2. Storing Your Credentials Securely

Save your Bangladesh Railway mobile number in `config/config.yaml` (or pass `RAILWAY_USERNAME` in `.env`), and store your password in **Windows Credential Manager**:

```powershell
.\.venv\Scripts\Activate.ps1
bdrail config set-password
```

- Your railway password is stored in the **OS Credential Store** (`WinVaultKeyring`), never in plaintext files.
- Passenger NIDs and phone numbers in `config/preferences.yaml` are encrypted at rest with **Fernet (`AES-128-CBC + HMAC-SHA256`)** whose key is stored in the OS Credential Store.
- Logs in `logs/app.log` and `logs/error.log` automatically mask phone numbers, NIDs, tokens, OTPs, and passwords.

---

## 3. Starting the Windows App or Web Dashboard

### A. Windows App
```powershell
bdrail desktop
```
This opens `..\windows_app\RailSeatHelper.exe`, which you can also double-click.

### B. Local Web Dashboard (Simulation & Rehearsal UI)
```powershell
bdrail dashboard --host 127.0.0.1 --port 8000
```
Then open `http://127.0.0.1:8000` in your browser to configure journeys, manage encrypted passenger profiles, rehearse sold-out seat watching, and test browser payment notifications.

### C. Agent for the Website
```powershell
bdrail agent --allow-origin https://your-site.example
```
Type the code it shows on the website's **Connect** page. It opens a real browser, holds the seats and leaves the OTP and
payment to you. Keep its window open until you have paid. Use `bdrail --mock agent ...` to simulate instead.
It answers only the address you allow, on this computer.

---

## 4. Complete CLI Command Reference (`bdrail`)

Global flags (`--live-browser`, `--mock`, `--open-time`, etc.) go **before** the subcommand name.

### 4.1 Live Visible Browser Booking (Early Login + Pre-Selection up to Payment)

Signs in early in a visible Chrome/Brave/Edge/Chromium window, syncs with the railway server clock, waits until `--open-time` (re-checking login 10m and 1m before opening), holds your pre-selected seats, clicks `CONTINUE PURCHASE`, pre-fills passengers, fires a **Windows Payment-Ready Notification**, and stops at **OTP / Payment**:

```powershell
# Book at 8:00 AM BD opening time in Google Chrome with exact pre-selected seats
bdrail --live-browser --live-engine chrome --open-time 08:00 book `
  --from Dhaka --to Chattogram --date 2026-12-23 `
  --train "Sonar Bangla Express" --class SNIGDHA -n 2 --seats KA-12,KA-13

# Watch continuously in Brave or Edge for released/returned seats and hold them up to payment
bdrail --live-browser --live-engine brave watch `
  --from Dhaka --to "Cox's Bazar" --date 2026-12-23 `
  --class S_CHAIR -n 2 --seat-pref WINDOW

# Test early login in Microsoft Edge
bdrail --live-browser --live-engine edge login
```

**Global Live Browser Options**:
- `--live-browser`: Drive a real visible browser on `https://eticket.railway.gov.bd`
- `--live-engine [default|chrome|brave|edge|chromium]`: Choose which installed browser to launch
- `--open-time HH:MM`: Wait until exact opening time in Bangladesh Time (`Asia/Dhaka`, e.g., `08:00` or `14:00`) before firing search
- `--auto-continue / --no-auto-continue`: Automatically click `CONTINUE PURCHASE` and pre-fill passengers after holding seats (default: `--auto-continue`)

**Booking Options (`book` and `watch`)**:
- `--from <station>`: Origin station (any of the 269 stations by English name, Bangla name, site name, or code)
- `--to <station>`: Destination station
- `--date YYYY-MM-DD`: Journey date
- `--class <CLASS>`: `AC_B`, `AC_S`, `SNIGDHA`, `F_BERTH`, `F_SEAT`, `F_CHAIR`, `S_CHAIR`, `AC_CHAIR`, `SHOVAN`, `SHULOV`
- `-n / --passengers <1-4>`: Number of seats (1 to 4)
- `--train "<name>"`: Restrict to a specific train
- `--coach <CODE>`: Preferred coach (e.g., `KA`, `KHA`, `THA`)
- `--seats <LIST>`: Comma-separated exact seat numbers in priority order (e.g., `KA-12,KA-13`)
- `--seat-pref [WINDOW|AISLE|ANY]` & `--seat-type [ANY|WINDOW|AISLE|LOWER_BERTH|UPPER_BERTH|CABIN]`

### 4.2 Simulation Mode (`--mock`) & Utility Commands

```powershell
# Simulate train search across any of the 269 stations
bdrail --mock search --from Dhaka --to Sylhet --date 2027-01-15

# Simulate full booking workflow & payment checkpoint
bdrail --mock book --from Dhaka --to Sylhet --date 2027-01-15 --train "Parabat Express" --class S_CHAIR -n 2

# View visual terminal coach seat map
bdrail --mock coach-seats --coach KA --class SNIGDHA

# List all 269+ stations with codes
bdrail stations

# Check current status, masked account, and recorded bookings
bdrail status
bdrail bookings
bdrail config show
```

---

## 5. Configuration Files (`config.yaml` & `preferences.yaml`)

- **`config/config.yaml`** (copied automatically from `config/config.example.yaml` by `scripts/setup.py`):
  - `account.username`: Your registered mobile number
  - `journey`: Default `from_station`, `to_station`, `date`, and `passengers.count` (1–4)
  - `preferences`: Ranked `classes`, `preferred_trains`, `preferred_coaches`, and `preferred_seats`
  - `selection`: `max_price`, `allow_any_train`, `preferred_departure_window`, `minimum_seats`
  - `automation`: `poll_interval_seconds` (min 10s), `backoff_schedule`
  - `notifications.app_notifications_enabled`: `true` (fires native Windows Toast notification when payment is ready)
- **`config/preferences.yaml`**:
  - Stores co-passenger profiles (`name`, Fernet-encrypted `nid`, Fernet-encrypted `phone`, `age`, `gender`). Manageable easily from `bdrail dashboard` → **Passengers**.

---

## 6. Rebuilding All Platform Packages

```powershell
Set-Location "D:\Projects\railway ticketing\bdrailway_bot"
.\.venv\Scripts\python.exe chrome_extension\tools\package_browsers.py
.\.venv\Scripts\python.exe windows_app\build_windows_exe.py
.\.venv\Scripts\python.exe android_app\build_apk.py
```

The finished copies go to the top-level `extension`, `windows_app` and `android_app` folders. Rebuild all three after
changing `chrome_extension`.

Keep `android_app/build/rail_helper_release.jks` and the `.password` file beside it safe and private. They are not on
GitHub, so keep your own copy. Android accepts an update only if it is signed with the same key.

---

## 7. Running Tests & Linter

```powershell
.\.venv\Scripts\ruff.exe check src tests
.\.venv\Scripts\python.exe -m pytest
node --test chrome_extension/tests/*.test.js
.\.venv\Scripts\python.exe chrome_extension\tests\e2e.py
```

The Android tests need a running emulator. They install a test version that can only reach a made-up railway site.

```powershell
.\.venv\Scripts\python.exe android_app\build_apk.py --test
node --test android_app/test/app.test.mjs
```

## Disclaimer

For personal use on your own account. You are responsible for complying with the terms of service of the Bangladesh Railway e-ticketing platform.
