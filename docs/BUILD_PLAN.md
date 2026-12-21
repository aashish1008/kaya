# Build plan — PWA edition (free, no laptop)

Paste one phase prompt at a time into **Claude Code on the web** (claude.ai/code, connected to the `kaya` GitHub repo). Each phase follows the **Git workflow in CLAUDE.md** (same rules as orbit): its own three-word branch, Conventional Commits, `CHANGELOG.md` updated, `/check` passing, then a pull request → you merge it on GitHub → Actions deploys → open Kaya on your iPhone and check it before the next phase.

| Phase | Branch | Version after merge |
|---|---|---|
| 0 | `feat/app-shell-deploy` | 0.1.0 |
| 1 | `feat/clock-domain-logic` | 0.2.0 |
| 2 | `feat/storage-seed-backups` | 0.3.0 |
| 3 | `feat/onboarding-starting-targets` | 0.4.0 |
| 4 | `feat/workout-plan-logging` | 0.5.0 |
| 5 | `feat/food-macro-logging` | 0.6.0 |
| 6 | `feat/body-progress-tracking` | 0.7.0 |
| 7 | `feat/today-goals-checkin` | 0.8.0 |
| 8 | `chore/reliability-polish-pass` | 0.9.0 |
| 9 | `release/1.0.0` | 1.0.0 |

Every phase prompt below implicitly ends with: *"Use the branch from the table, Conventional Commits per CLAUDE.md, update CHANGELOG.md, bump the version as listed, and open a pull request to main. No AI attribution in commits or the PR."*
Tip: ask Claude Code to show a plan first for phases 1, 3 and 5 ("plan only, don't code yet"), approve, then build.

---

## Phase 0 — Scaffold + deploy pipeline
```
Read CLAUDE.md and every file in docs/ (PWA_EDITION.md first). Create a React 19 + Vite + TypeScript (strict) app in this repo without overwriting CLAUDE.md, docs/, data/ or .claude/.
Add: react-router, dexie, dexie-react-hooks, zustand, zod, date-fns, date-fns-tz, lucide-react, vite-plugin-pwa, vitest, @testing-library/react, jsdom, @playwright/test, eslint, prettier. Self-host Inter and Space Grotesk (@fontsource packages), no Google Fonts requests.
Set up: theme CSS variables from DESIGN.md; the 5-tab layout with the exact tab bar (routes /, /plan, /food, /progress, /me) with safe-area padding; vite base '/kaya/'; PWA manifest + icons + apple-touch-icon + iOS meta tags exactly as PWA_EDITION.md says; service worker with update prompt; "Add to Home Screen" guide when not installed; navigator.storage.persist() on first launch.
Add .github/workflows/deploy.yml (Node 22, npm ci, typecheck, test, build, deploy to GitHub Pages) and npm scripts typecheck/lint/test/build. Each tab shows a placeholder with the correct header. Keep the existing .gitattributes, .gitignore and CHANGELOG.md. Work on branch feat/app-shell-deploy with Conventional Commits (e.g. chore(app): scaffold vite react typescript, feat(pwa): add manifest and service worker, ci(deploy): publish to github pages on merge). Run /check, set version 0.1.0, update CHANGELOG.md, open a pull request to main, and tell me exactly which GitHub settings to change: Pages source = GitHub Actions, and a branch protection rule on main (require a pull request, require the deploy workflow's checks to pass).
```

## Phase 1 — Clock, calendar, domain logic + tests (no UI)
```
First build src/lib/clock.ts and src/lib/calendar.ts exactly as docs/RELIABILITY.md §1 says (injectable clock, local dates, programStart → weekIndex → full-body/split week → today's session, midnight rollover helper) with the listed date tests (Mon 21/12/2026 → week 2 Chest + Triceps, Sun 20/12/2026 → rest, Sun 03/01/2027 → check-in, year rollover, device in UTC). Add an ESLint rule banning new Date()/Date.now() elsewhere.
Then implement every function in docs/ALGORITHMS.md as pure TypeScript in src/domain/ (energy, macros, trend, checkin, bodyfat, goals, progression, volume, deload, levels, streaks; constants in constants.ts) with Vitest tests, including the worked examples (80 kg/175 cm/30 y → BMR 1749, TDEE 2405; 2000 kcal → P160 F55 C215; Navy 175/92/38 → ~22 %) and edge cases (missing days, zero logs, deficit cap 500, stall → mode switch, −8 % after two misses).
Then run the fitness-domain-reviewer agent on src/domain and fix what it reports.
```

## Phase 2 — Storage (Dexie) + seed + backups
```
Implement docs/DATA_MODEL.md as Dexie tables in src/db/ (same table and field names; indexes as listed), with repositories per area, following PWA_EDITION.md "Data safety" and RELIABILITY.md §2–4: one transaction per user action, versioned upgrades with a pre-upgrade snapshot (keep 3), zod validation on every write, soft delete with deleted_at + 5 s undo, diagnostics table, resumable in-progress workout query. Seed exercises, programs (with week_pattern) and foods from data/*.json on first launch (idempotent, versioned). Export: JSON (all tables) + CSV (weight, measurements, sets, food) via the iOS share sheet (navigator.share with files, fallback download); photos as a separate zip. Import from a picked file: validate everything first, then replace in one transaction. Tests with fake-indexeddb.
```

