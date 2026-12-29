# Deployment guide

Vercel hosts the website in `web/` and nothing else. Bookings run on each person's own computer, through the
browser extension or the Python agent. Vercel can't keep a signed-in browser open, so it must never be asked to book.

## Before you deploy

**Merge this branch into `main` first.** The website's **Download from GitHub** button gives people the `main` branch.
Until the merge, that holds extension 1.6.0, which can't connect to a website.

## Vercel settings

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| **Root directory** | **`web`** |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Leave it at the default (`.next`) |
| Node.js version | 22.x (20.9 or later works) |

1. In Vercel, choose **Add New > Project** and import the GitHub repository.
2. Set **Root directory** to `web`. The other values come from `web/vercel.json`.
3. Add the environment variables below if you want them, then press **Deploy**.

The root `.vercelignore` leaves the booking tools out, even if the root directory is set wrongly.

## Environment variables

Both are optional, public and read at build time. Redeploy after changing one. The website has no secrets.

| Name | Use |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Your address, such as `https://seats.example.com`. Used in the sitemap and link previews. Without it, Vercel's production address is used |
| `NEXT_PUBLIC_AGENT_URL` | Only if the agent uses another port. The build fails for any address that isn't this computer |

## Your own domain

1. In the project, open **Settings > Domains** and add the domain.
2. Add the DNS record Vercel shows you at your domain's registrar. Vercel makes the HTTPS certificate.
3. Set `NEXT_PUBLIC_SITE_URL` to the new address and redeploy.

Connections belong to one exact address. After the domain changes, people connect the extension again and restart the
agent with the new `--allow-origin`. History and passengers stay with the old address, because browsers store them per site.

Preview deployments each have their own address too, so each needs connecting separately.

## What each person needs

The website works alone for planning and practice. To book for real, a person needs one of these:

- **Extension** (recommended): Chrome, Brave or Edge on a computer. Load `extension/chrome`, `brave` or `edge`,
  open the website, press the extension's icon, then **Connect this website**.
- **Agent**: Python 3.12 or later and a Chromium browser.

  ```bash
  cd bdrailway_bot
  python -m venv .venv
  ```

  ```bash
  .venv/bin/pip install -e .
  ```

  ```bash
  .venv/bin/bdrail agent --allow-origin https://seats.example.com
  ```

  On Windows the commands are in `.venv\Scripts\`. On Mac or Linux, and on Windows without
  Chrome, Edge or Brave, also run `.venv/bin/playwright install chromium`. Then type the code it shows on the website's **Connect** page. Chrome may ask to let
  the site reach devices on the local network; allow it. Safari blocks a secure site from reaching the agent.

The Android and Windows apps work by themselves, without the website.

## Check a deployment

- `/` leads to `/en`, or to `/bn` after choosing Bangla.
- `/en/app/connect` shows your real address in the agent's command.
- Practice mode runs to **Practice finished**, with the yellow practice strip on every page.
- The response headers include `Content-Security-Policy`.

## Go back

In Vercel, open an earlier deployment and choose **Promote to Production**. In Git, the website is a separate folder
and the branch only adds to the existing tools, so reverting its merge restores the project as it was.

## Other hosts

Any host that runs Node works: `npm ci && npm run build && npm start` in `web`. A plain file host doesn't, because the
redirects, security headers and image resizing need Next.js.
