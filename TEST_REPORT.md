# Test report

Run on 29 December 2026 on Linux, with Node.js 22.24.0, Python 3.13.18 and Chromium. Unless noted, each check ran on a clean
copy of this branch with fresh installs: no leftover packages, builds or caches.

## Results

| Check | Command | Result |
|---|---|---|
| Website install | `npm ci` | Passed, 0 known vulnerabilities |
| Website lint and types | `npm run lint`, `npm run typecheck` | Passed |
| Website unit tests | `npm test` | 49 passed |
| Website production build | `npm run build` | Passed. Every page is static |
| Website browser tests | `npm run e2e` with `BDRAIL` set | 89 passed |
| Python tests | `pytest` | 183 passed: the 149 from before, and 34 new |
| Python lint | `ruff check src tests` | Passed |
| Extension unit tests | `node --test chrome_extension/tests/*.test.js` | 62 passed: the 54 from before, and 8 new |
| Extension in a browser | `tests/e2e.py` | 33 passed, the same tests as before this work. Ran in the working copy |
| Extension with the website | `tests/web_e2e.py` | All 8 steps passed |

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

## Problems found and fixed

- The unread count was missing from the notification button's name for screen readers.
- Bangla seat buttons showed Bangla digits but were named with English ones.
- The dot for a running booking pushed the phone menu out of line.

## Not tested

| What | Why |
|---|---|
| The real railway site: sign-in, OTP, payment, a real ticket | This environment can't reach it, and it needs a person's account |
| A live Vercel deployment | No Vercel account was available. The production build was run locally |
| The browser's question when connecting the extension | Tests can't press it. They start with that permission already given |
| Real phones, Safari, Firefox, Brave and Edge | Only Chromium was available. Phone layouts were tested by window size |
| Building and running the Android and Windows apps | They need the Android SDK and Windows. The finished 1.6.0 apps are unchanged |

`ruff check .` over the whole Python folder also reports long lines in older build and test scripts. The project's own
check covers `src` and `tests`.