## Phase 3 — Onboarding + targets
```
Build onboarding (PRD screen 0, mockup docs/screens/03-*.png) as a multi-step flow: program start Monday (default: the coming Monday, or today if Monday) → profile → body → activity & diet → equipment & increments → goals → disclaimer → summary with calculated BMR/TDEE/kcal/macros (editable, "starting estimate"). Save profile, targets, goals, first weight + measurement. Skip onboarding when a profile exists.
```

## Phase 4 — Plan + workout logging (the core)
```
Build Plan, All workouts, Day detail, Exercise detail, Replace, Workout session, Swap sheet, Workout summary and Next session ready exactly as the mockups (docs/screens/01, 02, 04, 05) and app-flow.png.
- Schedule from programs.json week_pattern via src/lib/calendar (odd week = full-body Mon–Sat, even = split Mon–Sat, Sunday rest); statuses done/today/upcoming/missed; move a missed session to Sunday of the same week.
- Session: pre-filled set rows from exercise_state, one-tap done (write-through), kg/reps steppers with inputmode="decimal", optional RIR, warm-up sets, easier/harder swap, progression hint, rest timer from a stored end timestamp + Screen Wake Lock + short sound; resume after the app is closed.
- Finish: progression engine → exercise_state, weekly fractional volume, PRs (Epley).
Write component tests for SetRow, rest timer and finish flow.
```

## Phase 5 — Food logging
```
Build Food, Add food, Portion, Added (toast + undo), Saved meals and Create custom food as the mockups (docs/screens/05, 06). Fuzzy search over the food table (fast for 2,000+ items: prebuilt in-memory index), recents, favourites, saved meals, quick-add, serving units (g, roti 40 g, katori, tsp oil 5 g, egg 50 g), raw/cooked. Snapshot macros into food_log. "Check value" marker for verified=false foods. Flag meals under 20 g protein. Copy yesterday. No red over-target colours.
```

## Phase 6 — Body tracking + Progress
```
Build Weigh-in sheet (with the >3 % outlier prompt), Add measurement (two readings averaged, re-measure if > 2 cm apart), Measurement saved, Progress photos (camera/library via <input type="file" accept="image/*" capture>, compressed to 1080 px JPEG blobs), Compare, and the Progress tab: Weight/Waist/Body fat/Strength, 4W/12W/All, TrendChart (raw dotted + EWMA trend + goal line, ≤ 365 points), measurement grid with deltas, PR list. Body fat always labelled "estimate ±3–4 %, likely low for South Asians".
```

## Phase 7 — Today, Goals, weekly check-in, settings
```
Build Today, Goals, Weekly check-in, New targets and Settings as the mockups (docs/screens/01, 02, 07, 08). Check-in per ALGORITHMS.md §5–7 on the configured weekday, shown once on next open if missed, with accept/skip and history. Goal ETAs as ranges. Level-up checklist. Weekly streak with freeze. Sunday "Back up now" card and "Last backup" status (PWA_EDITION.md). Settings → Reminders explains they're set in the iPhone Clock/Reminders app (no push in this edition).
```

## Phase 8 — Reliability + polish pass
```
Add error boundaries per tab and sheet (Try again + Export my data), empty states, Reduce Motion, VoiceOver labels, app icon and splash (lime barbell on #0E0F11). Write Playwright (WebKit, iPhone 15 viewport) flows from RELIABILITY.md §6 adapted to web: onboarding → start Chest + Triceps → log 3 sets → reload page → resume → finish → summary; add food → undo; weigh-in outlier prompt; fake clock to Sunday → check-in appears; export → import round-trip equals original. Run everything, fix failures, and report a checklist against every item in RELIABILITY.md and PWA_EDITION.md.
```

## Phase 9 — Go live on my iPhone
```
Make sure the GitHub Pages deploy is green and the site works at https://aashish1008.github.io/kaya/ offline (test with network off after first load). Write docs/INSTALL.md with the exact iPhone steps: open in Safari → Share → Add to Home Screen → open from icon → allow storage → first backup to Files → iCloud Drive. Do this on branch release/1.0.0: bump to 1.0.0, move Unreleased into a "## 1.0.0 (DD/MM/YYYY)" CHANGELOG section, commit chore(release): v1.0.0, open a pull request. After I merge, give me the tag commands (git tag -a v1.0.0 -m "kaya v1.0.0").
```

---
*Later (paid, ₹8,700/year): the native Expo app in docs/IOS_PUBLISH.md reuses src/domain and data/ unchanged and adds Apple Health, notifications and SQLite.*
