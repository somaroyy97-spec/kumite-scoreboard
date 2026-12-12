# KUMITE Scoreboard

KUMITE Scoreboard is a local-first web scoreboard built by **Soma Roy** for live karate sparring sessions and small practice tournaments. It runs directly in the browser with a dark graphite operator console (`/`), a synchronized near-black spectator display (`/display`), single-elimination brackets, match analytics, and offline PWA support—with no accounts or backend server required.

## Live Demo

- **Operator Console:** https://kumite-scoreboard.vercel.app
- **Spectator Display:** https://kumite-scoreboard.vercel.app/display

## Preview

### Operator Console (Desktop)

![KUMITE Scoreboard desktop operator console showing floating glass capsule navbar, AKA and AO scoring cards, central match clock, and event history](docs/images/operator-console.png)

### Spectator Display (`/display`)

![KUMITE Scoreboard spectator display showing high-contrast AKA red and AO blue score panels, paused clock, and penalty indicators](docs/images/spectator-display.png)

### Operator Console (Mobile)

![KUMITE Scoreboard mobile operator console at 390px width with floating liquid-glass capsule navbar, match clock, and side-by-side AKA and AO controls](docs/images/mobile-operator.png)

## Why KUMITE Exists

During a sparring session, one person at ringside often needs to start and pause the round clock, award points and penalties, and keep the score readable for athletes, coaches, and spectators—all from the same laptop.

KUMITE separates that job into two synchronized views:

- **Operator Console (`/`):** Full bout controls, athlete names, undo, penalties, match history, brackets, and analytics.
- **Spectator Display (`/display`):** A clean, distraction-free scoreboard with large tabular numerals and zero editing controls.

Connect a projector or second monitor to the **same device** and click **Open Display** in the navbar. As long as both windows run in the same browser profile on that device, scores, penalties, and clock updates stay synchronized in real time.

### Good Fits

- **Dojo sparring practice:** Quick match setup, audible round warnings, and instant scoreboard visibility on a wall screen.
- **Campus karate clubs:** Browser-based setup with offline caching for gyms with unreliable Wi-Fi.
- **Small practice tournaments:** Built-in 2–16 athlete single-elimination brackets for informal club or inter-dojo scrimmages.

> *Note: KUMITE is a local practice and scrimmage scoreboard; it does not claim official federation certification or automated rules adjudication.*

## Features

- **Match Setup & Round Clock:** Edit AKA (Red) and AO (Blue) athlete names (up to 40 characters), pick preset bout durations (`1:00`, `1:30`, `2:00`, `3:00`) or custom durations (`0:10`–`30:00`), and control the clock (`Start`, `Pause`, `Resume`, `Finish Match`, confirmation-guarded `Reset Match`, and `New Match`).
- **Scoring, Undo & Penalties:** Award `+1` (Yuko), `+2` (Waza-ari), and `+3` (Ippon), record `C1` / `C2` penalties (up to 4 per category), and use **Undo Last Score** to revert the most recent scoring action without disturbing the clock or penalties.
- **Refresh Recovery & Match History:** Reloading the page preserves active scores, penalties, and running clock deadlines. Finished bouts archive automatically to **Match History** with expandable event timelines.
- **Synchronized Spectator Display (`/display`):** Opens directly in a dedicated window or tab with no launch splash or editing controls, high-contrast AKA/AO color fields, penalty indicators, and a **Fullscreen** toggle (`F`).
- **Single-Elimination Bracket Manager:** Seed 2–16 athletes (including 4- and 8-athlete sample presets), handle BYEs automatically, load the next ready bout straight onto the scoreboard, advance winners on finish, and resolve elimination draws manually.
- **Match Analytics & CSV Export:** Inspect scoring pace (points/min), average score per bout, average duration, scoring distribution by value and match third, penalty breakdowns, and download archived results as `.csv`.
- **Web Audio Cues & Motion Settings:** Built-in Web Audio synthesizer cues for match start, 15s and 10s warnings, 3-2-1 countdown, and final buzzer at `00:00`, plus volume/mute controls and `system` / `reduced` / `full` motion preferences.
- **Second-Tab Control Takeover:** Opening a second `/` operator tab automatically places it in read-only mode with a **Take Over Control** button to prevent competing writes.
- **Installable Offline PWA:** After an initial online load caches the app shell, `/display`, local fonts, manifest, and icons, both routes reload and continue operating offline.

