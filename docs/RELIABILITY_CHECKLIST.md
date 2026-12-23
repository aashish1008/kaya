# Reliability checklist (v0.9.0, 23/12/2026)

Every item in `docs/RELIABILITY.md` and the iPhone and data-safety parts of `docs/PWA_EDITION.md`, checked against the PWA edition.

Status:
- **Done**: implemented, with the test that proves it.
- **Adapted**: PWA_EDITION.md replaces the native requirement with a web one.
- **Not possible**: a home-screen web app can't do it.
- **Open**: still to do before v1.0.0.

Unit tests run with `npm test`. End-to-end flows (`e2e/`) run in WebKit on an iPhone 15 viewport, on every pull request.

**Nothing here has been checked on a real iPhone yet.** That is Phase 9.

## 1. Calendar and time

| Requirement | Status | Where it is tested |
|---|---|---|
| One clock; no `new Date()` / `Date.now()` elsewhere | Done | ESLint `no-restricted-syntax` (`eslint.config.js`); `src/lib/clock.test.ts` "reads time only from the injected clock" |
| Local calendar days, stored `YYYY-MM-DD`, moments as epoch ms + zone | Done | `clock.test.ts` "uses the local calendar day, not the UTC day", "dates a moment in the zone it was recorded in" |
| Display DD/MM/YYYY, weekday names, 24-hour, week starts Monday | Done | `localDate.test.ts`; e2e checks "Mon 21/12/2026 · Week 2 · Split" |
| Program weeks from the real start date; odd full-body / even split; A-B-A / B-A-B | Done | `calendar.test.ts` (21/12 → week 2 split, Chest + Triceps; 20/12 → week 1 rest; 04/01 → week 4; A-B-A / B-A-B) |
| Today's session from the schedule; a moved session wins | Done | `calendar.test.ts` "the moved instance wins on the new day" |
| Midnight rollover: Today re-computes on foreground and at local midnight | Done (v0.9.0) | `src/lib/useToday.test.tsx` (foreground; timer at midnight across a year change) |
| A workout started before midnight stays on its start day | Done | `src/db/training.test.ts` |
| Away for days: missed sessions show as missed, move to Sunday only within the week, plan never shifts | Done | `weekPlan.test.ts` "missed (never silently done)"; `calendar.test.ts` "only moves to the Sunday of the same week" |
| Time-zone travel: history never re-dated | Done | rows store `tz`; `clock.test.ts` (zone of record) |
| No hard-coded holidays | Done | nothing in code; "move to Sunday" covers them |
| Check-in on the configured weekday; a missed one shows once on next open | Done | `calendar.test.ts`; `today.test.tsx` "opens by itself once"; e2e "on check-in Sunday the weekly check-in appears" |
| Reminders as scheduled notifications | Not possible | No push in a free home-screen web app (PWA_EDITION.md). Settings lists suggested times to set in the iPhone Clock or Reminders app (`settings.test.tsx`). |
| Leap years, 31/12 → 01/01, phone set to UTC, DST | Done | `calendar.test.ts`, `clock.test.ts` |

## 2. Never lose data

| Requirement | Status | Where it is tested |
|---|---|---|
| Write-through: each set, food and weight saved on tap | Done | `training.test.ts` "every set is written the moment it is tapped"; e2e reads IndexedDB before "killing" the app |
| In-progress workout survives the app being closed; resume within 12 h, finish/discard after | Done | `training.test.ts`; e2e "log sets, reload, resume, finish, summary" |
| Multi-row changes in one transaction (finish workout, check-in, import) | Done | `training.test.ts` "or not at all"; `weekly.test.ts`; `backup.test.ts` |
| SQLite WAL / foreign keys | Adapted | IndexedDB (Dexie) transactions instead |
| Snapshot before every schema upgrade; a failed upgrade leaves the data untouched | Adapted / Done | `backup_snapshots` table, last 3 kept (`migrations.test.ts`). A failed upgrade now shows the storage error screen (`StorageError.test.tsx`). |
| Automatic daily backup to Documents | Adapted | A web app can't write to Files by itself. **Back up now** on Today on check-in day or after 8 days, and in Settings, with "Last backup" (amber after 8 days). `today.test.tsx`, `settings.test.tsx`, `backupStatus.test.ts` |
| Import validates the whole file first, then replaces in one transaction | Done | `backup.test.ts` "one bad row → nothing imported"; e2e export → change → import equals the original |
| Soft delete + 5 s Undo; purge after 30 days | Done | `repos.test.ts`; e2e "add food, then Undo removes it" |
| Photos survive reinstall/restore | Adapted | JPEG bytes in IndexedDB; separate photos zip in the backup (`backup.test.ts`) |
| Ask iOS to keep storage (`navigator.storage.persist()`), shown in Settings | Done | `persistentStorage.test.ts`; Settings "Storage" line |
| Never `localStorage` for data | Done | Only Dexie is used |

