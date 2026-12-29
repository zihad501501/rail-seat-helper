# RailPilot website

**Your Journey. Your Control.**

Next.js app in English and Bangla. Every page is a static file. There is no server code, database or account.

```bash
npm ci
npm run dev        # http://localhost:3000
```

| Command | Does |
|---|---|
| `npm run build`, `npm start` | Production build, and serving it |
| `npm run lint`, `npm run typecheck`, `npm test` | ESLint, TypeScript, unit tests |
| `npm run e2e` | Browser tests against the production build. Run `npm run build` first |
| `npm run sync-engine` | Copies the decision code and timetable from the extension. Needed only after changing those |

For `e2e`, run `npx playwright install chromium` once, or set `CHROMIUM_PATH`. Set `BDRAIL` to the path of the
`bdrail` command to include the local agent tests.

## Design

The look comes from the train graph, the time and distance chart railways plan with. Tokens are in `src/app/globals.css`.

| Token | Meaning |
|---|---|
| `brand` (cobalt) | Something to press |
| `signal` (vermilion) | Now, or your own train. Nothing else |
| `deep` (navy) | The control room: the trip and the booking under way |
| `good`, `warn`, `bad` | Status, always with words |
| `hatch` | Practice and simulated things |

Archivo is for headings and figures, Geist for text, Anek Bangla for Bangla. Corners are 4, 7 or 12 pixels for tags,
controls and panels. Shared parts are in `src/components/ui`: buttons, fields, panels, status, dialogs and empty,
loading and error states. Both dictionaries are in `src/i18n`, and a test keeps them matching.

See [ARCHITECTURE.md](../ARCHITECTURE.md) and [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md).
