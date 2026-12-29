# Swap workout days Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Swap two workouts within one program week (this week only), never a done one; missed ones allowed.

**Architecture:** `schedule_override.kind` gains `'swapped'` (one row per date, `program_day_id` = workout now on that date, `to_date` = partner). `planWeek` applies it; pure `swapOptions` decides partners; `swapSessions` writes both rows in one transaction; a new screen `/plan/day/:date/swap` lists options; Today and Day detail link to it; Undo swap removes both rows.

**Tech Stack:** TypeScript, Dexie, zod, React 19, react-router, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-29-swap-workout-days-design.md`

## Global Constraints
- Same program week only; done never swappable; missed allowed; rest, skipped, moved-away, moved-onto-Sunday and already-swapped days not offered.
- No Dexie index change; DATA_MODEL updated before the schema enum.
- Dates shown DD/MM (weekday short + date, e.g. "Tue 30/12"); no emoji; 44 px targets.
- Conventional Commits; tests first.

## Review Focus
1. A day that becomes done after a swap can't be swapped again or undone (Undo swap hidden/refused once either is done).
2. Swapping today with a missed past day: today shows the missed workout to start; the past day shows today's original as missed.
3. Undo on either swapped date restores both dates.
4. The week planner stays consistent when a swap partner is also the target of a Sunday move (not offered).
5. Backup export/import keeps swap rows (enum accepted on import).

---

### Task 1: Week planner applies swaps (`src/lib/weekPlan.ts`)

**Files:** Modify `src/lib/weekPlan.ts`, `src/lib/weekPlan.test.ts`.

**Interfaces — Produces:** `Override.kind: 'moved' | 'skipped' | 'swapped'`; `PlanDay.swappedWith: LocalDate | null`; `swapOptions(week: PlanWeek, day: PlanDay): PlanDay[]`.

- [ ] **Step 1: failing tests** (split week 2 = Mon 21/12 … Sun 27/12, beginner_alt pattern as in existing tests):
  - overrides `[{date:'2026-12-21',kind:'swapped',program_day_id:'split_back_bi',to_date:'2026-12-22'},{date:'2026-12-22',kind:'swapped',program_day_id:'split_chest_tri',to_date:'2026-12-21'}]` → Mon dayId `split_back_bi`, swappedWith `2026-12-22`; Tue dayId `split_chest_tri`; statuses normal (today 21/12 → Mon 'today', Tue 'upcoming').
  - a finished session `{date:'2026-12-21', program_day_id:'split_back_bi'}` makes Mon 'done'.
  - `swapOptions` on Wed (today Wed 23/12, Mon missed, Tue done): returns Mon (missed) and Thu–Sat, not Tue (done), not Sun (rest), not Wed itself.
  - `swapOptions` on a done day → `[]`; on a swapped day → `[]`; a skipped day and a moved-away day are not offered; a day equal in dayId is not offered.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(calendar): swap two workouts within a week`.

### Task 2: Store swaps (`swapSessions`, `clearOverride`)

**Files:** Modify `docs/DATA_MODEL.md` (first), `src/db/schema.ts` (enum), `src/db/repos/plan.ts`; test `src/db/plan.test.ts`.

**Interfaces — Produces:** `swapSessions(db, a: LocalDate, b: LocalDate, today: LocalDate): Promise<void>` (loads the week, checks `swapOptions`, writes both rows in one `rw` transaction, throws `Error('These workouts can’t be swapped')` otherwise); `clearOverride(db, date)` on a swapped date also deletes the partner row; `canUndoSwap(week, day)` (pure, in weekPlan.ts): swapped and neither partner done.

- [ ] Failing tests: swap Mon↔Tue writes 2 rows and `loadWeek` shows them swapped; swapping with a done day throws and writes nothing; `clearOverride` on Tue removes both; a backup export → import round trip keeps both rows.
- [ ] Implement, pass, commit `feat(plan): save a workout swap and undo it`.

### Task 3: Swap screen + entry points

**Files:** Create `src/features/plan/SwapDayScreen.tsx`; modify `src/app/routes.tsx` (`plan/day/:date/swap`), `src/features/plan/DayDetailScreen.tsx` (link **Do a different workout**; status line "Swapped with Tue 30/12"; **Undo swap** when `canUndoSwap`), `src/features/today/TodayScreen.tsx` (link on the workout card), `src/features/plan/PlanScreen.tsx` (week row tag "Swapped"); test `src/features/plan/swapDay.test.tsx`.

Screen: SubScreen title "Do a different workout", eyebrow "Instead of <day name> · <Mon 21/12>"; list rows "<day name>" with sub "<Tue 22/12> · missed|upcoming|today"; tap → `swapSessions` → navigate to `/plan/day/<date>` (replace) with toast "Swapped with <Tue 22/12>" and Undo. No options → "No other workout this week can be swapped."

- [ ] Failing tests (Mon 21/12 split week, clock 21/12): Day detail shows **Do a different workout**; swap screen lists Back + Biceps · Tue 22/12 · upcoming and not Sunday; tapping it lands on Mon showing Back + Biceps and "Swapped with Tue 22/12"; **Undo swap** restores Chest + Triceps; with Mon's workout done, the link is absent. Today card link opens the swap screen.
- [ ] Implement, pass, commit `feat(plan): do a different workout today by swapping days`.

### Task 4: Docs, review, checks
- [ ] PRD Plan section line; CHANGELOG Unreleased bullet.
- [ ] ui-reviewer on the swap screen and changed Day detail / Today (screenshots 320 and 402 pt); fresh whole-branch review; fix Critical/Important.
- [ ] typecheck, lint, Prettier, vitest, build, e2e (Chromium locally). Commit, push, PR into `release/1.2.0` (stacked on #29).
