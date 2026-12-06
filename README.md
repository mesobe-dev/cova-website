# COVA

Portfolio site for **[cova.ca](https://cova.ca)** — photography and multimedia. The live site content lives under `website/`.

This is mostly **static HTML/CSS/JS**. The contact form posts from the browser to **[Web3Forms](https://web3forms.com)** (no Vercel serverless function, no SMTP env vars).

## Layout

| Area | What it is |
|------|------------|
| `website/index.html` | **Active homepage** (former `concept01` redesign) |
| `website/index-legacy.html`, `index02.html`, `index03.html` | **Legacy** site pages (jQuery / older CSS) |
| `website/concept02-*.html` … `concept04-*.html`, `concept-4up.html` | Design experiments |
| `website/strip-01-*.html` … `strip-05-*.html`, `strip-compare.html` | Strip / treatment experiments |
| `website/scss/`, `website/Gruntfile.js`, Bootstrap/jQuery in deps | **Legacy** Sass + Grunt tooling |
| `website/api/contact.php` | Optional legacy PHP contact (unused by the live form) |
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
| `npm run dev` | PHP built-in server + optional MailDev (default port **3456**) |
| `npm run dev:static` | Static `live-server` only (port **3457**) |
| `npm run dev:php` | Same as `npm run dev` |

Optional env overrides: `DEV_PORT`, `DEV_HOST`, `PHP_BIN`, `MAILDEV_SMTP_PORT`, `MAILDEV_WEB_PORT`.

### Contact form (Web3Forms)

1. Create a free access key at [web3forms.com](https://web3forms.com) (deliver to `jones@cova.ca` or whichever inbox you choose).
2. In `website/index.html`, replace `REPLACE_WITH_WEB3FORMS_KEY` on the hidden `access_key` input with that key (it is public by design).
3. The form `fetch`es `https://api.web3forms.com/submit` with name, email, message, subject `COVA Message`, `from_name`, `replyto` (visitor email), and Web3Forms `botcheck` honeypot.
4. Until the placeholder is replaced, Send shows a clear “not configured” error.

No Vercel environment variables are required for contact.

## Deploy on Vercel

Use **one** Vercel project for this repo (remove any duplicate such as `cova-website-qn15` if it still exists).

1. Project → **Settings → General → Root Directory** → set to **`website`** → Save.
2. Redeploy.
3. If the live site asks for a Vercel login, turn off **Deployment Protection** (or Authentication) for Production so the public portfolio is reachable without a password.

No `vercel.json` is required for `/` → `index.html`.

## Troubleshooting

- **Port 3456 already in use** — stop the other process, or set `DEV_PORT` to a free port before `npm run dev`.
- **Contact “not configured”** — replace `REPLACE_WITH_WEB3FORMS_KEY` in `index.html` with a real Web3Forms access key.
- **Contact “unable to send”** — check the key, Web3Forms dashboard, and browser network tab for the submit response.

## Repo notes

- Day-to-day work on **`dev`**; promote to **`main`** when ready for production.
- Large local files under `website/projects/Don/` are gitignored (see `.gitignore`).
