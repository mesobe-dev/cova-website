# COVA

Portfolio site for **[cova.ca](https://cova.ca)** — photography and multimedia. The live site content lives under `website/`.

This is mostly **static HTML/CSS/JS**, plus a small **PHP contact endpoint** (`website/api/contact.php`) for the contact form.

## Layout

| Area | What it is |
|------|------------|
| `website/concept01.html` | **Active redesign** — start here |
| `website/concept02-*.html` … `concept04-*.html`, `concept-4up.html` | Design experiments |
| `website/strip-01-*.html` … `strip-05-*.html`, `strip-compare.html` | Strip / treatment experiments |
| `website/index.html`, `index02.html`, `index03.html` | **Legacy** site pages (jQuery / older CSS) |
| `website/scss/`, `website/Gruntfile.js`, Bootstrap/jQuery in deps | **Legacy** Sass + Grunt tooling |
| `website/api/` | Contact form API (`contact.php`) |
| `mcps/`, `terminals/` | Old Grok Build leftovers — **gitignored**, not part of the site |

Exact experiment filenames in `website/`:

- `concept01.html` (primary)
- `concept02-scroll-row.html`, `concept03-filter-tabs.html`, `concept04-paged-strip.html`, `concept-4up.html`
- `strip-01-edge-falloff.html`, `strip-02-ground-glass.html`, `strip-03-variable-halftone.html`, `strip-04-smoked-band.html`, `strip-05-register-marks.html`, `strip-compare.html`

## Local development

Needs **Node.js** and **PHP** on your PATH (Windows is fine).

```bash
cd website
npm install
npm run dev
```

Then open **http://localhost:3456/concept01.html**

| Command | What it does |
|---------|----------------|
| `npm run dev` | PHP built-in server + optional MailDev catcher (default port **3456**) |
| `npm run dev:static` | Static `live-server` only (port **3457**, no PHP/contact) |
| `npm run dev:php` | Same as `npm run dev` |

Optional env overrides for the PHP script: `DEV_PORT`, `DEV_HOST`, `PHP_BIN`, `MAILDEV_SMTP_PORT`, `MAILDEV_WEB_PORT`.

### Contact form config

Do **not** commit real secrets. Copy the examples, then edit locally:

1. `website/.env.example` — documents: `CONTACT_TO_EMAIL`, `CONTACT_SUBJECT`, `MAIL_FROM`  
   (SMTP is not required; delivery uses PHP `mail()`.)
2. `website/api/contact.config.example.php` → copy to `website/api/contact.config.php`  
   Keys: `contact_to`, `contact_subject`, `mail_from`, `rate_limit_max`, `rate_limit_window`

`website/api/contact.config.php` is gitignored.

With `npm run dev`, MailDev usually serves a preview UI at **http://localhost:1080** (SMTP on **1025**) so you can read form submissions without sending real mail.

## Troubleshooting

- **Port 3456 already in use** — stop the other process, or set `DEV_PORT` to a free port before `npm run dev`.
- **MailDev / port 1080 busy** — the script keeps the PHP server up but may skip the mail preview (`MAILDEV_WEB_PORT` / `MAILDEV_SMTP_PORT` can point elsewhere). Form mail may not be capturable until those ports are free.
- **Contact form 500 / config missing** — ensure `website/api/contact.config.php` exists (copied from the example).

## Repo notes

- Work in feature branches; do not push straight to `main` unless Matthew asks.
- `website/test.html` is untracked scratch — candidate for later cleanup, not deleted by this docs pass.
- Large local files under `website/projects/Don/` are gitignored (see `.gitignore`).
