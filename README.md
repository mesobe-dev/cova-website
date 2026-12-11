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

Needs **Node.js** and **PHP** on your PATH.

```bash
cd website
npm install
npm run dev
```

Open **http://localhost:8470/**

| Command | What it does |
|---------|----------------|
| `npm run dev` | PHP built-in server + MailDev (port **8470**) |
| `npm run dev:static` | Static only (port **8471**, no PHP/contact) |

Override the PHP port if needed: `PORT=8472 npm run dev` (`DEV_PORT` still works as an alias). If the port is already taken, the script exits with a clear error — it will not silently pick another port.

Copy `website/api/contact.config.example.php` → `website/api/contact.config.php` for local tests.

**Local contact mail is a test only:** the form’s PHP `mail()` is caught by **MailDev** at **http://localhost:1080** (SMTP **1025**). Messages show up there — they are **not** delivered to a real inbox. Real delivery is checked only after FTP deploy to cova.ca. MailDev ports can clash with other tools; override with `MAILDEV_WEB_PORT` / `MAILDEV_SMTP_PORT` if needed.

Form posts JSON to `api/contact.php` (same relative path on the live host).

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
- **Contact 503 locally/live** — `api/contact.config.php` missing or incomplete.
- **mail() fails on host** — ask the host if PHP mail is enabled; confirm SPF.

## Repo notes

- Day-to-day on **`dev`**; **`main`** is production.
- `website/projects/Don/` is gitignored.
