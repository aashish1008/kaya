# PRD — Kaya (personal gym + nutrition app)

> Free PWA edition: notifications and Apple Health are not available (see docs/PWA_EDITION.md); everything else applies.

**User:** one adult male, gym beginner (started 13/12/2026), Indian diet, iPhone, no Mac.
**Goal:** lose fat while building muscle (chest, arms, visible abs) with a plan that tells him exactly what to do each day, and shows honest progress.
**Non-goals (v1):** social features, accounts/login, cloud sync, Android release, AI coaching, barcode scanning, Apple Watch.

## Core loop
Open app → see today's workout and calories left → train (log sets) → log meals → weigh in → weekly check-in adjusts targets.

## Screens (see the design canvas, `docs/DESIGN.md`)

### 0. Onboarding (first launch only)
- Inputs: program start date (a Monday; default the coming Monday), name, date of birth, height (cm), current weight (kg), waist at navel (cm), neck (cm), activity level (5 options), diet type (veg / egg / non-veg), training days per week (3 default), when you usually train (morning / afternoon / evening → 07:00 / 13:00 / 19:00, adjustable; default evening 19:00, v1.2.0), gym equipment (machines, dumbbells, barbell, cables, pull-up bar — multi-select), workout length (45 / 60 / 75 / 90 min, default 60, includes warm-up and rests), dumbbell jump (default 2.5 kg).
- Output: calculated BMR, TDEE, calorie target, macro targets, starting level = Beginner, program = Full Body A/B. Show the numbers with "starting estimate" label; allow edit.
- Goals step: target weight, target waist, optional strength goal (exercise + kg × reps). App shows ETA from ALGORITHMS.md.
- Disclaimer screen: not medical advice; consult a doctor if you have a condition.

### 1. Today (tab)
- Header: day, week number, level, streak (weekly streak, lenient).
- Today's workout card (name, exercise list, est. minutes, Start). Rest day → shows steps/cardio target instead. With a training time set (v1.2.0): "Planned for 19:00", and for sessions from 15:00 a note to keep caffeine 6–8 h before bed (RESEARCH, Guest 2021). No meal-timing advice: timing barely matters (Helms 2014).
- Calorie ring (kcal left) + protein/carbs/fat bars.
- Trend weight (7-day) with weekly change; steps today (manual entry v1; HealthKit in phase 8).
- Quick actions: Log food, Weigh in.
- Weekly check-in banner on the check-in day (default Sunday).

### 2. Workout session (pushed from Today or Plan)
- Exercise at a time; swipeable. Shows sets × rep range, target RIR, rest.
- Per set row: last time (kg × reps), kg input, reps input, optional RIR, done tick (one tap). Pre-fill from the progression engine.
- Easier / harder variant chips → swap exercise for this session (and optionally forever).
- Progression hint card ("add 2.5 kg today" / "stay and add reps").
- Rest timer auto-starts on set done (compound 2:00, isolation 1:15), ±15 s, local notification when done if app backgrounded.
- Add warm-up sets (auto-calculated 50%×8, 70%×5, 85%×2 for first compound).
- Finish → summary: duration, total sets, volume (kg), PRs (estimated 1RM via Epley), notes. Saves session.

