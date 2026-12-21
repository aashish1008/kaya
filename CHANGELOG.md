# Changelog

## Unreleased

## 0.3.0 (21/12/2026)

- On-device database (IndexedDB) with every table from the data model; each tap is saved immediately in its own transaction
- Every saved value is checked (e.g. weight 30–250 kg, reps 0–100, food 1–3,000 g); bad values are refused with a clear reason
- Deleted sets, foods, measurements, weigh-ins and photos can be undone for 5 seconds and are removed for good after 30 days
- An unfinished workout survives closing the app: resume within 12 hours, or finish or discard it later
- Exercises, programs and foods load automatically on first launch, and refresh when the data files change, keeping your favourites
- Database upgrades save a snapshot first (last 3 kept); a failed upgrade leaves your data untouched
- Backups: everything as `kaya-YYYY-MM-DD.json`, CSVs for weight, measurements, sets and food, and photos as a zip, shared through the iPhone share sheet (Save to Files)
- Import checks the whole backup first and then restores everything at once, or nothing
- A local error log (last 200 entries) for troubleshooting, never sent anywhere

## 0.2.0 (21/12/2026)

- Real calendar: one injectable clock, local dates in the phone's time zone, DD/MM/YYYY display, midnight rollover
- Program schedule from the real start date: odd weeks full body (A-B-A / B-A-B), even weeks split, Sunday rest; moved sessions; check-in day and data window
- Calorie and macro targets: BMR/TDEE starting estimate, deficit capped at 500 kcal, never below BMR or 1,500 kcal, protein-first macros
- Weekly check-in maths: trend weight, adaptive TDEE from your logs, keep / ±150 kcal / recomposition / add steps / log more first, plateau flag
- Body measures: US Navy body-fat estimate (labelled ±3–4 %, likely low for South Asians), waist-to-height, Asian BMI cut-offs
- Goal ETAs shown as ranges, never a single date
- Progression engine: linear then double progression, −8 % reset after two misses, warm-up sets, estimated 1RM and PRs
- Weekly volume per muscle, deload suggestions, level-up checklist, lenient weekly streak with an automatic freeze, 66-day habit ring, step target ramp

## 0.1.0 (21/12/2026)

- Build kit: spec, design (27 screens + flow map), data, research, Claude Code setup
- App shell: React 19 + Vite + TypeScript (strict), served from `/kaya/`
- Five tabs (Today, Plan, Food, Progress, Me) with the mockup tab bar and safe-area padding; each tab shows a placeholder under its header
- Dark theme tokens from DESIGN.md; Inter and Space Grotesk self-hosted (no Google Fonts requests)
- Installable on iPhone: web manifest, app icons, apple-touch-icon and iOS standalone meta tags
- Works offline after first load (service worker precaches everything); "New version ready — Reload" banner, never reloads by itself
- One-time "Add to Home Screen" guide when opened in a Safari tab
- Asks the browser to keep app storage persistent on launch; result shown on the Me tab
- GitHub Actions: typecheck, lint, test and build on every pull request; deploy to GitHub Pages on merge to `main`

<!-- Add a "## x.y.z (DD/MM/YYYY)" section for each release, newest first. -->
