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
     source 'IFCT2017'|'NVIF'|'USDA'|'LABEL'|'USER', verified int, is_favourite int)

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
