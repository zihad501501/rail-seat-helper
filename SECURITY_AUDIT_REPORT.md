# Security audit report

A review of the website, the link between it and the booking tools, and the repository, on 29 December 2026. It was done
by reading the code and running the tests named here. No outside party has audited it.

## Result

No known open high or medium issues. The accepted risks are listed below.

## Website

| Area | State |
|---|---|
| Server | None. No API, database, login, analytics or outside requests (`flows.spec.ts` checks the requests) |
| Secrets | None needed. The two environment variables are public, and the build refuses an agent address that isn't local |
| Headers | Content Security Policy, no framing, `nosniff`, referrer and permissions policies |
| Script injection | React escapes all text. The only raw HTML is the fixed theme script |
| Passengers | AES-GCM with a non-extractable key. A test checks that neither names nor numbers are stored readably |
| Dependencies | `npm audit`: 0 known vulnerabilities on 29 December 2026 |

## Extension link

- No website is connected at first. The person connects one exact address from inside the extension, and the browser asks
  too. Only `https` sites or this computer are accepted.
- Every message is checked again in the background: exact address, main frame, extension ID and a fixed list of commands.
- No command reads, saves or uses the password. The website sees only whether one is saved, and a masked phone number.
- Settings are rebuilt from known values, so extra or odd fields never reach the booking code.
- A website can't replace a running booking.

Tests: `web-link.test.js`, `web_e2e.py`.

## Local agent

Any site can send requests to `127.0.0.1`, so the agent doesn't rely on being local:

- It listens on `127.0.0.1` only and checks the `Host` header, which stops DNS rebinding.
- Only addresses given with `--allow-origin` are answered. Wildcards are refused.
- Pairing uses a random 8-digit code that works once, lasts 10 minutes and locks after 5 wrong tries. The token is random,
  held in memory as a hash, and replaced by the next pairing.
- Bodies are limited to 16 KB and checked. Errors don't repeat the input. Phone numbers are masked in messages.
- Live searches are at least 10 seconds apart, with a pause of 2 minutes or more when the railway asks to slow down.

Tests: `test_agent.py`, `test_agent_browser.py`.

## Rules kept

- CAPTCHA, OTP and payment are never automated. A test holds the agent at a security check until a person clears it.
- `confirm_booking` is never called for the website. A test fails if it is.
- Simulated results are marked in the data itself, not only on screen.

## Accepted risks

| Risk | Why, and what limits it |
|---|---|
| The policy allows inline scripts | Static pages can't carry a one-time code per visit. No user text is ever put in as HTML |
| A connected site could start or stop bookings if it were taken over | It can't see the password or pay. The person can disconnect it in the extension |
| Someone using the same browser profile can open the passenger list | Encryption protects the stored files, not an unlocked browser |
| The extension's saved password can be recovered by someone using the same computer account | Already so before this work, and explained in the README. Leaving it blank is supported |
| A program on the same computer can fake an allowed address | It still needs the pairing code or token |
| The existing FastAPI dashboard has no sign-in | It is simulation only. Keep its default address, `127.0.0.1` |

## Repository

Tracked files were searched for private keys, tokens, passwords and `.env` files. None were found. The signed APK and the
EXE are finished binaries from before this work and were not inspected.
