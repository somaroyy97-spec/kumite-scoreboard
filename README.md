# KUMITE Scoreboard

Local-first karate sparring scoreboard with a graphite operator console (`/`), a synchronized near-black spectator display (`/display`), a single-elimination tournament bracket manager, match analytics with CSV export, and full offline PWA support.

## Live Deployment

- **Operator Console:** https://kumite-scoreboard.vercel.app
- **Spectator Display:** https://kumite-scoreboard.vercel.app/display

> **Second-monitor tip:** Click **Open Display** in the operator navbar to open `/display` on a second monitor or projector connected to the **same device** (in the same browser profile) so live scores and clock updates sync instantly over `BroadcastChannel` and `localStorage`.

## Local Setup & Scripts

```bash
npm install
npm run dev          # Start local dev server on http://localhost:3000
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm test             # Run unit tests (node:test via tsx)
npm run build        # Production static build with PWA service worker
npm run preview      # Serve production build locally (http://localhost:4173)
npm run generate:icons # Regenerate PNG icons from KUMITE angular-K geometry
```

## Two-Window Projector Workflow

1. Open the Operator Console at `/` on your laptop or control tablet.
2. Click **Open Display** in the navbar to launch `/display` in a reusable named window (if a popup blocker intercepts it, use the inline **Open Display Tab** fallback link).
3. Drag the Spectator Display window onto an extended monitor or projector and press **F** or click **Fullscreen**.
4. Score, pause, undo, or load tournament bouts from the Operator Console—the Spectator Display updates live without exposing editing controls.

## Same-Device Synchronization Scope

Synchronization uses the browser's `BroadcastChannel` API with a `localStorage` snapshot and `storage` event fallback. Updates sync strictly across **same-origin tabs and windows on the same browser and device**—no backend, accounts, or network connection are required. Opening a second Operator Console tab automatically enters read-only mode with an explicit **Take Over Control** button to prevent competing writes.

## PWA & Offline Testing

1. Build and serve the production bundle: `npm run build && npm run preview`.
2. Visit `/` once so the service worker precaches the app shell, `/display`, local fonts (`Barlow Condensed` & `Inter`), icons, and manifest.
3. Switch the browser to Offline mode (or disconnect network) and reload both `/` and `/display`—both routes, scoring, brackets, history, and settings continue operating offline.
4. Install via **Menu → Settings → Install KUMITE Scoreboard** (or your browser's install action).

## Deployment (Vercel)

The included `vercel.json` configures Vite static output (`dist/`), serves `/display` via SPA rewrite without intercepting static assets, `manifest.webmanifest`, or `sw.js`, and sets appropriate cache headers for the service worker and immutable hashed assets. Deploy directly with `vercel --prod` or connect the repository in Vercel.