### Keyboard Shortcuts

Keyboard shortcuts work on the active operator console and pause automatically while typing in inputs, when the menu drawer is open, or in read-only mode:

| Key | Action |
| --- | --- |
| `Space` | Start / Pause / Resume clock |
| `1` / `2` / `3` | AKA `+1` (Yuko), `+2` (Waza-ari), `+3` (Ippon) |
| `7` / `8` / `9` | AO `+1` (Yuko), `+2` (Waza-ari), `+3` (Ippon) |
| `U` | Undo last scoring action |
| `Escape` | Close menu drawer and restore focus |
| `F` | Toggle fullscreen on `/display` |

## Tech Stack & Architecture

- **Framework & Language:** React 19, TypeScript (`strict: true`)
- **Build Tool & Styling:** Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, bundled `@fontsource/barlow-condensed` and `@fontsource/inter` fonts
- **PWA & Offline Caching:** `vite-plugin-pwa` (Workbox `generateSW` with prompt-controlled updates)
- **Testing:** Node.js test runner (`node:test`) executed via `tsx`
- **Hosting:** Vercel static deployment (`dist/`)

### Sync & Storage Boundaries

- **`BroadcastChannel` (`kumite_scoreboard_sync_v1`):** Streams live state updates between `/` and `/display` tabs/windows in the same browser profile on the same device.
- **`localStorage` (`kumite_scoreboard_state_v1` & `kumite_operator_lock_v1`):** Persists the active match, archived match history, tournament bracket, and settings locally in the browser, provides a `storage` event sync fallback, and coordinates the single active operator tab lock.
- **Service Worker (`sw.js`):** Precaches the app shell, `/display` navigation fallback (`/index.html`), local fonts, manifest, and icons for offline use once cached on that device.

## Quick Start & Deployment

### Prerequisites

- **Node.js** (v20+ recommended; verified with Node v26)
- **Bun** (recommended, matches `bun.lock`) or **npm**

### Install Dependencies

Using `bun.lock`:

```bash
bun install --frozen-lockfile
```

Or with npm (needed because `vite` declares an optional `esbuild` peer range newer than `package.json`'s `esbuild` version):

```bash
npm install --legacy-peer-deps
```

### Local Scripts

```bash
npm run dev
```

Starts the Vite dev server on `http://localhost:3000`.

```bash
npm run typecheck
```

Runs strict TypeScript checking (`tsc --noEmit`).

```bash
npm test
```

Runs the unit test suite (`tsx --test src/**/*.test.ts`).

```bash
npm run build
```

Creates the production bundle and service worker in `dist/`.

```bash
npm run preview
```

Serves the production `dist/` build locally on `http://localhost:4173`.

```bash
npm run generate:icons
```

Regenerates PNG app icons in `public/` from the KUMITE mark script.

### Two-Window Projector Workflow

1. Open `/` in your browser on the control laptop and set up the match.
2. Click **Open Display** in the top capsule navbar to open `/display` in a reusable window (or use the fallback tab link if a popup blocker intercepts it).
3. Drag the `/display` window onto the extended monitor or projector connected to the **same device** and press `F` or click **Fullscreen**.
4. Control the clock, scores, and bracket from `/`—`/display` updates live with no editing controls exposed.

### Offline PWA Verification

1. Build and serve the production app (`npm run build`, then `npm run preview`), or open the live site once while online.
2. Visit `/` so the service worker finishes caching the app shell, `/display`, fonts, icons, and `manifest.webmanifest`.
3. Switch your browser/device offline and reload both `/` and `/display`—both views load from local cache and keep saving matches on the device.

### Vercel Deployment

[`vercel.json`](vercel.json) configures the **Vite** framework preset at the repository root with `npm run build` and output directory `dist`:

- Rewrites `/display` and `/display/(.*)` to `/index.html` so direct navigation to the Spectator Display works cleanly.
- Sets `Cache-Control: public, max-age=0, must-revalidate` and `Service-Worker-Allowed: /` on `/sw.js`, proper `application/manifest+json` headers on `/manifest.webmanifest`, and immutable long-term caching on `/assets/(.*)`.

---

Built by **Soma Roy**.
