# COVA

Portfolio site for **[cova.ca](https://cova.ca)** — photography and multimedia. Site files live under `website/`. Hosted on PHP (FTP upload), not Vercel.

Static HTML/CSS/JS plus a small PHP contact endpoint: `website/api/contact.php` (PHP `mail()`, no Composer/PHPMailer).

## Layout

| Area | What it is |
|------|------------|
| `website/index.html` | **Active homepage** |
| `website/index-legacy.html`, `index02.html`, `index03.html` | Legacy pages |
| `website/concept02-*.html` … `concept04-*.html`, `concept-4up.html` | Design experiments |
| `website/strip-01-*.html` … `strip-05-*.html`, `strip-compare.html` | Strip experiments |
| `website/api/contact.php` | Contact form endpoint |
| `website/scss/`, `Gruntfile.js` | Legacy Sass/Grunt (optional locally) |

## Local development

Needs **Node.js** and **PHP** on your PATH (this machine uses PHP 8.3 via WinGet). You do **not** need to edit the system `php.ini` — `scripts/dev-php.cjs` sets mail overrides with `-d` flags (see `scripts/php-dev.ini` for notes).

```bash
cd website
npm install
npm run dev
```

Open **http://localhost:8470/**

| Command | What it does |
|---------|----------------|
| `npm run dev` | PHP + **MailDev catch** mode (default, port **8470**) |
| `npm run dev:catch` | Same as `npm run dev` |
| `npm run dev:real` | PHP + local SMTP **relay** → real inbox (needs `dev-smtp.local.json`) |
| `npm run dev:static` | Static only (port **8471**, no PHP/contact) |

Override the PHP port if needed: `PORT=8472 npm run dev` (`DEV_PORT` still works as an alias). If the port is already taken, the script exits with a clear error — it will not silently pick another port.

Copy `website/api/contact.config.example.php` → `website/api/contact.config.php` for local tests. Form posts JSON to `api/contact.php` (same relative path on the live host). Production `contact.php` still uses plain `mail()`; only the local launcher changes where that mail goes.

### Local mail modes

Windows PHP `mail()` talks plain SMTP with **no authentication**. The launcher always points it at `127.0.0.1` on the local SMTP port (default **1025**):

| Mode | How to run | What happens |
|------|------------|--------------|
| **catch** (default) | `npm run dev` | MailDev catches mail; open **http://localhost:1080** |
| **real** | `npm run dev:real` | `scripts/smtp-relay.cjs` accepts that local SMTP and forwards with auth |

MailDev ports can clash with other tools; override with `MAILDEV_WEB_PORT` / `MAILDEV_SMTP_PORT` (relay uses the same SMTP port via `MAIL_RELAY_PORT` if set).

### Real mail to jones@cova.ca (one-time setup)

Credentials never go in git or chat.

1. Copy `website/dev-smtp.example.json` → `website/dev-smtp.local.json` (gitignored).
2. Fill in at least:
   - **`host`** — SMTP hostname (e.g. `smtp.office365.com` for Microsoft 365, or your cova.ca host’s SMTP server)
   - **`port`** — usually `587` (STARTTLS) or `465` (SSL)
   - **`user`** — `jones@cova.ca`
   - **`pass`** — mailbox password or **app password** (M365 often needs SMTP AUTH enabled + an app password)
   - **`from`** — `jones@cova.ca` (must be allowed by that SMTP account)
3. Confirm `website/api/contact.config.php` still sends to `jones@cova.ca`.
4. Run `npm run dev:real`, submit the contact form, check the real inbox (and spam).

`nodemailer` / `smtp-server` are **devDependencies** only — do not FTP `node_modules/` to production.

## Deploy by FTP

Upload the contents of **`website/`** to the web root for cova.ca (or whatever folder the host uses as the site root).

**Upload (typical):**

- `index.html` (and any other HTML you want live)
- `api/contact.php` and `api/contact.config.example.php`
- `css/`, `images/`, `video/`, `js/` if present
- Project folders under `images/port/` (or other assets the homepage references)
- Optional experiments (`concept*.html`, `strip-*.html`) if you want them public

**Do not upload:**

- `node_modules/`
- `scss/` (unless you compile CSS on the server)
- `mcps/`, `terminals/`, `.git/`, `.vs/`
- `website/projects/Don/` (large local photos)
- `contact.config.example.php` alone is fine as a template; never rely on uploading secrets in git
- `composer.phar`, `vendor/` if unused
- Local-only scratch files

**On the server after upload:**

1. Copy `api/contact.config.example.php` → `api/contact.config.php`
2. Set at least:
   - `contact_to` → `jones@cova.ca`
   - `contact_subject` → `COVA Message`
   - `mail_from` → `jones@cova.ca` (same domain as the host so `mail()` can send)
3. Keep `contact.config.php` off git / off public listings if the host allows protecting it

**DNS / spam:** Add an **SPF** record for `cova.ca` that includes the hosting server (or the host’s published SPF include). Otherwise contact mail often lands in spam or is rejected.

**Test live:** open the homepage, send a short message through Contact Me, confirm it arrives at `jones@cova.ca` (and check spam). Reply should go to the visitor via Reply-To.

## Troubleshooting

- **Port 8470 in use** — stop the other process, or run `PORT=xxxx npm run dev`.
- **MailDev port 1080 / SMTP 1025 busy** — set `MAILDEV_WEB_PORT` / `MAILDEV_SMTP_PORT`, or free those ports.
- **`dev:real` missing config** — copy `dev-smtp.example.json` → `dev-smtp.local.json` and set a real `pass`.
- **`dev:real` auth errors (535)** — wrong password, SMTP AUTH disabled, or need an M365 app password.
- **Contact 503 locally/live** — `api/contact.config.php` missing or incomplete.
- **mail() fails on host** — ask the host if PHP mail is enabled; confirm SPF.

## Repo notes

- Day-to-day on **`dev`**; **`main`** is production.
- `website/projects/Don/` is gitignored.
