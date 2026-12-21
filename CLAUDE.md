# Kaya — personal gym + nutrition app (iPhone, free PWA edition)

Personal app for one user (me): follow a beginner → intermediate → advanced lifting plan (alternating full-body / two-body-part weeks, Mon–Sat), log every set, log food with macros (Indian foods first), track body measurements, and see progress toward goals.

**Edition: PWA.** It is a web app installed on my iPhone from Safari (Add to Home Screen), free, offline-first, deployed to GitHub Pages. No native app, no App Store, no laptop. `docs/PWA_EDITION.md` overrides anything native-specific in the other docs (SQLite → IndexedDB/Dexie, Expo → React + Vite, notifications → not available). A native Expo version may come later (`docs/IOS_PUBLISH.md`); keep `src/domain` free of web APIs so it can be reused.

## Read these before you write code
- `docs/PWA_EDITION.md` — stack, iPhone/Safari specifics, storage and backups, deploy. Read first.
- `docs/PRD.md` — what the app does, screen by screen. Source of truth for scope.
- `docs/DESIGN.md` + `docs/screens/` — colours, type, components; mockups of all 27 screens and `app-flow.png` (which tap opens which screen). Mockup dates are real: program start Mon 14/12/2026, "today" Mon 21/12/2026 (week 2, split week).
- `design/source/*.dc.html` — exact source of each mockup screen (colours, sizes, copy); copy values from here rather than guessing from images.
- `docs/DATA_MODEL.md` — tables and fields (implement as Dexie tables with the same names/fields). Change the doc before inventing tables.
- `docs/ALGORITHMS.md` — every formula and rule. Implement exactly, with unit tests.
- `docs/PROGRAM.md` + `data/*.json` — programs, exercise library, food database (seed data).
- `docs/RELIABILITY.md` — real calendar (one injectable clock), crash-safe logging, validation, tests. Every item is an acceptance criterion (storage specifics as adapted in PWA_EDITION.md).
- `docs/BUILD_PLAN.md` — the phases. Work one phase at a time.
- `docs/RESEARCH.md` — the evidence behind the rules. Don't change a number in ALGORITHMS.md without a reason from here.

## Stack (don't swap without asking)
- TypeScript strict · React 19 + Vite · react-router (tabs: `/`, `/plan`, `/food`, `/progress`, `/me`)
- Dexie (IndexedDB) + dexie-react-hooks · zustand for UI state only
- vite-plugin-pwa (Workbox, precache everything, update prompt)
- date-fns + date-fns-tz · zod · lucide-react · hand-rolled SVG charts
- Vitest + Testing Library · Playwright (WebKit, iPhone viewport)
- GitHub Actions → GitHub Pages (base path `/kaya/`)

## Conventions
- `src/domain/` = pure TypeScript maths (no React, no DOM, no Dexie). 100 % unit tested.
- `src/lib/clock.ts` is the only place allowed to read the current time (ESLint rule bans `new Date()` / `Date.now()` elsewhere). Never hard-code a date, year or week number.
- `src/db/` = Dexie schema, migrations, seed, repositories. `src/features/<area>/` = screens.
- Metric only (kg, cm, kcal, g). Display DD/MM/YYYY, weekday names, 24-hour time. Store local `YYYY-MM-DD` dates and epoch ms + IANA zone.
- Every user action is written to IndexedDB immediately (one transaction); an in-progress workout must survive the app being closed or the phone locking.
- Every food has `source` and `verified`; never present unverified values as exact.
- No emoji in UI. Touch targets ≥ 44 px, input font ≥ 16 px, safe-area insets respected.
- Privacy: no analytics, no external requests after the app loads (fonts self-hosted), no data ever sent anywhere.
- Health copy is informational, never medical advice. Keep the disclaimer on onboarding and Settings.

## Workflow
1. Before each phase: re-read it in `docs/BUILD_PLAN.md`, list the files you'll touch, then build.
2. Cut the phase's `release/<x.y.z>` from `main`, then the work branch from it (see Git workflow). Never work on `main`.
3. After each phase: run `/check` (typecheck, lint, unit tests, build). Fix everything before saying it's done.
4. Use the `fitness-domain-reviewer` agent on any change to `src/domain/` or `data/`; `ui-reviewer` after each screen.
5. Update `CHANGELOG.md` (and docs, if behaviour changed) in the same branch, then open a pull request to the phase's `release/<x.y.z>` branch. After it merges, bump the version on the release branch and open its pull request to `main`.
6. If a requirement is ambiguous, ask me; don't guess on formulas or data.

## Git workflow (same rules as my orbit repo)

