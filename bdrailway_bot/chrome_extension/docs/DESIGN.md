# Rail Seat Helper: design

**Why:** popular trains (F_BERTH on Turna above all) sell out soon after a date opens.
The extension does the clicking up to the point where seats are held, for one person
using their own signed-in account. If the user leaves it on, it also presses
CONTINUE PURCHASE. That person then checks the seats, enters the OTP and pays.

## Goals
- Be on the results page at the moment a journey date opens.
- Try trains and classes in the user's order, and hold up to 4 seats close together.
- Alert loudly, then get out of the way.
- Also watch a sold-out date for returned tickets.

## Never
- Type an OTP or payment detail, or pay.
- Save a password unless the user chooses to, or send it anywhere but the railway's own sign-in page.
- Get around a bot check, or hide from one. It pauses and asks the user to complete it.
- Agree to the railway's terms for the user.
- Use more than one account, or refresh without a pause.

## Approaches considered
1. **Drive the page the user sees (chosen).** Same steps as a person, so the user can take over at any point.
2. Call the site's private API directly. Faster on paper, but it skips the site's own checks,
   risks the account and breaks silently.
3. Extend the Python bot. Needs its own browser and its own sign-in.

## What the live site does (seen 12 Dec 2026)
- A date opens 10 days ahead; NEXT DAY is disabled on the last date on sale.
- `class` in the search URL does not filter the results. All trains and classes are listed.
- Results take about 6 seconds. "NOT FINDING ANY TICKET" can show before the trains arrive,
  so it only counts after a wait.
- Train: `app-single-trip`, collapsed unless `.trip-collapsible` has `.trip-collapsed`.
- Class: `.single-seat-class`, count in `.all-seats`, button `.book-now-btn`.
- Seat map: `app-seat-layout`, coach list `#select-bogie`, rows `.seat-row`, seats `.btn-seat`
  with `seat-available`, `request_pending`, `seat-selected`, `seat-booked` or `seat-hidden`.
  A selected seat keeps `seat-available` as well. Selecting took 0.4 s; pressing it again releases it.

## Parts
- `src/core.js`: decisions with no page access (dates, ranking, seat choice, pacing). Unit tested.
- `src/railway.js`, `src/railway-data.js`: the timetable and questions about it. Unit tested.
- `src/content.js`: reads and clicks the page, and shows the status box.
- `src/background.js`: state, reminders, alerts, keeps the computer awake near opening time.
- `src/popup.*`: the settings form.
- `src/vault.js`: the saved sign-in, encrypted. Its key is in the same browser profile, so this stops a casual look
  at the files, not someone using the same computer account.

## The two apps
Both run this folder's code unchanged.
- **Windows** (`../windows_app/Launcher.cs`): unpacks the extension and opens Edge, or Brave, with its own profile and
  the settings form as an app window. Browser sign-in and sync are off. A fixed public key keeps the extension's id the same.
- **Android** (`../android_app/src`): `Engine` runs the background page, the form and the railway pages in web views and
  outlives the screen. `app-shim.js` and `page-shim.js` supply the few `chrome.*` calls the code needs. The railway
  page gets a private channel, so its adverts and frames can't reach the app. The password is encrypted with a key in
  Android's key store.
- A web view in no window counts as hidden and its timers slow to one a second. `Stage` keeps railway pages on a
  private virtual screen, so a locked phone books at full speed (checked in deep sleep on an Android 17 emulator).
- An alarm clock wakes the phone 10 minutes before the opening. After a restart, a booking carries on unless its
  opening was more than 10 minutes ago.

## When a tab dies
- The browser sends no event when a page crashes (checked 13 Dec 2026). Only `tabs.get` shows it, as `unloaded`.
- `checkTab` looks every 2 seconds around the opening and every 30 seconds otherwise, and moves the booking to a new tab.
  This showed up when a railway tab was closed and the next booking started within a fraction of a second.

## Seat plans
- *Show seat plan* reads one train and class in a background tab (`plan` in storage, `readSeatPlan` in `content.js`).
- Dates tried: the journey date if on sale, then the latest dates on sale that the train runs, 6 at most.
  A sold-out class has no BOOK NOW button, so its plan can only come from another date.
- Layouts are kept per train and class. Booked seats are kept per journey and shown only for that journey.
- When booking, coaches with a chosen seat still free are tried first, in the order chosen, then any coach with room.
- Live check, 12 Dec 2026: all 9 S_CHAIR coaches of train 802 were read in about 1 s, sold-out coaches included.

## Learning the opening time
- Live check, 13 Dec 2026, 00:20: a date not on sale shows "No train found" (`.no-ticket-found-first-msg`), only
  after the answer arrives (about 5 to 7 s). 23 Dec, ten days ahead, was not on sale yet. Asked for a later date,
  the site silently swaps in its newest one, so the page's date is always checked before touching a seat.
- `opens[train][date]` keeps the last look that found a train missing and the first that found seats. A train listed
  with no seats proves nothing. `learnedOpening` turns that gap into a time.
- `watch` is the route being looked at; the `look` alarm drives it. About 70 looks a day at most. It skips looks while
  a booking is running, and stops for good if the site shows a security check.

## Other ways to travel
- `waysToSearch` picks the stretches, `findWays` in `content.js` searches them one page at a time, and `rankWays`
  turns the results into tickets. One search covers every train on a stretch.
- The site dates a ticket by the day the train leaves that ticket's first station (checked live, 13 Dec 2026), so
  a part that starts after midnight uses the next date.

## What was learned from similar projects (13 Dec 2026)
Ideas only; no code was copied.
- [seatfinder](https://github.com/Sarafat49/seatfinder), [jajabor](https://github.com/hello2himel/jajabor) and
  [BR-Nearest-Station-Seat-Finder](https://github.com/nazmulhasan77/BR-Nearest-Station-Seat-Finder): joined and longer
  tickets. seatfinder reports a limit of about 30 requests a minute.
- [bd-rail-ticket-alarm](https://github.com/saikatnjm/bd-rail-ticket-alarm): saved trips, plain class names, earlier reminder.
- [train-ticket-booking](https://github.com/dpak-maurya/train-ticket-booking): a record of each run.
- Left out on purpose: reading the login token to call the railway's server directly, several
  accounts, automatic OTP or payment, and checking twice a second.
- When the site says "requesting too frequently", a booking waits 2 minutes, an opening-time look waits 10,
  and background jobs stop.