## 3. Never show nonsense

| Requirement | Status | Where it is tested |
|---|---|---|
| zod limits: weight 30–250 kg, height 120–230 cm, waist 50–200 cm, set 0–500 kg, reps 0–100, food 1–3,000 g, kcal/100 g 0–950 | Done | `repos.test.ts` "rejects out-of-range values"; `training.test.ts` "rejects impossible sets" |
| Two readings more than 2 cm apart → measure again | Done | `body.test.ts`; `progress.test.tsx` |
| Weigh-in more than 3 % off the trend → "Is … right?" | Done | `progress.test.tsx`; e2e outlier flow. **v0.9.0 fix:** Save waits for earlier weigh-ins to load, so a fast tap can't skip the question. |
| Domain functions never throw on missing data (`{ ok: false, reason }`) | Done | `src/domain/*.test.ts` |
| Calories never below BMR or 1,500 kcal; deficit never over 500 | Done | `macros.test.ts`, `checkin.test.ts`, `weekly.test.ts` |

## 4. Never crash the whole app

| Requirement | Status | Where it is tested |
|---|---|---|
| Error boundary per tab and sheet, with Try again and Export my data | Done (v0.9.0) | `ErrorBoundary.test.tsx`. Boundaries wrap each tab, each pushed screen, setup, ConfirmSheet and the weigh-in sheet. |
| Startup succeeds even if seed data or fonts fail | Done | `startup.test.ts` "carries on when seeding fails" |
| Storage can't open at all | Done (v0.9.0) | `StorageError.test.tsx` |
| No network calls | Done | e2e "no external requests" (every request stays on the app's own origin) |
| Local error log, last 200, exportable | Done | `repos.test.ts` "keeps the last 200 errors"; **Settings → Send diagnostics** (v0.9.0, `settings.test.tsx`) |

## 5. Performance

| Requirement | Status | Where it is tested |
|---|---|---|
| Cold start < 2 s, tab switch < 100 ms, set tap → UI < 50 ms | Open | Not measured on a phone yet (Phase 9). Set taps update the screen at once and save in the background. |
| Long lists virtualised | Adapted | Lists are short (a day's food, one week); no virtualisation needed yet |
| Charts at most 365 points | Done | `trend.test.ts` (downsample); `TrendChart` uses it |
| Food search over 2,000 foods < 50 ms | Done | `foodSearch.test.ts` "searches 2,000 foods in well under a frame" |

## 6. Test plan

| Requirement | Status | Where it is tested |
|---|---|---|
| Unit tests for every `src/domain` and `src/lib/clock` function | Done | `npm test` |
| Repository tests: migrations from v1, export/import round trip | Done | `migrations.test.ts`, `backup.test.ts` |
| End-to-end (Maestro → Playwright WebKit): setup → Chest + Triceps → log sets → kill → resume → finish → summary | Done (v0.9.0) | `e2e/flows.spec.ts`. Setup runs through the real screens; a reload plays the part of the killed app. |
| End-to-end: add food → Undo; weigh-in outlier; Sunday → check-in; export → import | Done (v0.9.0) | `e2e/flows.spec.ts` (fixed clock in Asia/Kolkata) |
| Manual soak: 2 weeks of daily use before trusting the check-in maths | Open | Phase 9, on the iPhone |

## PWA_EDITION.md: iPhone specifics

| Requirement | Status | Where it is tested |
|---|---|---|
| Manifest: name, standalone, `./` start and scope, `#0E0F11`, icons (192/512, maskable, 180 apple-touch) | Done | e2e "serves the manifest with the iOS settings" |
| iOS meta tags, `viewport-fit=cover`, safe-area padding | Done | `index.html`; layouts use `env(safe-area-inset-*)` |
| Launch images (lime barbell on #0E0F11) | Done (v0.9.0) | `public/splash/`, from `scripts/make-splash.mjs`; one per iPhone size |
| One-time "Add to Home Screen" guide when not installed | Done | `InstallGuide.test.tsx`; e2e |
| `inputmode="decimal"`, 16 px inputs, 44 px targets, no hover-only UI | Done | ui-reviewer passes for each phase |
| Screen Wake Lock during a workout, re-requested on return | Done | `src/lib/device.ts` `useWakeLock` |
| Rest timer from a stored end time, correct after backgrounding; sound at 0 after a tap unlocks audio | Done | `workout.test.tsx` rest timer tests |
| Update banner "New version ready — Reload", never reloads by itself | Done | `UpdatePrompt.tsx` (reload only on tap) |
| Reduce Motion respected | Done | `src/theme/global.css`; the 3D view shows start and finish poses |
