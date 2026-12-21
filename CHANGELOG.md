# Changelog

## Unreleased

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
