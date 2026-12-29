# Deployment guide

Vercel hosts the website in `web/` and nothing else. Bookings run on each person's own computer, through the
browser extension or the Python agent. Vercel can't keep a signed-in browser open, so it must never be asked to book.

## Before you deploy

**Merge the RailPilot pull request into `main` first** (if you use the original repository). The website's **Download from GitHub** button gives people the `main` branch.
Until the merge, that holds extension 1.6.0, which can't connect to a website.

## 1. Set up the GitHub repository

If you already have the repository, skip to step 3.

1. On GitHub, press **+ > New repository**. Give it a name. Leave **Add a README** off, because this project has one.
2. Choose **Private** or **Public**. The website's download and source links only work for visitors if it is public.
3. If the repository isn't `zihad501501/rail-seat-helper`, put its address in `REPO_URL` in `web/src/lib/site.ts`.

## 2. Upload the source

Unzip the release, open a terminal in the `RailPilot` folder, and use your own repository's address:

```bash
git init -b main && git add . && git commit -m "RailPilot 1.0.0"
```

```bash
git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git && git push -u origin main
```

GitHub's **uploading an existing file** page also works, but takes only 100 files at a time.

## 3. Connect GitHub to Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub.
2. Choose **Add New > Project**. If the repository isn't listed, press **Adjust GitHub App Permissions** and allow it.
3. Press **Import** beside the repository. Stay on that page for steps 4 to 8.

## 4 to 7. Build settings

| Step | Setting | Value |
|---|---|---|
| 4 | **Root directory** | **`web`**. Press **Edit** and choose it. This is the one you must set by hand |
| 5 | Framework preset | Next.js |
| 6 | Build command | `npm run build` (install command: `npm ci`) |
| 7 | Output directory | Leave it at the default (`.next`) |

Steps 5 to 7 come from `web/vercel.json`. Node.js 22.x is the version tested; 20.9 or later works. The root
`.vercelignore` leaves the booking tools out, even if the root directory is set wrongly.

## 8. Environment variables

Both are optional, public and read at build time. Redeploy after changing one. The website has no secrets.

| Name | Use |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Your address, such as `https://railpilot.example.com`. Used in the sitemap and link previews. Without it, Vercel's production address is used |
| `NEXT_PUBLIC_AGENT_URL` | Only if the agent uses another port. The build fails for any address that isn't this computer |

## 9. Deploy

Press **Deploy**. The first build takes a few minutes. After that, every push to `main` deploys by itself, and every pull request gets a
preview address.

## 10. Your own domain

1. In the project, open **Settings > Domains** and add the domain.
2. Add the DNS record Vercel shows you at your domain's registrar. Vercel makes the HTTPS certificate.
3. Set `NEXT_PUBLIC_SITE_URL` to the new address and redeploy.

Connections belong to one exact address. After the domain changes, people connect the extension again and restart the
agent with the new `--allow-origin`. History and passengers stay with the old address, because browsers store them per site.

Preview deployments each have their own address too, so each needs connecting separately.

## 11. Test after deploying

- `/` leads to `/en`, or to `/bn` after choosing Bangla.
- `/en/app/connect`, with **Local agent** chosen, shows your real address in the agent's command.
- Practice mode runs to **Practice finished**, with the yellow practice strip on every page.
- Theme and language stay as chosen after a reload.
- Pages fit a phone without scrolling sideways.
- The extension connects: load it, open your address, press its icon, then **Connect this website**.
- The response headers include `Content-Security-Policy`.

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
  .venv/bin/bdrail agent --allow-origin https://railpilot.example.com
  ```

  On Windows the commands are in `.venv\Scripts\`. On Mac or Linux, and on Windows without
  Chrome, Edge or Brave, also run `.venv/bin/playwright install chromium`. Then type the code it shows on the website's **Connect** page. Chrome may ask to let
  the site reach devices on the local network; allow it. Safari blocks a secure site from reaching the agent.

The Android and Windows apps work by themselves, without the website.

## Go back

In Vercel, open an earlier deployment and choose **Promote to Production**. In Git, the website is a separate folder
and the branch only adds to the existing tools, so reverting its merge restores the project as it was.

## Other hosts

Any host that runs Node works: `npm ci && npm run build && npm start` in `web`. A plain file host doesn't, because the
redirects and security headers need Next.js.