### 3. Plan (tab)
- Beginner schedule is **Mon–Sat, alternating weeks**: odd weeks full-body (A/B + cardio-core + light arms), even weeks two-body-part split (see PROGRAM.md). Segmented control "Wk · Full body" / "Wk · Split" shows both weeks; the current one is highlighted.
- "All workouts" screen: tabs Full body / Split / Upper-Lower / PPL, chips per session, each exercise with sets × reps, rest, muscles, easier/harder swap. Levels above current are viewable but marked locked until the level-up gate passes (user can override).
- Settings: training days (default Mon–Sat), week pattern (alternating / full body only / split only).
- Current week number; 7-day list with session names, status (done / today / upcoming / missed). A missed session can be moved to Sunday.
- Tap a day → session detail (exercises, sets, reps); edit/swap exercises.
- **Do a different workout** (v1.2.0, Today and session detail): swap today's (or any open day's) workout with another day of the same week, this week only. Done workouts never swap; missed ones can. Both days show "Swapped"; Undo swap while neither is done.
- **Edit day** (any session in any program): remove, add (suggested first, then by muscle, only exercises the user's equipment allows) and reorder exercises; "Reset to suggested". Removing warns when a muscle drops below its weekly minimum. Changes apply to every occurrence of that session; locked while that session's workout is in progress.
- Suggested sessions are fitted to the workout length (ALGORITHMS.md §17); the day shows "≈ m of N min".
- Exercise detail shows a 3D person doing one rep with the real equipment, the worked muscles highlighted (main red, helpers orange) and a legend; drag to turn him. Falls back to the 2D figure without WebGL; Reduce Motion shows start and finish.
- Weekly volume panel: fractional sets per muscle vs target band (chest, back, shoulders, biceps, triceps, quads, hamstrings, glutes, calves, abs).
- Deload weeks shown when scheduled or triggered.

### 4. Food (tab)
- Day picker. Totals: kcal, protein, carbs, fat, fibre vs targets (no red "over" warnings; neutral colours).
- Meals: Breakfast, Lunch, Snack, Dinner (+ custom). Each item: name, quantity, kcal, protein.
- Add food: search (local DB, fuzzy), recents, favourites, saved meals ("my usual breakfast"), quick-add (kcal + macros only), create custom food (per 100 g or per serving).
- Quantity entry: grams, or servings (roti = 40 g, katori = 150 g cooked, tsp oil = 5 g, egg = 50 g…), raw vs cooked toggle where relevant.
- Protein-per-meal hint (flag meals < 20 g protein).
- Copy yesterday's meal.

### 5. Progress (tab)
- Metric tabs: Weight (trend + raw), Waist, Body fat (Navy estimate, labelled ±3–4 %, likely low), Strength (est. 1RM for main lifts).
- Ranges (v1.2.0): 1M / 3M / 6M / 1Y / All / Custom dates, grouped by Day / Week / Month; a summary in words ("Down 1.2 kg in the last 3 months · about 0.4 kg a week"), tap a point to read it, and **How to read this**.
- Measurement grid with latest value and change: waist, neck, chest, arm, thigh, hips (optional).
- Add measurement form (each measured twice → app averages).
- Progress photos: front/side/back sets, compare two dates side by side; stored locally.
- PR list.

### 6. Me / Goals (tab)
- Targets (kcal, protein, steps, training days) with "why" explanations.
- Goals with progress bars and ETA; edit goals.
- Level and level-up checklist (weeks trained, attendance %, stalls, form self-check).
- Weekly check-in history (weight change, avg kcal, adherence, estimated TDEE, adjustment made).
- Settings: units fixed metric, check-in day, training time (v1.2.0; the workout reminder shows it), reminders (workout, weigh-in, log meals), equipment & increments, workout length, diet type, export data (JSON + CSV), import, reset.

## Weekly check-in (every 7 days)
Computes from ALGORITHMS.md: trend change %/week, avg logged kcal, logging adherence, back-calculated TDEE, recommendation (keep / −150 kcal / +150 kcal / "recomposition, no change" / "log more first"). User accepts or skips; snapshot saved.

## Acceptance criteria (v1)
- Everything in docs/RELIABILITY.md (real calendar, crash-safe logging, backups, validation, tests).
- Fully offline; cold start < 2 s on a recent iPhone.
- Logging a set ≤ 2 taps when pre-filled values are correct.
- Logging a recent food ≤ 3 taps.
- All domain functions unit-tested with the worked example from RESEARCH.md (80 kg, 175 cm, 30 y → BMR 1,749).
- Export produces complete data; import restores it.
- VoiceOver can complete: start workout, log a set, add food, add weight.
