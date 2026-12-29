# Rail Seat Helper website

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

See [ARCHITECTURE.md](../ARCHITECTURE.md) and [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md).
