# Workout Tracker

A free, phone-first, offline workout logger (PPL/UL by default). All data lives on your device in IndexedDB. No accounts, no server, no analytics.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # Vitest logic tests
npm run build   # production build in dist/
```

## Deploy

Pushing to `main` runs tests and publishes to GitHub Pages (enable Pages with source "GitHub Actions" in the repo settings). For Cloudflare Pages, build with `npm run build` and output `dist`; leave `BASE_PATH` unset.

## Install on iPhone

Open the site in Safari, tap Share, then Add to Home Screen. The app works offline after the first load.

## Your data

Data stays on the device it was logged on and does not sync. Export a backup regularly (milestone 7).

## Layout

- `src/db` Dexie schema, types, seeding
- `src/logic` pure business logic with tests (next session, volume, progression, import)
- `src/pages`, `src/components` UI