### Branches
- `main` is always releasable and deploys to GitHub Pages on every merge. Never commit to it directly; only `release/<x.y.z>` branches merge into it, through a pull request.
- **Release branch first.** Each phase starts by cutting `release/<x.y.z>` from an up-to-date `main` (version from the phase table in `docs/BUILD_PLAN.md`), then the work branch from that release branch:
  ```bash
  git switch main && git pull --ff-only
  git switch -c release/0.2.0
  git push -u origin release/0.2.0
  git switch -c feat/clock-domain-logic
  ```
- Work branches: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`, `chore/<short-name>`. Their pull requests target the release branch, not `main`.
- `<short-name>` is **always exactly three words**, lowercase, joined with hyphens: `feat/app-shell-deploy`, `fix/rest-timer-drift`, `docs/install-iphone-steps`. Not `feat/shell` or `feat/workout-logging-with-rest-timer`.
- Flow per phase: work branch → PR into `release/<x.y.z>` → version bump + changelog on the release branch → PR `release/<x.y.z>` → `main` → tag.
- One phase = one release branch + one work branch, two pull requests. Suggested branches per phase are in `docs/BUILD_PLAN.md`.
- CI (`.github/workflows/deploy.yml`) runs the check `Typecheck, lint, test, build` on pull requests to `main` and `release/**`; deploys only on pushes to `main`.

### Commit messages: Conventional Commits
```
<type>(<optional scope>): <summary>

<optional body: what and why, wrapped at ~72 chars, bullets welcome>
```
- **type:** `feat` (new capability), `fix` (bug fix), `docs` (README, CLAUDE.md, docs/), `refactor` (no behaviour change), `style` (formatting), `test`, `chore` (version bumps, tooling, deps), `ci` (GitHub Actions).
- **scope** (optional): `app`, `pwa`, `workout`, `plan`, `food`, `progress`, `goals`, `checkin`, `onboarding`, `settings`, `domain`, `calendar`, `db`, `backup`, `data`, `design`, `deploy`, `readme`, `release`.
- **summary:** imperative mood ("add", not "added"), lowercase, no full stop, at most ~72 characters.
- **One logical change per commit.** Don't mix a feature with an unrelated fix. A phase is usually several commits.
- **No `Co-Authored-By` trailers or any other AI attribution** in commit messages or PR descriptions.
- **Breaking changes** (changed IndexedDB schema without migration, changed export/backup format, changed URL base path): add `!` after the type and a `BREAKING CHANGE:` line in the body.

Examples:
```
feat(workout): log sets with one tap and write-through storage
feat(calendar): derive split or full-body week from program start
fix(food): keep portion grams when switching serving unit
test(domain): cover deficit cap and stall to double progression
ci(deploy): build and publish to github pages on merge
chore(release): v0.4.0
feat(db)!: store dates as local yyyy-mm-dd strings

BREAKING CHANGE: older backups are converted on import.
```

### Versions and releases (Semantic Versioning)
| Bump | When |
|---|---|
| PATCH (0.4.**1**) | fixes only |
| MINOR (0.**5**.0) | each finished build phase or new feature |
| MAJOR (**1**.0.0) | v1.0.0 when Phase 9 ships; after that, breaking changes to storage or backup format |

Version lives in `package.json` (shown in Settings). To release (after the work branch's pull request has merged into the release branch):
1. `git switch release/<x.y.z> && git pull --ff-only`
2. Bump `package.json` version (`npm version <x.y.z> --no-git-tag-version`) and add a `## <x.y.z> (DD/MM/YYYY)` section at the top of `CHANGELOG.md` (move items from `## Unreleased`).
3. Commit `chore(release): v<x.y.z>`, push, open a pull request from `release/<x.y.z>` to `main`.
4. After merging, tag `main`: `git tag -a v<x.y.z> -m "kaya v<x.y.z>"` and push the tag.

### Documentation goes with the change
- `CHANGELOG.md`: one bullet per user-visible change under `## Unreleased`.
- `README.md` / `docs/*`: update in the same branch when behaviour, steps or formulas change.
- `CLAUDE.md`: update when conventions, stack or structure change.
- Dates DD/MM/YYYY; commands copy-paste ready in fenced blocks with a language.

### Things never to commit
- Personal data: backup exports (`kaya-*.json`), photos, CSV exports, screenshots with real data.
- Secrets: `.env*`, tokens, keys.
- Build output and caches: `node_modules/`, `dist/`, `coverage/`, `playwright-report/`, `test-results/`, `*.bak.*`.
- Windows line endings (`.gitattributes` enforces LF).

## Commands
- `npm run dev` — local dev server · `npm run build` — production build to `dist/`
- `npm test` / `npm run typecheck` / `npm run lint` / `npx playwright test`
- Deploy = merge a pull request into `main` (GitHub Actions publishes to Pages)
