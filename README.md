# COVA

Portfolio site for **[cova.ca](https://cova.ca)** — photography and multimedia. The live site content lives under `website/`.

This is mostly **static HTML/CSS/JS**. Contact form:

- **Production (Vercel):** Node serverless handler `website/api/contact.js` → `POST /api/contact`
- **Local (`npm run dev`):** PHP `website/api/contact.php` (same path via `router.php`) + MailDev

## Layout

| Area | What it is |
|------|------------|
| `website/index.html` | **Active homepage** (former `concept01` redesign) |
| `website/index-legacy.html`, `index02.html`, `index03.html` | **Legacy** site pages (jQuery / older CSS) |
| `website/concept02-*.html` … `concept04-*.html`, `concept-4up.html` | Design experiments |
| `website/strip-01-*.html` … `strip-05-*.html`, `strip-compare.html` | Strip / treatment experiments |
| `website/scss/`, `website/Gruntfile.js`, Bootstrap/jQuery in deps | **Legacy** Sass + Grunt tooling |
| `website/api/` | Contact API (`contact.js` for Vercel, `contact.php` for local/legacy) |
| `mcps/`, `terminals/` | Old Grok Build leftovers — **gitignored**, not part of the site |

Exact experiment filenames in `website/`:

- `concept02-scroll-row.html`, `concept03-filter-tabs.html`, `concept04-paged-strip.html`, `concept-4up.html`
- `strip-01-edge-falloff.html`, `strip-02-ground-glass.html`, `strip-03-variable-halftone.html`, `strip-04-smoked-band.html`, `strip-05-register-marks.html`, `strip-compare.html`

## Local development

Needs **Node.js** and **PHP** on your PATH (Windows is fine).

```bash
cd website
npm install
npm run dev
```

Then open **http://localhost:3456/**

| Command | What it does |
|---------|----------------|
| `npm run dev` | PHP built-in server + optional MailDev catcher (default port **3456**) |
| `npm run dev:static` | Static `live-server` only (port **3457**, no PHP/contact) |
| `npm run dev:php` | Same as `npm run dev` |

Optional env overrides for the PHP script: `DEV_PORT`, `DEV_HOST`, `PHP_BIN`, `MAILDEV_SMTP_PORT`, `MAILDEV_WEB_PORT`.

### Contact form (local)

1. Copy `website/api/contact.config.example.php` → `website/api/contact.config.php`  
   Keys: `contact_to`, `contact_subject`, `mail_from`, `rate_limit_max`, `rate_limit_window`
2. Form posts JSON to **`/api/contact`**; the PHP router serves `contact.php` for that path under `npm run dev`.
3. MailDev UI: **http://localhost:1080** (SMTP **1025**) — open it after sending to read the message.

`website/api/contact.config.php` is gitignored. See `website/.env.example` for the Vercel/Node variable names (local PHP does not need those).

### Check Microsoft 365 SMTP locally

Before deploying, verify credentials (password is never printed):

```bash
cd website
# PowerShell example — set SMTP_PASS yourself; do not commit it
$env:SMTP_HOST='smtp.office365.com'
$env:SMTP_PORT='587'
$env:SMTP_USER='jones@cova.ca'
$env:SMTP_PASS='…'
$env:SMTP_FROM='jones@cova.ca'
$env:CONTACT_TO_EMAIL='jones@cova.ca'
$env:CONTACT_SUBJECT='COVA Message'
npm run test:smtp
npm run test:smtp -- --send
```

M365 often needs an **app password** (or SMTP AUTH enabled for the mailbox) rather than the normal login password.

## Deploy on Vercel

Use **one** Vercel project for this repo (remove any duplicate such as `cova-website-qn15` if it still exists).

Dashboard steps:

1. Project → **Settings → General → Root Directory** → set to **`website`** → Save.
2. **Settings → Environment Variables** — add for Production (and Preview if you want form tests on preview URLs). Microsoft 365 values for this site:

| Variable | Example / purpose |
|----------|-------------------|
| `SMTP_HOST` | `smtp.office365.com` |
| `SMTP_PORT` | `587` (STARTTLS; use `465` only for implicit SSL) |
| `SMTP_USER` | `jones@cova.ca` |
| `SMTP_PASS` | mailbox password or app password (**secret**) |
| `SMTP_FROM` | `jones@cova.ca` (must match the M365 mailbox; visitor address is Reply-To) |
| `CONTACT_TO_EMAIL` | `jones@cova.ca` |
| `CONTACT_SUBJECT` | `COVA Message` |
| `CONTACT_RATE_LIMIT_MAX` | Optional; default `5` |
| `CONTACT_RATE_LIMIT_WINDOW_MS` | Optional; default `900000` (15 min) |

3. Redeploy after changing Root Directory or env vars.
4. If the live site asks for a Vercel login, turn off **Deployment Protection** (or Authentication) for Production so the public portfolio is reachable without a password.

`nodemailer` is a production dependency in `website/package.json` so Vercel installs it with the serverless function. No `vercel.json` is required for `/` → `index.html` and `/api/contact` → `api/contact.js`.

## Troubleshooting

- **Port 3456 already in use** — stop the other process, or set `DEV_PORT` to a free port before `npm run dev`.
- **MailDev / port 1080 busy** — the script keeps the PHP server up but may skip the mail preview (`MAILDEV_WEB_PORT` / `MAILDEV_SMTP_PORT` can point elsewhere). Form mail may not be capturable until those ports are free.
- **Contact form 500 / config missing (local)** — ensure `website/api/contact.config.php` exists.
- **Contact form 503 on Vercel** — SMTP / `CONTACT_TO_EMAIL` env vars not set or incomplete; redeploy after adding them.
- **Vercel 500 with `code: 535`** — SMTP AUTH failed (wrong password, SMTP AUTH disabled, or need an app password). Check function logs (host/user/from are logged; password is not).

## Repo notes

- Day-to-day work on **`dev`**; promote to **`main`** when ready for production.
- Large local files under `website/projects/Don/` are gitignored (see `.gitignore`).
