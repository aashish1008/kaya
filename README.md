<p align="center">
  <img src="public/pwa-192x192.png" width="96" height="96" alt="Kaya app icon: a lime barbell on a dark background">
</p>

<h1 align="center">Kaya</h1>

<p align="center">
  A personal gym and nutrition tracker for iPhone, offline-first and private by design.<br>
  <a href="https://aashish1008.github.io/kaya/"><strong>Open the app</strong></a> ·
  <a href="https://github.com/aashish1008/kaya/releases">Releases</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/aashish1008/kaya/actions/workflows/deploy.yml"><img alt="Deploy" src="https://github.com/aashish1008/kaya/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="https://github.com/aashish1008/kaya/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/aashish1008/kaya?sort=semver"></a>
</p>

---

Kaya tells you exactly what to do in the gym each day, logs every set and meal (Indian foods first), and shows honest progress toward your goals. It runs as a web app installed on your iPhone from Safari. There's no App Store and no account, and your data never leaves your phone.

## Contents
- [Features](#features)
- [Install on iPhone](#install-on-iphone)
- [Privacy and your data](#privacy-and-your-data)
- [Status and roadmap](#status-and-roadmap)
- [Development](#development)
- [Project structure](#project-structure)
- [Contributing workflow](#contributing-workflow)
- [Documentation](#documentation)
- [Disclaimer](#disclaimer)

## Features

**Training**
- A beginner → intermediate → advanced plan. Beginners train Monday to Saturday, alternating full-body weeks (A-B-A, then B-A-B) and two-body-part split weeks, with Sunday for rest.
- A real calendar: program weeks count from your own start date in your phone's time zone. A missed session can move to Sunday of the same week.
- One-tap set logging, pre-filled from a progression engine. It moves from linear to double progression and resets the load gently after hard sessions.
- Warm-up sets, a rest timer, estimated one-rep maxes and personal records.

**Nutrition**
- Calorie and macro targets from your body and activity level. The deficit is never more than 500 kcal, and the target never drops below your BMR or 1,500 kcal. Protein comes first.
- A food log built for Indian meals, with servings like roti, katori and tsp oil. Every food shows its source and whether it has been verified.
- A weekly check-in that learns your real calorie needs from your logs and suggests one clear change.

**Progress**
- Trend weight, waist and body-fat estimate (always labelled ±3–4 %, likely low for South Asians), plus strength charts.
- Goal dates shown as ranges, never a single exact date.
- Progress photos, a lenient weekly streak and a level-up checklist.

**Built for a phone at the gym**
- Works fully offline after the first visit, with a "New version ready — Reload" banner that never interrupts a workout.
- Every tap is saved instantly. An unfinished workout survives closing the app or locking the phone.
- Dark theme, 44 px touch targets, metric units, DD/MM/YYYY dates and a 24-hour clock.

## Install on iPhone
1. Open **https://aashish1008.github.io/kaya/** in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open **Kaya** from the Home Screen icon. It runs full screen and works offline from then on.

When a new version is published, the app shows **New version ready — Reload**. Tap it when you're not in the middle of a workout.

The full guide, with setup, your first backup to iCloud Drive, restoring on a new phone and troubleshooting, is in [`docs/INSTALL.md`](docs/INSTALL.md).

> Open Kaya from the Home Screen icon rather than a Safari tab. The installed app keeps its own storage; data in a normal tab is more likely to be cleared.

## Privacy and your data
- **On your phone only.** Everything is stored in the app's on-device database (IndexedDB). There are no accounts, no analytics, no tracking and no third-party requests; even the fonts are bundled.
- **Backups are yours.** Export a full backup (`kaya-YYYY-MM-DD.json`), spreadsheets (CSV) and a photos zip through the share sheet, and save them to **Files → iCloud Drive**. Import checks the whole file first, then restores everything or nothing.
- **Weekly habit.** Back up every Sunday. If you delete the Home Screen icon or clear Safari data, the backup is how you restore.
- This repository holds code only. It never contains personal data.

## Status and roadmap
Kaya is built in phases. Each phase ships as a release (see [Releases](https://github.com/aashish1008/kaya/releases) and the [Changelog](CHANGELOG.md)).

| Version | Phase | Status |
|---|---|---|
| 0.1.0 | App shell, install on iPhone, offline, deploy pipeline | Released |
| 0.2.0 | Calendar, clock and all training and nutrition maths | Released |
| 0.3.0 | On-device storage, seed data, backups and restore | Released |
| 0.4.0 | Onboarding and starting targets | Released |
| 0.5.0 | Plan and workout logging | Released |
| 0.6.0 | Food logging | Released |
| 0.7.0 | Body tracking and Progress | Released |
| 0.8.0 | Today, Goals, weekly check-in, Settings | Released |
| 0.9.0 | Reliability and polish | Released |
| 1.0.0 | Go live on iPhone | Released |

What this edition can't do, because it's a free web app: it can't read Apple Health steps (you enter them by hand), it has no scheduled notifications (use the iPhone Clock or Reminders app), and the rest timer needs the screen on. A paid native edition is described in [`docs/IOS_PUBLISH.md`](docs/IOS_PUBLISH.md).

## Development

**Requirements:** Node.js 22 (see `.nvmrc`) and npm.

```bash
git clone https://github.com/aashish1008/kaya.git
cd kaya
nvm use            # Node 22
npm ci
npm run dev        # http://localhost:5173/kaya/
```

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server with hot reload |
| `npm run build` | Production build to `dist/` (with service worker and precache) |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript, strict mode |
| `npm run lint` | ESLint, including the "one clock" rule and the rule that keeps `src/domain` pure |
| `npm test` | Vitest: unit tests in Node, UI tests in jsdom |
| `npm run test:e2e` | Playwright on WebKit at an iPhone 15 viewport |
| `npm run format` | Prettier |
| `npm run icons` | Regenerate app icons from `public/favicon.svg` |

**Stack:** TypeScript (strict), React 19 and Vite, react-router, Dexie (IndexedDB) with dexie-react-hooks, zustand (UI state only), zod, date-fns and date-fns-tz, lucide-react, vite-plugin-pwa (Workbox), Vitest and Testing Library, Playwright, and GitHub Actions deploying to GitHub Pages.

**Rules the code follows**
- `src/lib/clock.ts` is the only place that reads the current time. Tests inject a fixed clock, and lint fails on `new Date()` or `Date.now()` anywhere else.
- `src/domain` is pure TypeScript maths (no React, browser APIs or Dexie), so a future native app can reuse it unchanged.
- Every write is validated (zod) and saved in its own transaction. Multi-step actions are all-or-nothing.
- Dates are stored as local `YYYY-MM-DD`, and moments as epoch ms plus their IANA time zone.

> **Windows/WSL tip:** keep the repository on the Linux file system (for example `~/projects/kaya`), not under `/mnt/c` or OneDrive. Installs, builds and the jsdom tests are many times faster there.

## Project structure

```text
kaya/
├── src/
│   ├── app/          App shell, routes, layout and first-launch gate
│   ├── features/     Screens by area (onboarding, today, plan, food, progress, me)
│   ├── components/   Shared UI: tab bar, fields, choice chips, cards
│   ├── domain/       Pure maths: energy, macros, trend, check-in, progression, goals…
│   ├── lib/          Clock, calendar, programs, sharing, number parsing
│   ├── db/           Dexie schema, versions and snapshots, seed, repositories, backups
│   ├── pwa/          Service-worker update prompt, install guide
│   ├── stores/       zustand UI state
│   ├── theme/        Design tokens (CSS variables) and global styles
│   └── test/         Test setup
├── data/             Seed data: exercises, programs, foods
├── docs/             Product, design, data, algorithm and process docs
├── design/source/    Exact source of every mockup screen
├── e2e/              Playwright tests
└── .github/workflows/deploy.yml
```

## Contributing workflow
This is a personal project, built one phase at a time ([`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md)). The full rules are in [`CLAUDE.md`](CLAUDE.md).

- **Release branch first:** cut `release/x.y.z` from `main`, then a work branch (`feat/…`, `fix/…`, `docs/…`, `chore/…`, always three words) from it.
- Work branches open a pull request into the release branch. The release branch carries the version bump and changelog and goes to `main` by pull request. `main` deploys automatically.
- **Conventional Commits** (`feat(onboarding): …`, `fix(food): …`), one logical change each, with no AI attribution.
- **Every pull request** must pass the `Typecheck, lint, test, build` check.
- **Releases** get an annotated tag and GitHub release notes.
- **Semantic Versioning:** each finished phase is a minor version, and 1.0.0 is the go-live.

## Documentation
| Document | What's in it |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Every screen and feature (the scope) |
| [`docs/PWA_EDITION.md`](docs/PWA_EDITION.md) | iPhone/Safari specifics, storage, backups, deploy |
| [`docs/DESIGN.md`](docs/DESIGN.md) and [`docs/screens/`](docs/screens/) | Colours, type, components; mockups of all 27 screens and the app flow |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | Tables and fields |
| [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md) | Every formula and rule, with implementation decisions |
| [`docs/PROGRAM.md`](docs/PROGRAM.md) | Training programs and exercise swaps |
| [`docs/INSTALL.md`](docs/INSTALL.md) | Install on iPhone, first backup, restore, updates, troubleshooting |
| [`docs/RELIABILITY.md`](docs/RELIABILITY.md) | Calendar, crash-safe logging, validation, test plan |
| [`docs/RELIABILITY_CHECKLIST.md`](docs/RELIABILITY_CHECKLIST.md) | Each reliability requirement and the test that covers it |
| [`docs/RESEARCH.md`](docs/RESEARCH.md) | The evidence behind every number |
| [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) | Phases 0–9 |

## Disclaimer
Kaya is for personal tracking and is not medical advice. If you have a health condition, an injury or take regular medication, check the calorie and training targets with a doctor.

## Credits

- 3D man: built with [MPFB 2](https://github.com/makehumancommunity/mpfb2) (build tool only) from the [MakeHuman](http://www.makehumancommunity.org/) system assets, released under **CC0**. How to rebuild: `tools/3d/README.md`.
- 3D rendering: [three.js](https://threejs.org/) (MIT), including its Draco decoder, served from the app itself.
