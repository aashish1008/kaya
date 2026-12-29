# Training program (seed data in `data/programs.json`, exercises in `data/exercises.json`)

## Beginner — alternating weeks, Mon–Sat (user's choice)
Odd weeks = **full-body week**, even weeks = **two-body-part (split) week**. Sunday = rest + weigh-in/measurements.
Weeks 1–4: RIR 3–4, learn technique, machines first. Weeks 5–12: RIR 1–3. Same exercise in both weeks shares one progression state (e.g. machine chest press).

| | Mon | Tue | Wed | Thu | Fri | Sat |
|---|---|---|---|---|---|---|
| Full-body week (1, 5, 9…) | Full Body A | Cardio + core | Full Body B | Cardio + core | Full Body A | Arms + abs (light) |
| Full-body week (3, 7, 11…) | Full Body B | Cardio + core | Full Body A | Cardio + core | Full Body B | Arms + abs (light) |
| Split week (2, 4, 6…) | Chest + Triceps | Back + Biceps | Legs + Abs | Shoulders + Abs | Chest + Triceps (2) | Back + Biceps (2) |

**Chest order on split weeks (user's choice, 22/12/2026):** fly first (pec-deck), then the incline press, then the flat press; dumbbells on the first chest day, barbell (safety pins set) on the second. Doing the fly first pre-tires the chest, so press weights start a little lower; set counts are unchanged. The flat presses use double progression (add reps, then weight), because a pre-tired third press would stall quickly on linear.

Weekly fractional sets (indirect = 0.5), computed from programs.json — full-body week (A-B-A): chest 11, back 10.5, biceps 15.5, triceps 15.5, front delts 8.5, quads 6, hamstrings 3, abs 24. Split week: chest 20, back 18, biceps 17, triceps 15.5, front delts 9, rear delts 9, quads 5, hamstrings 5, calves 3, abs 9. Two-week average: chest ~15, arms ~16, back ~14 — above the beginner 6–10 band, matching the user's chest/arms priority. Legs are deliberately low (quads ~5.5, hamstrings ~4); the app should show this and offer adding a leg exercise. Keep RIR ≥ 2 on split weeks and cut one set per exercise if sleep, soreness or performance drops (deload rule §13).

### Split week sessions
| Session | Exercises (sets × reps, rest) |
|---|---|
| Chest + Triceps | Pec-deck 3×12–15 (1:15) · Incline DB press 3×8–12 (2:00) · Flat DB bench press 3×8–12 (2:00) · Rope pushdown 3×10–15 (1:15) · Overhead cable extension 2×10–15 (1:15) |
| Back + Biceps | Lat pulldown 3×8–12 · Seated cable row 3×8–12 · One-arm DB row 2×10–12 · Cable curl 3×10–15 · Hammer curl 2×10–15 |
| Legs + Abs | Leg press 3×8–12 · DB RDL 3×8–12 · Leg extension 2×12–15 · Leg curl 2×12–15 · Calf raise 3×10–15 · Captain's-chair knee raise 3×8–15 |
| Shoulders + Abs | Seated DB shoulder press 3×8–12 · DB lateral raise 3×12–20 · Face pull 3×15–20 · Cable crunch 3×10–15 · Plank 3×20–40 s |
| Chest + Triceps (2) | Pec-deck 3×12–15 (1:15) · Incline barbell press 3×8–12 (2:30) · Flat barbell bench press 3×8–12 (2:30) · Assisted dip 2×8–12 (1:30) · Overhead cable extension 2×10–15 (1:15) |
| Back + Biceps (2) | Assisted pull-up 3×6–10 · Chest-supported row 3×8–12 · Reverse pec-deck 2×15–20 · Incline DB curl 3×10–15 · EZ-bar curl 2×8–12 |

### Full-body week extras
- **Cardio + core** (Tue/Thu): incline walk or bike 30–40 min easy, crunch 1×10–15, side plank 1×20–40 s (v1.2.0: lighter, since full-body days now carry more ab work).
- **Arms + abs (light)** (Sat): cable curl 3×12–15, rope pushdown 3×12–15, hammer curl 2×10–15, cable crunch 2×10–15 — RIR 3, keep it easy so Monday is fresh.

### Full-body workouts

**Session A**
| # | Exercise | Sets × reps | Rest | Progression |
|---|---|---|---|---|
| 1 | Machine chest press *(or DB bench press)* | 3 × 8–12 | 2:00 | linear |
| 2 | Lat pulldown | 3 × 8–12 | 2:00 | linear |
| 3 | Leg press *(or goblet squat)* | 3 × 8–12 | 2:30 | linear |
| 4 | Seated DB shoulder press | 2 × 8–12 | 1:30 | double |
| 5 | Cable curl | 2 × 10–15 | 1:15 | double |
| 6 | Rope pushdown | 2 × 10–15 | 1:15 | double |
| 7 | Plank | 2 × 20–40 s | 1:00 | time |
| 8 | Reverse crunch | 2 × 8–15 | 1:00 | double |
| 9 | Pallof press | 2 × 10–15 each side | 1:00 | double |

**Session B**
| # | Exercise | Sets × reps | Rest | Progression |
|---|---|---|---|---|
| 1 | Incline DB press | 3 × 8–12 | 2:00 | linear |
| 2 | Seated cable row | 3 × 8–12 | 2:00 | linear |
| 3 | DB Romanian deadlift | 3 × 8–12 | 2:30 | linear |
| 4 | Pec-deck *(or cable fly)* | 2 × 12–15 | 1:15 | double |
| 5 | Incline DB curl | 2 × 10–15 | 1:15 | double |
| 6 | Overhead cable triceps extension | 2 × 10–15 | 1:15 | double |
| 7 | Captain's-chair knee raise | 2 × 8–15 | 1:00 | double |
| 8 | Dead bug | 2 × 8–12 | 1:00 | double |
| 9 | Side plank | 2 × 20–40 s each side | 1:00 | time |

Weekly fractional sets ≈ chest 8–9, back 9, biceps ~7.5, triceps ~7.5, quads 6–9, abs 18 on the full-body days (v1.2.0: three ab exercises × 2 sets per session for variety; with the core and light days the full-body week stays at 24).
Off days: 8k+ steps, 2 × LISS 30–45 min (incline walk / bike).

## Intermediate — Upper/Lower 4×/week (+ optional Arms & Abs day)
Mon Upper-Strength · Tue Lower-Strength · Thu Upper-Volume · Fri Lower-Volume · (Sat Arms+Abs optional). Deload every 5–6 weeks.

| Day | Exercises (sets × reps) |
|---|---|
| Upper-Strength | BB bench 4×5–8 · chest-supported row 4×6–10 · seated DB OHP 3×6–10 · weighted/assisted pull-up 3×6–10 · EZ curl 3×8–12 · close-grip bench 3×6–10 |
| Lower-Strength | Back squat 4×5–8 · BB RDL 3×6–10 · leg curl 3×10–15 · standing calf raise 3×10–15 · cable crunch 3×10–15 |
| Upper-Volume | Incline DB press 3×8–12 · cable fly 3×12–15 · lat pulldown 3×10–12 · one-arm DB row 3×10–12 · cable lateral raise 3×12–20 · incline DB curl 3×10–15 · overhead extension 3×10–15 |
| Lower-Volume | Leg press 3×10–15 · Bulgarian split squat 3×8–12 · leg extension 3×12–15 · seated leg curl 3×12–15 · hanging leg raise 3×8–15 |
| Arms+Abs (opt.) | Dip 3×8–12 · Bayesian cable curl 3×12–15 · rope pushdown 3×12–15 · hammer curl 2×10–15 · ab wheel 3×8–12 |

## Advanced — PPL × 2 (6 days) or U/L/PPL hybrid (5 days)
4–6 week blocks: start at the low end of volume, add 1–2 sets/week to priority muscles (chest, arms, abs), RIR 3 → 0, then deload.

| Day | Exercises |
|---|---|
| Push A | BB bench 4×5–8 · incline DB 3×8–12 · pec-deck 3×12–15 · cable lateral 4×12–20 · overhead extension 3×10–15 |
| Pull A | Deadlift or rack pull 3×4–6 · weighted chin-up 3×6–10 · chest-supported row 3×8–12 · face pull 3×15–20 · BB curl 3×8–12 |
| Legs A | Back squat 4×5–8 · RDL 3×8–10 · leg extension 3×12–15 · calf raise 4×10–15 · ab wheel 3×8–12 |
| Push B | Seated OHP 4×6–10 · DB bench 3×8–12 · weighted dip 3×8–12 · lean-away lateral 3×12–20 · rope pushdown 3×12–15 |
| Pull B | Lat pulldown 4×10–12 · one-arm row 3×10–12 · reverse pec-deck 3×15–20 · incline DB curl 3×10–15 · hammer curl 3×10–15 |
| Legs B | Leg press 4×10–15 · Bulgarian split squat 3×8–12 · lying leg curl 3×10–15 · hanging leg raise 3×8–15 · cable crunch 3×10–15 |

## Swaps (easier ↔ harder) — the Workout screen chips use these
Chest press: knee push-up → push-up → machine press → DB bench → BB bench → paused bench.
Upper chest: incline machine → incline DB → incline BB. Fly: pec-deck → cable fly → DB fly. Dips: assisted → bodyweight → weighted.
Vertical pull: lat pulldown → assisted pull-up → negatives → pull-up/chin-up → weighted.
Row: seated cable → chest-supported → one-arm DB → BB row.
Biceps: cable curl → DB curl → EZ/BB curl; long-length: incline DB, Bayesian cable.
Triceps: pushdown → overhead extension → skull crusher → close-grip bench → weighted dip.
Abs: dead bug → plank → side plank → long-lever plank; crunch → reverse crunch → cable crunch; knee raise → hanging knee raise → hanging leg raise → toes-to-bar; ab wheel (knees) → ab wheel (full); Pallof press (anti-rotation, cable; without cables swap for dead bug or side plank).
Legs: leg press / goblet squat → Smith squat → back squat → front squat; DB RDL → BB RDL → deadlift.
