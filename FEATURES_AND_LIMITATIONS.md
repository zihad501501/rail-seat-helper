# RailPilot features and limitations

## Works

| Feature | Notes |
|---|---|
| Trip planning | 269 stations and 164 trains, in either script, from the timetable saved on 12 December 2026 |
| Train graph | Every train on a route, on the landing page, dashboard and planner. The train list shows the same data as a table |
| Dashboard | Next trip, booking progress, what is connected, recent activity and past bookings |
| Seat choice | With backups. Live plans through the extension |
| Booking up to payment | Through the extension or agent. Live steps, countdown, stop, alerts |
| Other tickets when sold out | Longer or joined tickets, through the extension |
| Practice mode | A full rehearsal without contacting the railway, labelled on every page |
| Passengers | Encrypted in the browser |
| History and notifications | Kept in the browser. Search and filters |
| English and বাংলা, light and dark | Both remembered. Bangla has its own digits, dates and times |
| Phone, tablet and computer layouts | 320 to 1920 pixels wide. Follows the reduced motion setting |

## Left to the person, on purpose

OTP, payment, "Verify you are human" checks, and saying whether the ticket arrived. Nothing here gets around a security
check, a sign-in or the railway's request limits.

## Limitations

- **The new code hasn't been run on the real railway site.** It was tested with a copy of the site's structure from
  12 December 2026. If the site has changed, the booking tools may need changes. Try one booking before relying on it.
- **Nothing can promise a seat.**
- **The website can't book by itself.** Without the extension or agent it offers planning and practice only.
- **Phones can plan and practise but can't book through the website**, because mobile Chrome has no extensions. Use the
  Android app. It has its own data and doesn't sync with the website.
- **The finished Android and Windows files are still 1.6.0**, with the old name and look. Their source has the new name and
  compiles, but a release needs the original Android signing key, and Windows to run and check it. They don't need the
  website link, which is the main change in 1.7.0.
- **The extension isn't in the Chrome Web Store**, so people load it by hand.
- **The agent is a prototype.** It needs a terminal and Python.
- **The dashboard checks only the booking tool in use.** The other shows **Not in use**, not whether it is installed.
- **The agent can't read live seat plans before the opening** and can't look for other tickets. Closing its window
  closes its browser too, so keep it open until you have paid.
- **Paid and not paid are the person's own marks.** The railway offers no way to check them.
- **Opening times are the usual ones** (8:00 and 14:00). The extension's **Find out for me** can learn the real time.
- **The timetable is a saved copy.** Times change; the railway page is right when they differ.
- **Data stays in one browser.** There are no accounts, sync or backup. Clearing site data removes it.
- **Website alerts need its tab open.** The extension's own alerts work without it.
- **The browser's own date and time pickers follow the browser's language**, not the website's.
- **The extension's own window is in English.** The website translates its messages.
