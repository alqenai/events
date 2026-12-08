# Cavaraty Events — events.cavaraty.com

Public booking site for Cavaraty Events (phone-camera covering service for weddings and events).

## Pages
Arabic RTL, desktop and mobile, built from the approved v2 mockups:
`/` home (hero, cost calculator), `/how`, `/pricing`, `/addons`, `/faq`, `/contact`, `/terms`, `/book` (3-step booking).
Shared header/footer/icons: `public/assets/js/site.js`, `public/assets/js/icons.js`, styles `public/assets/site.css`.

## API (`server/index.js`)
- `GET /api/site` — public contact details (from env) and limits.
- `GET /api/quote?guests=N` — total + deposit (from the dashboard, or `EVENTS_COVER_PRICE` as fallback). Never returns the per-cover price.
- `GET /api/availability?from&to` — free covers per day (500 per day across all bookings).
- `POST /api/bookings` — validates, checks the day still has enough covers, forwards to the dashboard
  (`DASHBOARD_API_URL` + `EVENTS_API_KEY`). If the dashboard cannot be reached the booking is kept in
  `DATA_DIR/queue.json` (default `~/cavaraty-events-data`) and sent again every 10 minutes.

Bookings are owned by the dashboard (dash.cavaraty.com, repo `alqenai/cavaraty`).

## Planned
- Online deposit payment (gateway TBD), "my booking" page with the exclusion list, add-on prices.

## Run locally
```
npm start   # http://localhost:3000
```

## Deploy (Hostinger, Node.js app)
Entry file `server/index.js`, start command `npm start`, Node 20+.
Set env vars from `.env.example` in Hostinger. Never commit secrets.

## Customer account (حجزي)

Pages `/login` (mobile + WhatsApp code), `/my` (bookings) and `/my-booking?id=` (exclusion list, dress colour, payment).
The server proxies `/api/account/*` to the dashboard (`/login/start`, `/login/verify`, `/me`, `/me/booking`, `/me/odoo-signup`, `/logout`)
and keeps the dashboard token in an HttpOnly cookie (`ce_s`), so page scripts never see it. Phones are sent as `965XXXXXXXX`.

## English site (/en/)

English pages are generated from the Arabic pages: `python3 tools/build-en.py` writes `public/en/*.html` using the
text pairs in `tools/i18n_en.py`. After changing Arabic text on any page, add its English pair and run the script
(it fails and lists any Arabic left). Shared scripts (`site.js`, `account.js`) switch language from `<html lang>`.

## Search engines (SEO)

`tools/seo.py` writes each page's title, description, keywords, canonical, hreflang (ar/en), Open Graph/Twitter tags and
JSON-LD (business, services, breadcrumbs, FAQ) between `<!-- seo -->` and `<!-- /seo -->`, marks private pages noindex,
and writes `public/sitemap.xml`. Edit titles/descriptions there, not in the pages. `tools/build-en.py` runs it.
Share image: `public/assets/img/og-cover.jpg` (1200×630). `public/robots.txt` points to the sitemap.
