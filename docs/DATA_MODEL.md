> **PWA edition:** implement these tables with Dexie (IndexedDB), same names and fields; "SQLite"/"Drizzle" below apply to the later native edition.

# Data model — SQLite via Drizzle (`src/db/schema.ts`)

Local-only. All ids are text UUIDs (`expo-crypto` randomUUID). Dates `YYYY-MM-DD` text; timestamps integer epoch ms.

## Profile & targets
```
profile(id PK, name, birth_date, sex 'male', height_cm real, activity_level int 1-5,
        diet_type 'veg'|'egg'|'nonveg', training_days int, checkin_weekday int 0-6,
        db_increment_kg real default 2.5, bb_upper_increment_kg real default 2.5,
        bb_lower_increment_kg real default 5, machine_increment_kg real default 5,
        level 'beginner'|'intermediate'|'advanced', level_started_on date,
        created_at, updated_at)

targets(id PK, effective_from date, kcal int, protein_g int, carbs_g int, fat_g int,
        fibre_g int, steps int, tdee_estimate int, reason text)   -- history; latest effective row wins

goal(id PK, kind 'weight'|'waist'|'bodyfat'|'strength'|'custom', label,
     exercise_id FK null, target_value real, target_reps int null, start_value real,
     start_date date, target_date date null, achieved_on date null, archived int)
```

## Training
```
exercise(id PK, name, primary_muscle, secondary_muscles json, equipment, mechanic 'compound'|'isolation',
         easier_id FK null, harder_id FK null, cues text, is_custom int)

program(id PK, name, level, days_per_week int, notes)
program_day(id PK, program_id FK, day_index int, name)                  -- e.g. "Full Body A"
program_exercise(id PK, program_day_id FK, order_idx int, exercise_id FK,
                 sets int, rep_min int, rep_max int, target_rir int,
                 rest_sec int, progression 'linear'|'double', is_time_based int)

schedule(id PK, program_id FK, start_date date, week_pattern json)     -- from programs.json week_pattern: odd week = full-body map, even week = split map; "fb_a|fb_b" = first option on weeks 1,5,9…, second on 3,7,11…

workout_session(id PK, program_day_id FK null, date, started_at, ended_at,
                name, notes, is_deload int, bodyweight_kg real null)
set_log(id PK, session_id FK, exercise_id FK, set_idx int, is_warmup int,
        weight_kg real, reps int null, seconds int null, rir int null,
        completed int, completed_at)
exercise_state(exercise_id PK, current_weight_kg real, current_rep_target int,
               consecutive_stalls int, consecutive_misses int, mode 'linear'|'double',
               updated_at)                                             -- progression engine memory
```

## Nutrition
```
food(id PK, name, aliases text, category, basis 'per100g'|'perServing',
     kcal real, protein_g real, carbs_g real, fat_g real, fibre_g real null,
     serving_name text null, serving_g real null, state 'raw'|'cooked'|'na',
     source 'IFCT2017'|'NVIF'|'INDB'|'USDA'|'LABEL'|'USER', verified int, is_favourite int)

meal_template(id PK, name)                   meal_template_item(id PK, template_id FK, food_id FK, grams real)

food_log(id PK, date, meal 'breakfast'|'lunch'|'snack'|'dinner'|text, food_id FK null,
         name_snapshot, grams real, kcal real, protein_g real, carbs_g real, fat_g real,
         fibre_g real, logged_at)            -- snapshot macros so later food edits don't rewrite history
```

## Body
```
weight_log(id PK, date UNIQUE, weight_kg real, logged_at)
measurement(id PK, date, waist_navel_cm real, neck_cm real, chest_cm real, arm_cm real,
            thigh_cm real, hips_cm real, notes)          -- each value = mean of two readings (UI enforces)
photo(id PK, date, pose 'front'|'side'|'back', flexed int, file_uri text)
steps_log(id PK, date UNIQUE, steps int, source 'manual'|'healthkit')
supplement_event(id PK, date, kind 'creatine_start'|'creatine_stop'|'illness'|'high_sodium'|'other', note)
```

