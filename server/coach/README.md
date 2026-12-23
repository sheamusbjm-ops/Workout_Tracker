# SHEA chat server

A small Cloudflare Worker that passes chat messages to Workers AI. It stores nothing and needs no API key.

Runs on Cloudflare's free plan: 10,000 neurons a day, which is roughly 1,000 short replies across all users (measured: about 9 neurons each). After that
calls fail until 00:00 UTC, nothing is billed, and the app answers with its built-in coach.

## Set up

1. Make a free account at https://dash.cloudflare.com/sign-up. Stay on the free plan.
2. In a terminal in this folder: `npx wrangler login`, then `npx wrangler deploy`.
3. Copy the address it prints (`https://shea-coach.<you>.workers.dev`).
4. In the GitHub repository: Settings, Secrets and variables, Actions, Variables. Add `VITE_COACH_URL` with that address.
5. Run the deploy workflow again. AI chat now shows up as an option on the Coach screen.

If the app moves to another address, add it to `ALLOWED_ORIGINS` in `wrangler.jsonc` and deploy again.
Without `VITE_COACH_URL` the app works the same, with the built-in coach only.
