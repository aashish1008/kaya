# Swap workout days in a week — short design (v1.2.0)

Date: 29/12/2026. Branch `feat/swap-workout-days` (stacked on `feat/plate-cooking-guide`, PR #29; all into `release/1.2.0`).

## Intent
The plan says Chest + Triceps on Monday, but the user trained Back + Biceps. Kaya should follow what was done and keep the week whole: Back + Biceps on Monday, Chest + Triceps moved to Back + Biceps's day.

## Goals / rules (user, 29/12/2026)
- One-off, this week only: two days of the same program week swap their workouts.
- A **done** workout can never be swapped. A **missed** one (past, not done) can.
- Offered: days with a workout whose status is today, upcoming or missed. Not offered: done, rest, skipped, moved away, a session moved onto Sunday, or a day already swapped (undo that first).
- Undo swap while neither of the two is done.
- Progression is unchanged (it follows exercises, not days).

## Non-goals
Permanent reordering of the weekly schedule; swaps across weeks.

## Approaches
1. **Swap rows in `schedule_override` (chosen).** New `kind: 'swapped'`, one row per date: `program_day_id` = the workout now on that date, `to_date` = the partner date. Fits the existing moved/skipped model; the week planner and Today read it like the others. No new table; no index change.
2. Re-run with a "done as" link on the session. Only fixes the past, not the rest of the week.
3. Editable weekly schedule. Permanent, much bigger; not asked for.

## Design
- `src/lib/weekPlan.ts`: `Override.kind` adds `'swapped'`; `planWeek` puts a swapped date's `program_day_id` on it with its normal status and `swappedWith: <partner date>`. New pure `swapOptions(week, day, today)` returns the partner days allowed by the rules above.
- `src/lib/calendar.ts` (`sessionForDate`) and Today use the swapped workout for the date.
- `src/db/repos/plan.ts`: `swapSessions(db, a, b)` writes both rows in one transaction after re-checking the rules (neither done, same week, both allowed); `clearOverride` on a swapped date removes both rows.
- UI: Today's workout card and Day detail get **Do a different workout** → a screen listing the options ("Back + Biceps · Tue 30/12", missed ones say "missed") → tap one → swap → back to the day, which now shows the new workout to start. Plan shows **Swapped with Tue 30/12** on both days, and Day detail offers **Undo swap**.
- Docs: DATA_MODEL (`schedule_override.kind`), PRD Plan section, CHANGELOG.

## Left to the builder
Exact copy beyond the labels above; component layout; test files. Screens pass ui-reviewer.