## Check-ins
```
weekly_checkin(id PK, week_start date, trend_start real, trend_end real, pct_change real,
               avg_kcal real, days_logged int, tdee_backcalc real, tdee_used real,
               waist_change_cm real null, recommendation text, accepted int, created_at)
```

## Indexes
`set_log(session_id)`, `set_log(exercise_id, completed_at)`, `food_log(date)`, `weight_log(date)`, `measurement(date)`.

## Export format
`kaya-export-YYYYMMDD.json` = `{version, exported_at, tables: {<table>: rows[]}}`; plus CSVs for weight, measurements, sets, food_log.

## PWA edition (Dexie) — changes and additions (Phase 2, 21/12/2026)
The PWA implements every table above in `src/db/` with the same names and fields, plus the following.

**Added fields**
- `profile.equipment` (json list of `machines`, `dumbbells`, `barbell`, `cables`, `pullup_bar`): the gym equipment chosen in onboarding (PRD screen 0); used to pick exercise variants. Added in Phase 3; not indexed, so no schema version bump.
- `profile.training_time` ("HH:MM" local, nullable, v1.2.0): when the user usually trains, asked in onboarding and editable in Settings; shown on Today and in the Settings reminders. Not indexed, so no schema version bump; profiles and backups without it read as not set.
- `program.week_pattern` (json, null): copied from `programs.json` so onboarding can create the `schedule` row (which needs the start date).
- `program_day.cardio` (json, null): e.g. `{kind: 'liss', minutes: [30, 40], modes: [...]}` for "Cardio + core" days.
- `program_exercise.is_time_based` is copied from the exercise (`exercise.is_time_based` in `exercises.json`). Ids: `program_exercise.id = <program_day_id>:<order_idx>`.
- `food.check_note` (text, null): the seed file's note on what to verify (e.g. "4P+4C+9F=37 vs kcal 30").
- `food.is_seed` (int): 1 for rows from `foods.json`. Seed foods have stable ids `food_<slug of name>`; `aliases` comes from `foods.json` (comma-separated other names, e.g. "dahi, yogurt"), empty when none.
- `exercise.is_time_based` (int): from `exercises.json`.
- `deleted_at` (epoch ms, null) on `set_log`, `food_log`, `measurement`, `weight_log` and `photo`: soft delete with 5 s undo, purged after 30 days.
- `tz` (IANA zone) on `workout_session`, `food_log`, `weight_log` and `measurement`: the zone the moment was recorded in, so history is never re-dated.
- `photo`: no `file_uri`. Instead `mime` (text), `bytes` (ArrayBuffer, compressed JPEG, long edge 1080 px), `width` and `height`. ArrayBuffers are used rather than Blobs because older iOS Safari fails to store Blobs in IndexedDB.

