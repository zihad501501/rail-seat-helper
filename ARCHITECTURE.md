# RailPilot architecture

```
 Vercel                      The person's own computer
┌───────────────┐  pages   ┌──────────────────────────────────────────────────────────┐
│ web/          │ ───────► │ Website in a tab                                         │
│ static files  │          │   │ window messages        │ http://127.0.0.1:8765        │
└───────────────┘          │   ▼                        ▼                             │
                           │ Browser extension       Python agent (bdrail agent)      │
                           │   │ its own tab            │ its own browser window      │
                           └───┼────────────────────────┼─────────────────────────────┘
                               ▼                        ▼
                                eticket.railway.gov.bd
```

The railway site only trusts a signed-in browser belonging to the person. The website therefore plans, shows and
explains, while a tool on the person's computer does the booking. No trip, name or password is sent to Vercel.

## Parts

| Folder | What it is |
|---|---|
| `web/` | The website. Next.js, TypeScript, Tailwind, Motion |
| `bdrailway_bot/chrome_extension/` | The booking code, used by the extension and both apps. `src/web-link.js` and `src/bridge.js` connect a website |
| `bdrailway_bot/src/bdrailway_bot/agent/` | The local agent. It reuses the existing Playwright client |
| `bdrailway_bot/android_app/`, `windows_app/` | The two apps. Same behaviour as before, with the new name and colours |
| `extension/`, `android_app/`, `windows_app/` | Finished copies for people to install |

How the extension books is in [its design notes](bdrailway_bot/chrome_extension/docs/DESIGN.md), and the Python tool is
in [its own architecture page](bdrailway_bot/docs/ARCHITECTURE.md).

## One interface, three engines

Pages use the `Engine` interface in `web/src/engine/types.ts` and don't care what is behind it.

| | Extension | Agent | Practice |
|---|---|---|---|
| Results | Live | Live, or simulated with `--mock` | Always simulated |
| Reads seat plans early | Yes | Only in simulation | Invented ones |
| Longer and joined tickets | Yes | No | No |
| Connection | Permission for one address, given in the extension | One-time code, then a token | None. It runs in the page |

Every state carries `source: 'live' | 'simulated'`. The practice strip, labels, history and wording all follow it.

`npm run sync-engine` copies the extension's own rules (`core.js`, `railway.js`) and timetable into the website. A
unit test fails if the copies differ, so both always agree on trains, seats and opening times.

## What counts as booked

1. `armed`: waiting for the opening. `watching`: searching.
2. `held`: the railway page shows the seats as selected. The tools stop here.
3. The person enters the OTP, pays, and may mark the attempt as paid. History then says **Paid, marked by you**.

No code decides that a ticket was issued. The agent never calls `confirm_booking`, because the live client's version of
it reports success without checking with the railway.

## What the website stores

| Data | Where |
|---|---|
| Trip, history, notifications, settings | `localStorage` |
| Passengers | IndexedDB, encrypted with a key that page code can use but not read |
| Agent token | `sessionStorage`, for one tab |
| Theme and language | `localStorage`, and a cookie holding only `en` or `bn` |

Only companions' names go to a booking tool. Phone and ID numbers never leave the browser.

## Website layout

- `src/app/[lang]/(site)`: landing, privacy, credits. `src/app/[lang]/app`: the planner.
- `src/i18n`: both dictionaries, and `engine-text.ts`, which turns the tools' English progress into Bangla.
- `src/store`: saved data and the connected engine. `src/components/ui`: shared controls.
- `src/lib/graph.ts` turns the timetable into lines, and `src/components/graph` draws them.
- `src/app/globals.css`: colours, type and spacing for both themes. See [web/README.md](web/README.md#design).

## Names kept from before

The product was called Rail Seat Helper. These internal names stay, because changing them would lose people's saved data or
break installed copies: the message channel `rail-seat-helper/1`, the browser storage names, the Android package
`com.bdrailway.seathelper`, the Windows data folder `RailSeatHelper`, the `bdrail` command and the repository's name.
