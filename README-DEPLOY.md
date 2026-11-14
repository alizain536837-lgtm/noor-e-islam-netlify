# NOOR E ISLAM — Netlify Deploy Guide (single site)

One Netlify site hosts everything: the Islamic Super App (Vite + React 19
SPA in `client/`) and its backend API (Express + Drizzle + PostgreSQL,
served as a Netlify Function in `netlify/functions/`), backed by a free
Neon Postgres database.

> **Do NOT deploy this by drag-and-drop of the ZIP.** A static Drop
> deploy has no build step and no functions runtime, so `/api/*` would
> return 404 and the app would show nothing. Deploy it as a
> **Git-connected site** (push this folder to a GitHub repo, then import
> it in Netlify) or with the **Netlify CLI** (`netlify deploy --build`).

## What this tree is

A port of the live NOOR E ISLAM app (React client + 72 typed server
actions) from the Muse space runtime to plain Node + Express + Postgres:

- `client/` — the full app: Home, Quran, Prayer, Qibla, Tasbeeh, Duas,
  Hadith, 99 Names, Calendar, Ramadan, Zakat, Media/Stories, Bookmarks,
  Settings, Admin Panel. English/Urdu/Arabic, offline auto-sync (content
  saves itself in the background while online — there is no download
  button), Quran search works offline, tapping an ayah only saves the
  reading position. **No ayah audio anywhere** (no play button, player
  or reciter picker).
- `server/src/actions.ts` — all 72 actions, logic ported 1:1. Quran text
  streams verbatim from AlQuran Cloud (Uthmani Arabic + Jalandhry Urdu
  + Asad English); Hadith from the fawazahmed0/hadith-api CDN; prayer
  times, Hijri, Qibla and the 99 Names from Aladhan. Nothing is stored
  or altered — the database holds only user state and admin content.
- `server/src/schema.ts` — all 18 tables (Drizzle, Postgres).
- `netlify/functions/refresh-daily.ts` — scheduled function, runs daily
  at 23:30 UTC (04:30 PKT) and refreshes the daily Ayah/Hadith/Dua.
  If it is ever removed, the app falls back to live computation on
  first open, and Admin → Refresh daily now does the same on demand.

## Deploy order

### 1. Free Neon Postgres database (first)

1. Create a free Neon project (neon.tech — free tier, no card).
2. Create a database (e.g. `neondb`) and copy the **pooled**
   connection string (it ends in `-pooler.…aws.neon.tech` and includes
   `?sslmode=require`).

### 2. Netlify site (Git import — recommended)

1. Push this folder to a GitHub repo (root of the repo = this folder).
2. In Netlify: **Add new site → Import an existing project → GitHub**,
   pick the repo. Netlify reads `netlify.toml` automatically:
   - Build command: `npm install && npx drizzle-kit generate &&
     npx drizzle-kit migrate && npm run seed && npm run build`
   - Publish directory: `client/dist`
   - Functions directory: `netlify/functions`
   - Node version: `20`
3. **Before the first deploy**, set these in
   Site settings → Environment variables (scope: **all**, so the build
   can use them too):
   - `DATABASE_URL` — the Neon pooled connection string (**required**;
     migrations + seed run at build time and fail without it)
   - `REFRESH_SECRET` — long random string for the scheduled daily
     refresh (**recommended**, `openssl rand -hex 32`)
   - `STORE_URL` / `ADMIN_URL` — `https://<your-site>.netlify.app`
     (optional; same-site API calls work without them)
4. Deploy. The build runs the Postgres migrations, the idempotent
   seed, the server typecheck/build and the client build.
5. Open the site and check `/health` returns
   `{"ok":true,"service":"noor-e-islam-backend"}`.

### Netlify CLI alternative

```bash
npm install -g netlify-cli
netlify link   # or: netlify init
netlify env:set DATABASE_URL "postgres://…"
netlify env:set REFRESH_SECRET "…"
netlify deploy --build --prod
```

## First use — admin passcode (no default)

1. Open `https://<your-site>.netlify.app/admin` (or Admin in the app).
2. The first screen asks you to **set the admin passcode** (min 6
   characters). There is **no default passcode** — nothing works until
   you set one. Keep it safe; it is stored only as a SHA-256 hash.
3. After that, the Admin Panel unlocks with the passcode: content
   managers (articles, videos/audio, duas, hadith entries, categories,
   FAQs, announcements, name notes), daily-content scheduling, banner
   and notice settings, default prayer settings, analytics, CSV
   export, JSON backup & restore, support inbox, user-data clearing.

## What starts empty

- No bookmarks, tasbeeh history, fasting log or reading progress —
  the owner's own data, created by using the app.
- No admin content (articles, videos, custom duas, announcements,
  FAQs) — add it in the Admin Panel; the built-in duas (Hisnul Muslim
  set) and the 99 Names come from the app's reference data and the
  Aladhan source.
- No admin passcode (see above).

## What was verified in this tree

- `npm run typecheck` clean (client + server).
- `npm run build` clean (Vite client + server tsc + Drizzle Kit
  generate).
- Built client serves HTTP 200 on `/` and `/admin` (SPA fallback).
- Built function `/health` returns 200 without a database.
- A DB-backed action (`getPublicSettings`) returns a clean JSON 500
  without a database (not 404/401/HTML).
- Grep of the shipped tree: zero hardcoded secrets, zero localhost
  URLs, zero admin links in client code.
- Fresh extract to `/tmp` repeats install + build cleanly.

## NOT verified (needs a real deploy)

- Migrations + seed against a real Postgres (only the SQL generation
  was verified locally).
- A live Netlify deploy and end-to-end flow (registering the passcode,
  saving content, offline sync on a phone).
- The scheduled refresh function against a live site (the cron
  expression `30 23 * * *` = 04:30 PKT is set; Netlify runs it after
  the first deploy).

## Notes / limits

- First-ever open needs internet once (the app syncs its content in
  the background); after that, the saved Quran, Hadith, duas, names,
  prayer times and daily content work offline.
- Daily content beyond tomorrow and Admin Panel writes need a
  connection (same as the live app).
- No email or push provider is configured: the in-app notice is the
  notification channel, and feedback goes to the Admin inbox.
