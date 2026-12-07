# Cavaraty Events — events.cavaraty.com

Public booking site for Cavaraty Events (phone-camera covering service for weddings and events).

## Status
Skeleton only. Detailed specs to come.

- `public/` — static Arabic (RTL) pages: home (`index.html`) and booking form (`book.html`).
- `server/` — zero-dependency Node server (`npm start`) that serves `public/` and a small API:
  - `GET /api/health`
  - `GET /api/packages` — packages by guest count (placeholders in `server/config.js`)
  - `POST /api/bookings` — validates and forwards to the dashboard API (`DASHBOARD_API_URL`). Returns 503 until that is configured.

Bookings are stored by the dashboard (dash.cavaraty.com, repo `alqenai/cavaraty`), not here.

## Planned
- Deposit payment online, balance payment before the event, deposit refund after the event.
- Availability check per date.
- Invitations with QR code / WhatsApp RSVP.

## Run locally
```
npm start   # http://localhost:3000
```

## Deploy (Hostinger, Node.js app)
Entry file `server/index.js`, start command `npm start`, Node 20+.
Set env vars from `.env.example` in Hostinger. Never commit secrets.
