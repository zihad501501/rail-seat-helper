# RailPilot test report

Release 1.0.0, run on 29 December 2026 on Linux with Node.js 22.24.0, Python 3.13.18 and Chromium. Each suite ran on a clean
copy of the final source with fresh installs, after the redesign and the new name. No test was skipped.

## Results

| Check | Command | Result |
|---|---|---|
| Website install | `npm ci` | Passed, 0 known vulnerabilities |
| Website lint and types | `npm run lint`, `npm run typecheck` | Passed |
| Website production build | `npm run build` | Passed |
| Website unit tests | `npm test` | 49 passed |
| Website browser tests | `npm run e2e` with `BDRAIL` set | 89 passed |
| Agent install | `pip install -e ".[dev]"` | Passed |
| Python tests | `pytest` with `CHROMIUM_PATH` set | 184 passed |
| Python lint | `ruff check src tests` | Passed |
| Extension unit tests | `node --test chrome_extension/tests/*.test.js` | 62 passed |
| Extension in a browser | `tests/e2e.py` | 33 passed |
| Extension with the website | `tests/web_e2e.py` | All 8 steps passed |
| Android source | `build_apk.py --test` | Builds as RailPilot 1.7.0. Not run on a phone |
| Windows source | Compiled with Mono's `mcs`, warnings as errors | Compiles. Not run on Windows |

## What the browser tests cover

- **Every page in both languages**: status, one heading, no console or policy errors, and no sideways scrolling at 320,
  390, 768, 1024, 1440 and 1920 pixels.
- **Accessibility**: the axe WCAG 2.2 AA rules on every page, in both languages and both themes. Automated rules find
  only some problems. No one has tested it with a screen reader.
- **Flows**: planning, passenger checks and encryption, practice booking, stopping, erasing, theme, language, phone
  navigation, keyboard, unknown pages, search metadata and headers.
- **Honesty**: practice results are always labelled, never offer payment, and can't be marked as paid.
- **Agent**: pairing, a wrong code, a simulated booking, and the agent going away.
- **Real browser booking code**: the agent and the extension each hold the chosen seats on a copy of the railway site and
  stop for payment. The agent also waits at a security check and slows down when asked.

The new design was also looked at in screenshots of every page, in a mix of both themes, both languages and phone, tablet
and desktop widths, and compared with the old design.

## Changes to tests in this release

- The check for English left in the Bangla text now allows the names of typefaces and icons on the credits page.
- The `bdrail desktop` test now covers the new and the old file name, which adds one Python test.

## Problems found and fixed during the redesign

- Bangla digits were cut off in the countdown, and the countdown touched the panel's edge on phones.
- The **Connect** page said **In use** for a tool that wasn't answering.
- The key for booked seats could hardly be seen in the dark theme.
- Messages covered the navigation. They now appear at the bottom.

## Not tested

| What | Why |
|---|---|
| The real railway site: sign-in, holding seats, OTP, payment, a ticket | This environment can't reach it, and it needs a person's account |
| A live Vercel deployment | No Vercel account was available. The production build was run locally |
| Chrome's question when connecting the extension | Tests can't press it. They start with that permission given |
| Real phones, Safari, Firefox, Brave and Edge | Only Chromium was available. Phone layouts were tested by window size |
| Running the rebuilt Android and Windows apps | They need a phone or emulator, and Windows. `android_app/test` was not run |

`ruff check .` over the whole Python folder also reports long lines in older build and test scripts. The project's own
check covers `src` and `tests`.
