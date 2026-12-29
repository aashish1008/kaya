# Training time and ab variety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** profile training time (onboarding, Settings, Today) and 3 ab exercises per full-body day at the same weekly total.
**Spec:** `docs/superpowers/specs/2026-12-29-training-time-abs-design.md`

## Global Constraints
DD/MM and 24-hour time; no emoji; 44 px targets; inputs ≥ 16 px; health copy informational; DATA_MODEL.md changed before the field; `src/domain` pure.

## Review Focus
1. Profiles and backups without `training_time` still load and restore.
2. Re-seed to programs v5 keeps the user's day edits (overrides).
3. Full-body week abs = 24 fractional sets (not above 25).
4. Tip shows only for ≥ 15:00 and only on an unfinished training day.
5. Onboarding resume keeps the chosen time.

### Task 1: data — programs v5
Test (`src/db/seed.test.ts` or a new `programsData.test.ts`): fb_a has plank, reverse_crunch, pallof_press at 2 sets each; fb_b has captains_chair_knee_raise, dead_bug, side_plank at 2 sets each; cardio_core is crunch 1 + side_plank 1; arms_abs_light cable_crunch 2; abs over a full-body week (A,B,A, core×2, light) = 24. Then edit data, bump version, update PROGRAM.md. Commit `feat(data): more ab variety on full-body days, same weekly total`.

### Task 2: profile field + onboarding + Settings
DATA_MODEL.md line; `profileSchema.training_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional()`; Draft gains `trainingTime` (default '19:00'); toResult/completeOnboarding write it. Tests: onboarding shows the question with Evening chosen and 19:00; choosing Morning sets 07:00; saved profile has the time; Settings row edits it; profile without the field parses. Commit `feat(onboarding): ask when you usually train`.

### Task 3: Today
`TodayWorkoutCard` shows "Planned for HH:MM" and the late-session caffeine tip (≥ 15:00) on an unfinished training day. Tests for both and for their absence (no time set; done day; 07:00). Commit `feat(today): show your training time and a late-session tip`.

### Task 4: docs, reviews, checks, PR
PRD (onboarding + Today), CHANGELOG. fitness-domain-reviewer (data), ui-reviewer (screens), full checks, PR into release/1.2.0.
