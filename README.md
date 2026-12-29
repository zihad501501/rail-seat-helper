# RailPilot

**Your Journey. Your Control.**

A railway journey planning and booking assistant for Bangladesh Railway, in English and বাংলা. You plan the trip and choose
your seats early. When tickets open, RailPilot searches in your own browser, holds the seats and hands over to you to pay.

It is unofficial, for personal use with your own railway account, and not connected with Bangladesh Railway.

![The landing page: a live chart of every train between Dhaka and Chattogram today](docs/screenshots/landing.webp)

## Status

| Part | State |
|---|---|
| Website | Complete. Tested locally, not yet deployed |
| Browser extension 1.7.0 | Complete. Tested against a copy of the railway site, **not on the real one** |
| Local Python agent | Prototype for people comfortable with a terminal. Same testing as the extension |
| Android and Windows apps | Source updated and compiles. The finished files here are still the older 1.6.0, under the old name |

What was run is in the [test report](TEST_REPORT.md). What it can't do is in [features and limitations](FEATURES_AND_LIMITATIONS.md).

## Main features

- **Train graph**: every train on your route drawn as a line across the day, so times and speeds compare at a glance.
- **Trip planner**: 269 stations and 164 trains, a two-week opening calendar, trains and classes in your order of choice.
- **Seat map**: the coach drawn from above. Pick seats in order, with backups.
- **Booking view**: a countdown to the opening, live steps and a loud alert when it is time to pay.
- **Practice mode**: a full rehearsal with invented seats. It is marked everywhere and never contacts the railway.
- **Passengers, history and notifications**, kept in your browser only.
- English and বাংলা, light and dark, phone to desktop.

You always enter the OTP and pay yourself. RailPilot doesn't get around CAPTCHA, sign-in or the railway's limits, and never
says a ticket is booked: only the railway can confirm that.

## Screenshots

| | |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.webp) | ![Trip planner](docs/screenshots/trip.webp) |
| ![Seat map](docs/screenshots/seats.webp) | ![Booking, dark theme](docs/screenshots/booking-dark.webp) |
| ![Connecting a booking tool](docs/screenshots/connect.webp) | <img src="docs/screenshots/bangla-phone-home.webp" width="190" alt="Dashboard in Bangla on a phone"> <img src="docs/screenshots/extension-popup.webp" width="250" alt="The extension"> |

These show practice mode. The seats are invented.

## How it fits together

The website plans and shows. It never signs in or contacts the railway. The extension or the agent, on your own computer,
does the searching. The railway's site decides who gets a seat. See [ARCHITECTURE.md](ARCHITECTURE.md).

**Built with** Next.js 16, React 19, TypeScript, Tailwind CSS 4 and Motion (website), plain JavaScript on Manifest V3
(extension), Python 3.12+ with FastAPI and Playwright (agent), Java (Android) and C# (Windows).

| Folder | What it holds |
|---|---|
| `web/` | The website, and the only part to deploy |
| `extension/` | The finished extension, ready to load |
| `bdrailway_bot/` | Source of the extension, agent and both apps |
| `android_app/`, `windows_app/` | The finished 1.6.0 apps |
| `docs/screenshots/` | The pictures above |

## Install

**Website, on your computer.** Needs Node.js 20.9 or later.

```bash
cd web && npm ci && npm run build && npm start
```

Open http://localhost:3000. For development use `npm run dev`. More is in [web/README.md](web/README.md).

**Extension.** On a computer, open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose
`extension/chrome` (or `brave`, `edge`). Open the website, press the RailPilot icon, then **Connect this website**.
Details: [extension/README.md](extension/README.md).

**Python agent**, instead of the extension. Needs Python 3.12 or later.

```bash
cd bdrailway_bot && python -m venv .venv && .venv/bin/pip install -e .
```

```bash
.venv/bin/bdrail agent --allow-origin http://localhost:3000
```

Type the code it shows on the website's **Connect** page. On Windows the commands are in `.venv\Scripts\`. Add `--mock`
before `agent` to simulate.

**Apps.** They work without the website: [Android](android_app/README.md), [Windows](windows_app/README.md).

Use only one tool for a booking. Two at once can sign each other out.

**Put the website online:** [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## Set up a booking in the extension or apps

1. Open **Railway sign-in**. Type your railway phone number and password, then press **Save for early login**.
   You can skip this and sign in on the railway page yourself. In the finished 1.6.0 apps this part is called
   **Early login & auto-checkout** and is at the top.
2. Choose **From**, **To**, the **Journey date** and the time **Tickets open at**. Tickets open 10 days ahead.
3. Press the trains in the order you want them, then the classes. No train pressed means any train will do.
4. Choose how many seats, up to 4.
5. Press **Show seat plan** to see the real coaches and press the seats you want. Choose a few extra as
   backups. If your seats are gone, it takes the nearest free ones.
6. Press **Test** beside **Alert me when it is time to pay**, and check that you hear and see the alert.
7. Press **Get ready for opening**. If the date is already on sale, the button says **Look for seats now**.

Do this at least 15 minutes before the opening.

## At the opening

- It checks that you are signed in, then searches at the opening time by the railway's own clock.
- When seats are held you get a loud alert: **Seats held. Time for payment**. Press **Open and pay**.
- Check the train, date and seats. Enter the OTP from the railway, then pay. The site holds seats for a short time only.
- If the site shows "Verify you are human", it alerts you and waits. Tick the box yourself and it carries on.

## Good to know

- Nothing can promise a seat. The railway site takes about 5 to 7 seconds to answer a search, and many people search at once.
- It never enters an OTP or payment details, never gets around a security check, and uses one account.
- The saved password on a computer is scrambled, but anyone who can use your Windows account could get it back.
  On Android it is locked with the phone's own key store. Press **Clear** to remove it.
- **Sold out?** **Look for other tickets** checks longer tickets and two joined tickets on the same trains.

## Known limitations

- Not yet run on the real railway site. Try one booking before relying on it.
- The website can't book by itself, and phones can't book through it.
- The extension isn't in the Chrome Web Store.

The full list is in [FEATURES_AND_LIMITATIONS.md](FEATURES_AND_LIMITATIONS.md).

## For changing the code

The apps and the extension are made from [bdrailway_bot/](bdrailway_bot/README.md). `extension/` holds only finished
copies, so changes made there are lost at the next build. Also see [CHANGELOG.md](CHANGELOG.md) and
[SECURITY_AUDIT_REPORT.md](SECURITY_AUDIT_REPORT.md).
