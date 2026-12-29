# Training time and ab variety — design (v1.2.0)

Date: 29/12/2026. Branch `feat/training-time-abs` (stacked on `fix/exercise-animation-accuracy`, PR #33). Approved in conversation 29/12/2026 ("yes go ahead"; abs: "Same total, more variety").

## Intent
The user trains in the evening (usually after 18:30–19:30) and wants Kaya to know it. Full-body days have only one ab exercise each; they want more variety.

## Training time
- **Profile** gains `training_time` ("HH:MM", local, nullable; not indexed, so no Dexie version bump). Older profiles and backups without it read as null.
- **Onboarding**, Activity and diet step: "When do you usually train?" with Morning / Afternoon / Evening chips. These set a time of 07:00, 13:00 or 19:00, which the user can adjust with a time field. The default is Evening, 19:00.
- **Settings**: a "Training time" row that edits the same value.
- **Today**, on a training day not yet done: "Planned for 19:00" on the workout card. When training starts at 15:00 or later, a one-line tip: "Late session: if you use caffeine, have it at least 6–8 h before bed."
- **Evidence**: RESEARCH.md says meal timing barely matters (Helms 2014), so a fixed "eat at 17:00" tip is **not** added. That replaces the earlier idea in the conversation. The caffeine line is from RESEARCH (Guest 2021).
- Nothing else changes: the program day, calendar and reminders are unaffected (a PWA has no notifications).

## Abs: same weekly total, more variety (beginner program)
| Day | Before | After |
|---|---|---|
| Full Body A | plank 3 | plank 2 · reverse crunch 2 · Pallof press 2 |
| Full Body B | captain's chair knee raise 3 | captain's chair 2 · dead bug 2 · side plank 2 |
| Cardio + core (×2) | dead bug 3 · side plank 3 | crunch 1 · side plank 1 |
| Arms + abs (light) | cable crunch 3 | cable crunch 2 |

Full-body week (A-B-A): 6 + 6 + 6 + 2 + 2 + 2 = **24 sets**, the same as before and under the §11 "very high" flag of 25. Abs are 8–15 reps or 20–40 s, rest 60 s, RIR 2, double progression. Split weeks and the other programs are unchanged. `programs.json` goes to v5, and the re-seed keeps user overrides. PROGRAM.md tables and volume line are updated.

## Approaches
1. Profile field + Today copy (chosen): small, honest, and reversible.
2. Time-based reminders: not possible in a PWA on iOS without push.
3. Meal schedule built around training time: rejected, because the evidence says timing barely matters.

## Left to the builder
Exact layout of the chips and time field, wording within DESIGN.md, test layout. fitness-domain-reviewer checks data/programs.json, ui-reviewer checks the screens.
