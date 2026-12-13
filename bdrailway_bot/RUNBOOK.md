# Operational Runbook

Everything here is a simulation. See the note in [README.md](README.md).

## 1. Install and configure
- Follow [docs/SETUP.md](docs/SETUP.md).
- Set your journey on the dashboard's **Config & Journey** page, or edit `config/config.yaml`.
- Save your password with `bdrail config set-password`. It goes to the OS credential store.

## 2. Run
- Dashboard: `bdrail dashboard`
- Terminal: `bdrail --mock book --from Dhaka --to Sylhet --date YYYY-MM-DD`

## 3. Payment step
- Terminal: answer `y` to pretend the payment succeeded. Anything else leaves it unbooked.
- Dashboard: finish or cancel on the simulated checkout page.
- With no terminal attached (a script or pipe), payment cannot be confirmed, so nothing is booked.

## 4. Logs and records
- Logs are in `logs/`. Phone numbers, NIDs and passwords are masked.
- Past bookings: `bdrail bookings`, or the dashboard's **Bookings** page. They are stored in `bdrailway.db`.
