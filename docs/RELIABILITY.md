# Real calendar + resilience — non-negotiable requirements

The app must behave correctly on real dates, for months, through crashes, app kills, phone restarts, travel and iOS updates. Claude Code: treat every item here as an acceptance criterion with a test.

## 1. Calendar & time (never hard-code a date)
- **One clock.** All code gets "now" from `src/lib/clock.ts` (`now(): Date`, `today(): LocalDate`). Tests inject a fake clock. No `new Date()` anywhere else (add an ESLint rule).
- **Local calendar dates.** Use the device's current time zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`, Asia/Kolkata for me). A "day" is the local calendar day, not a 24-hour UTC window. Store dates as `YYYY-MM-DD` local strings and moments as epoch ms + the IANA zone they were recorded in. Use `date-fns` + `date-fns-tz` (or Temporal polyfill) — no hand-rolled date maths.
- **Display:** DD/MM/YYYY and weekday names (`Mon 21/12/2026`), 24-hour time. Week starts Monday.
- **Program weeks come from the real start date.** `programStart` = the Monday the user picks in onboarding (default: the coming Monday, or today if today is Monday). `weekIndex = floor(daysBetween(programStart, today) / 7) + 1`. Odd week → full-body week, even week → split week (from `programs.json` `week_pattern`). Full-body weeks alternate A-B-A / B-A-B by `ceil(weekIndex/2)` odd/even.
- **Today's session** = schedule lookup for today's weekday in the current week. Sunday = rest. If a session was moved, the moved instance wins.
- **Midnight rollover:** the Today screen re-computes on app foreground (`AppState` → active) and on a timer at local midnight. A workout that started before midnight stays dated to its start day.
- **Away for days:** opening the app after a gap shows missed sessions as "missed" (never silently "done"), offers "move to Sunday" only within the same week, and never shifts the whole plan.
- **Time-zone travel:** keep recorded dates as they were; new entries use the new zone. Never re-date history.
- **Real holidays are the user's business:** no hard-coded holidays; the "move to Sunday" option covers them.
- **Check-in** fires on the configured weekday (default Sunday) for the week just ended; if the app isn't opened that day, it shows on next open, once.
- **Reminders** use `expo-notifications` calendar triggers (weekday + hour + minute, repeats), rescheduled after every settings change and on app start (idempotent: cancel-all then schedule).
- **Tests:** fake clock at Mon 21/12/2026 07:00 Asia/Kolkata → week 2, split week, "Chest + Triceps". At Sun 20/12/2026 → week 1 rest day. At Mon 04/01/2027 → week 4 (split). At Sun 03/01/2027 → check-in for weeks 2–3. Leap years, year rollover (31/12 → 01/01), and a phone set to UTC must all pass.

## 2. Never lose data
- **Write-through logging:** each set, food entry and weight is committed to SQLite the moment it's tapped (single small transaction). No "save at the end" buffers.
- **In-progress workout survives anything:** `workout_session.ended_at IS NULL` = in progress. On launch, if one exists from the last 12 h, show "Resume workout?" with the sets already logged. Older ones → ask to finish or discard.
- **SQLite settings:** `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;` Wrap multi-row changes (finish workout, apply check-in, import) in one transaction.
- **Migrations:** versioned Drizzle migrations; before running any migration, copy the DB file to `backups/pre-migration-<version>-<date>.db`. A failed migration restores the copy and shows an error screen with "Export my data".
- **Automatic backups:** daily on first open, write a JSON export to the app's Documents folder (`backups/kaya-YYYY-MM-DD.json`, keep last 14). Documents is included in the iPhone's iCloud/device backup. Settings → "Export now" uses the share sheet (Files, iCloud Drive, email).
- **Import** validates the whole file (schema version + zod) before touching the DB, then replaces in one transaction. Never half-import.
- **Soft delete + undo:** deleting a set, food or measurement shows "Undo" for 5 s; rows have `deleted_at` and are purged after 30 days.
- **Photos:** stored in Documents/photos; DB keeps relative paths (absolute container paths change between installs/restores).

## 3. Never show nonsense
- **Validate every input** with zod at the form and repository layer: weight 30–250 kg, height 120–230 cm, waist 50–200 cm, set weight 0–500 kg, reps 0–100, food grams 1–3,000, kcal per 100 g 0–950. Two-reading measurements more than 2 cm apart → ask to re-measure.
- **Outlier guard:** a weigh-in > 3 % away from the trend asks "Is 87.2 kg right?" before saving.
- **Domain functions never throw on missing data:** return `{ ok: false, reason }` (e.g. "need 14 days of logs") and the UI shows the reason.
- **Calorie floor:** targets never go below BMR or below 1,500 kcal for an adult man; deficit never above 500 (from ALGORITHMS.md).

## 4. Never crash the whole app
- React error boundary per tab and per sheet, with "Try again" and "Export my data".
- Startup must succeed even if seed data, fonts or notifications fail; log and continue.
- No network calls at all in v1 (offline by design), so nothing can time out.
- Local error log: last 200 errors in a `diagnostics` table, exportable from Settings → "Send diagnostics" (share sheet). No third-party crash SDK.

## 5. Performance on a real phone
- Cold start < 2 s, tab switch < 100 ms, set tap → UI < 50 ms (optimistic update, then DB).
- Lists with `FlashList`; charts render at most 365 points (downsample older data).
- Food search over ≥ 2,000 foods in < 50 ms (SQLite FTS5 table).

## 6. Test plan (must pass before TestFlight)
- Unit: every `src/domain` and `src/lib/clock` function (jest, fake timers).
- Repository: in-memory SQLite, migrations up from v1, import/export round-trip equals original.
- End-to-end on a dev build with **Maestro** (`.maestro/*.yaml`): onboarding → start Chest + Triceps → log 3 sets → kill app → relaunch → resume → finish → summary shows sets. Add food → undo. Weigh-in outlier prompt. Change device date to Sun → check-in appears.
- Manual soak: use the app daily for 2 weeks on TestFlight before trusting check-in maths; compare the app's maintenance estimate against your own log.
