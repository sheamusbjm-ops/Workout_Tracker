# SHEA

A free, phone-first, offline workout log with a built-in coach, also named SHEA (PPL/UL by default). All data lives on your device in IndexedDB. No accounts, no server, no analytics.

## Features

- One tap to start the next day of your rotation (PPL/UL by default, fully editable), pre-filled from last time
- Steppers for weight and reps, warm-up / drop / failure sets, RPE, rest timer with vibration and beep
- Warning when a working set goes above 12 reps, and progression hints with one-tap Apply
- History, editing, deleting and logging past workouts
- e1RM (Epley) and top-set charts, PRs, weekly hard sets per muscle
- Hevy CSV import (idempotent, with day review, unmapped-exercise and merge screens)
- JSON backup/restore, CSV export, backup reminders, calendar (.ics) gym reminder
- Coach interview on first open and an editable personal profile, saved on the device
- Beginner A/B program with form tips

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

Data is saved on the device it was logged on and does not sync. Export a backup regularly (milestone 7).

## Layout

- `src/db` Dexie schema, types, seeding
- `src/logic` pure business logic with tests (next session, volume, progression, import)
- `src/pages`, `src/components` UI