**Added in Phase 4 (schema version 2, 22/12/2026)**
- `workout_session.feel` ('easy'|'right'|'hard', null): the "How did it feel?" answer on the workout summary.
- `exercise.cues` is filled from `exercises.json` (`cues`: short how-to steps, newline-separated).
- `exercise.howto` (json, v0.5.1): the full how-to from `exercises.json`: `{setup: string[], steps: string[], breathe: string, mistakes: string[], feel: string}`. Shown on Exercise detail with a line animation (`src/features/exercise/motions.ts`, one motion per exercise id).
- `exercise.load` ('external'|'bodyweight'|'added'|'assisted'|'time'): how the exercise is loaded, explicit in `exercises.json` rather than guessed from `equipment`. `external` = a weight you choose (starting-weight flow); `bodyweight` = reps only (captain's chair and ab wheel included); `added` = weight added to bodyweight, starting at 0 kg (weighted dip and pull-up); `assisted` = machine help, where progress means less help and the starting flow begins at the most help; `time` = holds in seconds.
- `exercise_setting.lightest_kg` is the starting setting: the lightest weight for `external` exercises, the **most help** for `assisted` ones.
```
schedule_override(id PK, date date, kind 'moved'|'skipped'|'swapped', program_day_id FK, to_date date null, created_at)
    -- a session moved to Sunday of the same week (to_date) or skipped; one row per original date
    -- 'swapped' (v1.2.0): two days of one week swap workouts; one row per date, program_day_id =
    --   the workout now on that date, to_date = the other date; written and removed in pairs
program_exercise_override(program_exercise_id PK, exercise_id FK, created_at)
    -- "Always use this in the plan" swaps; the plan shows exercise_id instead of the original
exercise_setting(exercise_id PK, lightest_kg real, updated_at)
    -- the lightest setting on the machine / smallest dumbbell, asked once per exercise
program_day_custom(program_day_id PK, items json, updated_at)        -- v0.5.2: the user's own version of a day
```
`meta.units` = `{length: 'cm'|'in', weight: 'kg'|'lb', height?: 'cm'|'ft'|'in'}` (entry only; storage and display stay metric). `height` (v1.1.0) is the height field's own choice: `ft` = feet + inches, converted to cm (0.1 cm).
`meta.rest_timer` = `{session_id, exercise_id, ends_at, total_sec}` so the rest timer survives the app closing.

**Added tables**
```
meta(key PK, value json)                                     -- seed_version, last_backup_at, persisted, …
diagnostics(id PK, at, level 'error'|'warn', message, stack, context json)   -- last 200 kept
backup_snapshots(id PK, created_at, from_version int, to_version int, data json)  -- pre-upgrade copy; last 3 kept
```

**Indexes (Dexie)**: as above, plus `workout_session(started_at, date)`, `targets(effective_from)`, `program_day(program_id)`, `program_exercise(program_day_id)`, `food(name, is_favourite)`, `meal_template_item(template_id)`, `photo(date)`, `steps_log(&date)`, `supplement_event(date)`, `weekly_checkin(week_start)`, `diagnostics(at)`, `backup_snapshots(created_at)`. `weight_log.date` is unique (`&date`).

**Export (PWA_EDITION.md wins over the line above)**
- JSON: `kaya-YYYY-MM-DD.json` = `{app: 'kaya', version: <schema version>, exported_at, tables}`. It holds every table except `backup_snapshots`, and `photo` rows without their bytes.
- Photos: `kaya-photos-YYYY-MM-DD.zip` with one JPEG per photo plus `photos.json` (the photo rows).
- CSV: `kaya-weight-…`, `kaya-measurements-…`, `kaya-sets-…` and `kaya-food-…`, each with dates as YYYY-MM-DD.
- Import checks the app name, schema version and every row (zod) before it touches the database, then replaces all user tables in one transaction. Seed rows come back from the file too.

**v0.5.2 (22/12/2026), schema version 3**
- `program_day_custom`: the user's own version of a program day. `items` is the ordered list `[{exercise_id, sets, rep_min, rep_max, target_rir, rest_sec, progression, is_time_based}]` (1–15 items, sets 1–6). When a row exists it replaces that day's seeded `program_exercise` rows everywhere; re-seeding never touches it; Reset deletes it. Exported and imported with backups; older backups simply have none.
- `meta.session_minutes`: workout length, 45 | 60 | 75 | 90 (default 60). Suggested days are fitted to it (ALGORITHMS §17); customised days are not.

**v0.6.0 (food logging)**
- `food.units` (json list `[{name, g}]`, 0–8, default empty): household units for the portion screen, e.g. paneer `cube 20 g`, `katori 100 g`; raw dal `1 katori cooked ≈ 30 g`. Grams per one unit. Seeded from `foods.json` (`units`), editable on custom foods. Not indexed, so no schema version bump; older rows and backups read as an empty list. The portion screen always offers grams first, then these units, then `serving_name`/`serving_g` if not already listed (ALGORITHMS §18).
- `meal_template_item.position` (int, default 0): order of the foods within a saved meal, so it logs and shows in the order it was saved. Not indexed; older rows read as 0.
- `food.source` adds `'INDB'` (Indian Nutrient Databank 2024, recipe-based values for home dishes such as dal tadka, sabzis and curries). INDB works from raw ingredient weights without cooking losses, so thick home versions are denser than listed; every INDB food is `verified = 0` with a note saying so. `foods.json` v2 holds 164 foods; where each value came from is in `docs/FOOD_SOURCES.md`.
- Carbohydrate follows the source: IFCT and INDB report available carbohydrate (fibre excluded), USDA reports carbohydrate by difference (fibre included). The difference matters only for fibre-rich foods.

**v0.8.0 (Today, Goals, check-in)**
- `schedule` can have more than one row: moving up a level adds the next program's row starting next Monday. The row in force on a date is the latest one started on or before it; the first row's `start_date` is the program and diet start, which check-in windows count from.
- `weekly_checkin.week_start` = check-in date − 6, used as the key: the check-in date is `week_start + 6` whatever the check-in weekday, and there is one row per check-in. (The food numbers in the row, `days_logged` and `avg_kcal`, cover the 7 full days before the check-in date.) `trend_start` is the trend 7 days before the check-in. `recommendation` holds the message shown; `accepted` 1 = Accept, 0 = Keep current.
- `targets.reason` for a check-in row reads `Check-in YYYY-MM-DD: <recommendation>`; one targets row per `effective_from` day (a second accept the same day replaces it).
- `supplement_event` rows are written from the check-in (`creatine_start`, `illness`, `high_sodium`), dated to the check-in day.
- `steps_log`: one manual row per date, entered from Today.
- `meta.form_checked` (bool): §14 form self-check for the current level; cleared on moving up. `meta.checkin_opened_for` (date): the missed check-in that already opened by itself once.
- `program_day.optional` (0/1, default 0): an optional day such as Upper/Lower "Arms + Abs (optional)"; not counted as planned for the streak and attendance. Not indexed, so no schema version bump; older rows and backups read as 0.
- `programs.json` v4: `week_pattern` for `intermediate_ul` (Mon Upper-Strength, Tue Lower-Strength, Thu Upper-Volume, Fri Lower-Volume, Sat Arms + Abs, PROGRAM.md) and `advanced_ppl` (Mon–Sat Push A, Pull A, Legs A, Push B, Pull B, Legs B).
- `food.source` adds `'RECIPE'` (v1.1.0, `foods.json` v3): a recipe estimate calculated from named USDA/INDB ingredient values, always `verified = 0`. See `docs/FOOD_SOURCES.md` → v3 additions. 48 foods added (212 in all).
- Seed food renames (v1.2.0, `foods.json` v4): a food in `foods.json` may carry `was: ["Old name", ...]`. On re-seed the old seed row (`id = seedFoodId(old name)`) is merged into the renamed one in the same transaction: its favourite carries over, `food_log.food_id` and `meal_template_item.food_id` are pointed at the new id, and the old row is deleted. `food_log.name_snapshot` keeps the name the food had when it was logged. A `was` name that is still a seed food, or that two foods both claim, is refused. `was` lists **every** earlier name and names are never removed from it: a phone that skipped versions may still hold any of them (A → B → C means C has `was: ["A", "B"]`). Restoring a backup re-seeds straight away, so an older backup's foods are renamed at once.
- Plain vegetables say their state in the name (`Carrot, raw`, `Carrot, cooked`), so the raw/cooked toggle pairs them; search rows show "raw weight" or "cooked" from `food.state`.
- Plate and "I cooked vegetables" (v1.2.0) write ordinary `food_log` rows, several in one transaction. Cooking-guide parts keep the dish in `name_snapshot` as "<dish> · <food>" (e.g. "Carrot fry · Carrot, cooked", at most 120 characters); `food_id` is the real food. No new table or field; the plate itself is UI state only and never stored.
