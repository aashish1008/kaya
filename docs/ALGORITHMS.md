# Algorithms — implement in `src/domain/` as pure functions with unit tests

Evidence and caveats: `docs/RESEARCH.md` (section "App rules and defaults"). Constants marked † are conventional, not verified against primary papers — keep them in `src/domain/constants.ts` so they're easy to change.

## 1. Energy
```ts
bmrMifflinMale(kg, cm, age) = 10*kg + 6.25*cm - 5*age + 5            // †
bmrKatch(lbmKg) = 370 + 21.6*lbmKg                                     // † used only if user enters DXA body fat
ACTIVITY = [1.2, 1.375, 1.55, 1.725, 1.9]                              // † default index 1 (desk job + 3 sessions)
tdeeInitial = bmr * ACTIVITY[level]
```
Test: 80 kg, 175 cm, 30 y → BMR 1,749; TDEE 2,405 (1.375).

UI label: "Starting estimate. Indian adults often run lower; the app corrects this from your logs after 2–3 weeks."

## 2. Calorie target
```ts
deficit = clamp(round(tdee * pct), 300, 500)   // pct = 0.20 if estBF > 25%, 0.15 if estBF < 15%, else 0.18
kcalTarget = round10(tdee - deficit)           // HARD CAP: deficit never > 500
```

## 3. Macros
```ts
proteinG = round5(2.0 * weightKg)           // user range 1.6–2.2; if BMI ≥ 30 use goal weight
fatG     = max(round5(0.25 * kcal / 9), round5(0.6 * weightKg))   // floor 0.6 g/kg †
carbsG   = round5((kcal - 4*proteinG - 9*fatG) / 4)
fibreG   = 30                                // † unverified target, show as "aim"
perMealProteinMin = 20                       // flag meals below
```
Test: 2,000 kcal, 80 kg → P 160, F 55, C 215.

## 4. Trend weight (EWMA)
```ts
trend[0] = first weight
for each day d: if logged: trend[d] = trend[d-1] + 0.1*(w[d] - trend[d-1]); else trend[d] = trend[d-1]
weeklyRatePct = (trend[today] - trend[today-7]) / trend[today-7] * 100
```

## 5. Adaptive TDEE (weekly check-in, needs ≥ 14 logged days; best 21–28)
```ts
tdeeBack = mean(loggedKcal over window) - (deltaTrendKg * 7700) / days      // 7700 †
tdeeUsed = 0.5*tdeePrev + 0.5*tdeeBack
skip update if: supplement_event creatine_start within 14 days, or < 80% days logged
```

## 6. Weekly recommendation (in order)
1. If days logged < 80% (≥ 6/7) → "log more first", no change.
2. If loss > 1%/week for 2 consecutive weeks (ignore first 2 weeks) → +150 kcal.
3. If loss < 0.25%/week for 2 weeks:
   - if waist down ≥ 0.5 cm over last 2 measurements AND any main lift e1RM up → "recomposition — no change".
   - else if current deficit + 150 ≤ 500 → −150 kcal (take from carbs/fat proportionally).
   - else → keep kcal, add +1,000 steps/day target or one extra 30-min LISS.
4. Else → keep.
Target rate default 0.5–0.75 %/week; ≤ 0.5 once estimated BF < 15 %.

## 7. Plateau flag
`trendSlope(21d) ≈ 0 (|rate| < 0.1%/wk)` AND logging ≥ 80 % AND waist unchanged over ≥ 2 measurements AND no confounder event in 14 days.

## 8. Body fat (US Navy, male, cm)
```ts
bfNavy = 495 / (1.0324 - 0.19077*log10(waist - neck) + 0.15456*log10(height)) - 450
```
Test: 175 cm, waist 92, neck 38 → ≈ 22 %. Always show "± 3–4 %, likely reads low for South Asians".
Also: `whtr = waist/height` (target < 0.5), waist alert ≥ 90 cm, BMI Asian cut-off ≥ 23 = overweight.

## 9. Goal ETAs
```ts
fatToLoseKg = kg * (bf - targetBf) / (1 - targetBf)
weeks = fatToLoseKg / (kg * ratePct/100) * 1.25          // 25% buffer for breaks/lapses
weightGoalWeeks = (trend - target) / (trend * ratePct/100) * 1.1
```
Show ranges (rate 0.5 % and 0.75 %), never a single exact date.

## 10. Progression engine (per exercise, after each session)
Inputs: prescription `[sets, repMin, repMax, targetRir, mode]`, completed work sets, increment for the exercise's equipment.
```
LINEAR (beginner compounds, until 2 stalls). Fixed rep target = repMin + 2:
  if all sets reached the rep target with RIR ≥ 1 → next weight = weight + increment
  else stall++ ; if stall ≥ 2 → switch mode to DOUBLE (keep weight)
DOUBLE:
  if all sets reach repMax at RIR ≤ targetRir+1 → weight += increment; target reps = repMin
  else if reps on any set < repMin in 2 consecutive sessions → weight = roundToIncrement(weight * 0.92)
  else → same weight, aim +1 rep on the lowest set
```
Pre-fill next session's set rows from `exercise_state`. Hint text examples: "Add 2.5 kg today", "Same weight — beat 10 reps on set 3", "Drop to 12.5 kg and rebuild".
Estimated 1RM (Epley): `w * (1 + reps/30)` for reps ≤ 12; PR = new best e1RM or best reps at a weight.

## 11. Weekly volume (fractional sets)
Each completed work set counts 1 for `primary_muscle`, 0.5 for each `secondary_muscles`. Compare against band for the user's level:
- Beginner 6–10 (abs 3–6) · Intermediate 10–16 (priority chest/biceps/triceps/abs 12–16) · Advanced priority 14–20, others 8–12. Warn < 4, flag > 25.
Removing several exercises together (v1.1.0) adds up their sets before the check, so two removals that are each fine alone can still warn together.

## 12. Effort, reps, rest defaults
RIR: weeks 1–4 = 3–4; weeks 5–12 = 1–3; intermediate compounds 1–2, isolation 0–1; advanced block RIR 3 → 0.
Rest: compound 120–180 s, isolation 60–90 s. Reps: compounds 5–10, accessories 8–15, arms 10–20, abs 8–20 or 20–60 s.
Warm-up for first compound: 50 % × 8, 70 % × 5, 85 % × 2–3.
**Exercises the user adds to a day (v0.5.2, `defaultPrescription`).** Matched to how PROGRAM.md trains similar lifts: compounds 3 × 6–10, rest 120 s; barbell compounds 3 × 5–8, rest 180 s; other leg compounds rest 150 s; isolation 3 × 10–15, rest 75 s; rear delts 3 × 15–20 and side delts 3 × 12–20, rest 60 s; arms 2 × 10–15, rest 60 s; abs 3 × 8–15 reps or 20–40 s, rest 60 s. Linear progression only for beginner compounds with external load; everything else double. Target RIR is stored as 2; the workout uses the week's RIR. Removing an exercise warns when a muscle newly drops below its §11 band minimum for the calendar week being edited.

## 13. Deload
- Beginner: reactive only → suggest when e1RM falls on the same lift in 2 consecutive sessions, or user flags joint pain / poor sleep.
- Intermediate every 5–6 weeks; advanced every 4–6 weeks.
- Deload week: same exercises, 50 % of sets (round up), load same or −10 %, RIR 3–4.

## 14. Level-up gate (heuristic — user can override)
All of: weeks at level ≥ 12 (beginner) / ≥ 40 (intermediate); ≥ 2 main lifts with ≥ 2 consecutive stalls in DOUBLE mode; attendance ≥ 85 % over last 6 weeks; form self-check ticked.

## 15. Streaks & habits
Weekly streak = weeks where planned sessions done ≥ planned − 1 and ≥ 5 days logged. One freeze per 4 weeks. A missed day never resets the count. Habit progress ring out of 66 days.

## 16. Steps & cardio
Step target ramps from baseline (first 7-day average) +1,000–2,000 per week until 8,000–10,000. LISS 2 × 30–45 min. Optional bike HIIT 6–10 × 30 s/90 s from intermediate.

## 17. Workout length (v0.5.2, `src/domain/sessionFit.ts`)
Session estimate = 5 min warm-up † + each work set × (45 s † + its rest). The user picks 45 / 60 / 75 / 90 min (default 60). Suggested days are fitted for the calendar week they fall in, counting every scheduled day; customised days are counted but never changed. † marks heuristics (values in `constants.ts`), not research numbers.
- **Trim (over budget):** remove one set at a time: abs, then arm isolation, then other isolation, then compounds after the first (last exercise in the day first). Never the day's first compound; compounds keep ≥ 2 sets †, isolation ≥ 1; never take the exercise's **main** muscle below its §11 band minimum, or a **helper** muscle below 4 sets a week (Pelland's minimum effective dose). If nothing more can go, the day stays over and shows "≈ 68 of 60 min".
- **Grow (at least 10 min † under budget):** one set per day per pass across the week (so no day takes all the spare volume), compounds before isolation, to the main muscle with the lowest share of its band middle. Never abs. Limits: main muscle within its band maximum, helpers ≤ 25 sets a week (the §11 flag), ≤ 5 sets per compound and ≤ 4 per isolation †, and at most 4 / 6 / 8 direct sets for one muscle in one session (beginner / intermediate / advanced) †.
- **No growing** in beginner weeks 1–4 (RIR 3–4 learning weeks), for a 45 min budget, or on cardio and light days (trim only). Deload weeks are not fitted: when deloads are applied (§13), the halving happens after fitting. Cardio minutes are not part of the estimate.
- Why: see RESEARCH.md, "Fitting sessions to the time available".


## 18. Food log (v0.6.0)
```ts
// Totals: kcal rounded to whole kcal, grams to 0.1 g; "left" = target − eaten, shown neutral
// (no red when over).
// Meals: breakfast, lunch, snack, dinner always (in that order), then custom meal names by first
// entry. A meal with entries is flagged when protein < perMealProteinMin (20 g, §3).
proteinPer100kcal = round1(protein_g / kcal * 100)          // protein-density tag
// Create food check (hint only, never blocks saving)          †
atwater = round(4*protein_g + 4*carbs_g + 9*fat_g)
consistent = |atwater − kcal| ≤ 0.12 * kcal                   // fibre-rich foods may sit lower
// Default meal by the local hour: < 11 breakfast, < 16 lunch, < 19 snack, else dinner
//   (00:00–03:59 counts as breakfast); other days start on snack. Always changeable.
// Portions: units = grams, then the food's units[], then serving_name/serving_g unless a unit
//   with that name or the same grams is already listed
grams = round1(unit.g * qty)
```
**Search.** Built once in memory. Text is normalised (accents removed, lower case, punctuation → spaces). Every query word must match a word of the name or aliases. Score per word: exact 0, start of word 1, inside a word (≥ 3 letters) 2, typo 2 + edits (≤ 1 edit for 4–6 letters, ≤ 2 for 7+; also against the start of a longer word, 3 + edits). Alias matches +0.5. Each word of the name's head (before the first comma, bracketed words removed, not raw/cooked/dry) that no query word matches exactly or as a word start +0.1, at most +0.4, so "carrot" puts Carrot, raw above Carrot raita (v1.2.0). A query of two or more finished words found as a whole phrase in the name or one alias −0.2 ("red bean curry" → Rajma curry); while the last word is still being typed there is no bonus, so the order can change on the last keystroke. Favourites and recent foods −1. Ties keep database order (by name). These are ranking tweaks only, each at most the alias penalty; no RESEARCH basis is needed. Top 50. Raw foods (dals, grains) show "raw weight" in the results.

**Plate and home-cooked vegetables (v1.2.0, `src/domain/cooking.ts`).** The plate logs several foods to one meal in one transaction (Undo removes them all). The "I cooked vegetables" guide turns a dish into real foods, for total grams `G` of `n` vegetables and `t` tsp oil per katori:
```ts
raw:    each "<veg>, raw"    = G / n
boiled: each "<veg>, cooked" = G / n
fry:    each "<veg>, cooked" = G / n;          Cooking oil = t * 4.5 g * G / 150
curry:  each "<veg>, cooked" = 0.60 * G / n;   Tomato, raw = 0.25 G; Onion, raw = 0.15 G; oil as fry
// grams to 1 g, oil to 0.1 g; katori = 150 g; 1 tsp oil = 4.5 g (the Cooking oil unit)
```
Reasons: default oil 2½ tsp per katori, from the median fat of the 14 vegetable-only INDB dishes in `foods.json` (Aloo gobi, Bhindi fry, Baingan bharta, Mixed veg sabzi, Aloo sabzi, Aloo matar, Beans / Cauliflower / Carrot cabbage poriyal, Cabbage matar, Aloo methi, Aloo capsicum, Aloo palak, Gobi aloo matar): ≈ 6.8 g per 100 g → ≈ 10 g per katori ≈ 2.3 tsp, rounded to the nearest ½ tsp and confirmed by the user for home cooking (28/12/2026); choices ½–3 tsp. 1 tsp oil = 4.5 g (USDA; RESEARCH's "≈ 5 g" is the rough figure). The curry split is simplified from the Bhindi masala recipe (okra 55, tomato 25, onion 12 g ≈ 60/27/13) to 60/25/15. Cooked vegetables are USDA boiled values with no fat, so the oil part carries the fat. Known biases, all small next to the oil (≈ 100 kcal per katori): dry fries read low because boiled values keep their water (≈ 15–25 kcal per katori, ≈ 30–50 for potato and sweet potato); tomato and onion are raw weights with no cooking loss (≤ 15 kcal per katori low); oil is logged on top of the katori's vegetables (≈ 4–10 kcal high). Vegetables, tomato and onion always add up to the dish weight (the last vegetable absorbs rounding). ½ to 10 katoris. Each part is logged as "<dish> · <food>" (at most 120 characters).

## 19. Body tracking (v0.7.0, `src/domain/body.ts`)
```ts
// Weigh-in outlier (RELIABILITY): ask "Is 87.2 kg right?" when |w − trend| / trend > 3 %.
//   No trend yet (first weigh-in) → no question.
// Tape: each site measured twice; value = round1((a + b) / 2); if |a − b| > 2 cm †, ask for a
//   third look (the user can still save). One reading alone is used as is.
// Grid: latest value of each site and its change since the first measurement of that site.
// Body fat series: §8 for every measurement with waist and neck (height from the profile).
// Ranges (v1.2.0, src/domain/progressSeries.ts): 1M / 3M / 6M / 1Y = from (today − N calendar
//   months, day clamped to the month's length) + 1 day, through today; All = everything;
//   Custom = the user's from–to (to ≤ today).
// Grouping: Day (each reading day, mean), Week (Monday–Sunday), Month (calendar month);
//   weight, waist, body fat → mean of the readings; strength → best e1RM. Default by range:
//   1M Day, 3M/6M Week, 1Y/All Month, Custom Day ≤ 62 days, Week ≤ 366, else Month.
// Summary (independent of grouping): first vs last value in range (weight: the EWMA trend on the
//   first and last weigh-in days). Weight: "Down 2.0 kg … · about 0.3 kg a week" (rate =
//   change ÷ (days apart ÷ 7), shown when ≥ 14 days apart; under 0.05 → "under 0.1 kg a week").
//   Waist: change in cm only. Body fat: whole percentage points from the rounded values,
//   "(estimate)". Strength: whole kg, "(estimated 1-rep max, first vs latest workout)". A change
//   that rounds to 0 reads "No change".
// Words: "in the last 3 months" etc.; "since <first reading>" when the range starts > 7 days
//   before it (or All); "between <first> and <last reading>" when the range ends before today;
//   dates get the year when it is not this year. A range with no readings (but data elsewhere):
//   "No readings between … Try a longer range."
// Big number: weight = today's trend whatever the range or grouping; others = latest point.
//   A week or month that runs past the range end reads "(so far)"; one reading reads "weighed"
//   / "measured", not "average".
// Weight goal: the §9 ETA from today's trend, as a range of weeks (never a date).
// Chart: a goal more than one spread (≥ 1 unit) beyond the readings is named, not drawn.
// Strength: best Epley e1RM per day (§10, reps ≤ 12); lifts offered = the 4 compound,
//   externally loaded lifts with the most logged sessions (ties: the lift logged first).
// Charts: raw points dotted, EWMA trend line (§4), goal line; at most 365 points (downsample).
// Each tape reading (not only the average) must be in range, so a typo can't average into range.
// Recomposition hint (after saving a measurement, §6): all of
//   waist(last) − waist(previous) ≤ −0.5 cm,
//   best e1RM of the top lift since the previous measurement > best before it,
//   trend weight change between the two measurement dates ≤ 0,
//   weeklyRatePct ≥ −1 % (RESEARCH: faster loss is not recomposition).
//   Copy is hedged ("a good sign"), never a diagnosis. Boundaries (exactly 3 %, 2 cm, 0.5 cm)
//   use a 1e-9 tolerance.
```

## 20. Weekly check-in, streak and level-up from the logs (v0.8.0, `src/domain/weekly.ts`, `src/db/repos/weekly.ts`)
```ts
// When: the check-in weekday (profile.checkin_weekday, default Sunday), first on the check-in day
//   ≥ 13 days after the program start (§6 compares 2 weeks; a week-1 check-in could only say
//   "keep"). Start Mon 14/12/2026 → first check-in Sun 27/12/2026 (weeks 1–2).
//   Missed: opens by itself once on the next app open, then stays as a Today banner.
// Reviewed weeks: the program weeks of the 7 days before the check-in and the week before
//   (checkinReview on check-in − 1; the same weeks as checkinReview for a Sunday check-in).
// Rates (§6): one per reviewed week, trend(check-in morning) vs trend 7 days before, and the
//   week before that vs 14 days before. The §4 trend carries forward over missed days, so a
//   rate needs ≥ 1 real weigh-in in its own 7 days; otherwise that week has no rate (never 0 %).
//   The §5 update needs a weigh-in in the first and last 7 days of its window, and the §7
//   plateau needs one in the first and last 7 days of its 21. Anything dated after the
//   check-in (a late check-in) is ignored.
// Logged days (§6 rule 1): days with kcal > 0 in the 7 full days before the check-in (the
//   check-in day's log is still open). Average kcal over those days.
// Recomposition (§6 rule 3) uses the last two waist measurements only when the latest is in
//   the 14 days before the check-in ("is shrinking"), so an old drop can't hold it on. Strength
//   test: any of the top 4 main lifts (§19) has a best e1RM after the previous waist
//   measurement above its best on or before it.
// Maintenance: tdeeUsed when the §5 window allows (≥ 14 days after week 1, ≥ 80 % logged, no
//   creatine), else the current targets.tdee_estimate, with the reason shown.
// currentDeficit = maintenance − current kcal target. New targets via applyCheckin (floors, cap);
//   when the calories come out the same, protein, carbs and fat are kept exactly as they were;
//   when a floor or the cap sets the calories, the check-in says so (calories can then change
//   even on "keep"). Steps: +1,000 never past 10,000 (§16 max); at 10,000 the extra activity is
//   the other §6 option, one more 30-minute walk or easy bike session a week.
// Plateau (§7): rate over the 21 days to the check-in, divided by 3, logging over those 21 days.
// Accept: new targets row effective the day after the check-in, or today if done late (past days
//   are never re-targeted). Keep current: snapshot only. Recorded events (creatine started, ill,
//   salty food) are dated to the check-in day; creatine then pauses §5 for 14 days. While any
//   is ticked, only Keep current is offered (RESEARCH: these shift water weight, so the week's
//   numbers can't justify a change). One snapshot per check-in (saving again replaces it).
// Streak (§15): finished weeks only. planned = days with a session (a moved session counts once,
//   on its new day; a skipped one still counts as planned; an optional day, program_day.optional,
//   is never planned but counts as done when done); done = finished on its day;
//   daysLogged = days with kcal > 0. Each week uses the schedule in force on its Monday.
// Level-up (§14): weeksAtLevel = whole weeks since profile.level_started_on; attendance =
//   done / planned over the last 6 finished weeks (capped at 100 %); main lifts = compound
//   exercises in the program in force today. Moving up (allowed early, with a warning) starts
//   the next level's program next Monday and resets the form self-check; until then the week
//   keeps the old program's level rules (RIR, fitting) and no second move is offered.
```

## Implementation decisions (Phase 1, 21/12/2026)
Where the rules above were silent or ambiguous, `src/domain` does the following. Each is covered by a unit test.

- **§2 floors.** Target = `max(round10(tdee − deficit), ceil10(BMR), 1,500)`, and never more than 500 kcal below TDEE after rounding. 1,500 kcal is the bottom of the NHLBI low-calorie range for men. If a floor wins, the real deficit can drop below 300, and the target can sit at or above TDEE if TDEE is very low.
- **§2 floor reason.** `applyFloors` reports why a target was raised: `minimum` (1,500), `bmr`, or `max_deficit` (more than 500 below TDEE). A requested target that `max_deficit` raises is always reported, however small the raise. The one exception is `calorieTarget`, which drops the reason for its own round10 rounding, because its deficit is already 500 or less. *(Phase 3)*
- **§3 protein.** A custom g/kg value is clamped to 1.6–2.2.
- **§3 goal weight.** A goal weight is accepted only at or above a healthy BMI (18.5) for the user's height, rounded up to 0.5 kg. When BMI is 30 or more, the goal weight sets protein, so this stops an extreme goal from pushing protein far below 1.6 g/kg. *(Phase 3)*
- **§5 window.** The check-in reviews the week it closes and the one before: Sun 03/01/2027 reviews weeks 2–3 (`checkinReview`). The adaptive-TDEE window (`tdeeWindow`) uses complete days only:
  - Intake runs from up to 28 days before the check-in to the day before it, because the check-in day's food log is still in progress.
  - The weight change runs from the trend on the morning the window starts to the trend on the check-in morning.
  - Program week 1 is skipped (water and glycogen shifts), and the window needs ≥ 14 days. With a Mon 14/12/2026 start, the first update is Sun 10/01/2027 (20 days).
  - `days` comes from the window, not from how many log rows exist.
- **§5 creatine.** The update is paused if creatine started inside the window or in the 14 days before it (RESEARCH: pause TDEE updates for 2 weeks). In a 28-day window the water gain would otherwise still be in the trend.
- **§6 consecutive weeks.** "2 weeks" means two consecutive program weeks.
- **§6 ±150 kcal.** Protein stays the same. The change is split between carbs and fat by their current kcal share, and fat never goes below 0.6 g/kg. `applyCheckin` always re-applies the §2 floors and the 500 kcal cap. A −150 that a floor would cancel becomes "+1,000 steps" instead.
- **§7 waist unchanged.** The last two measurements are within 0.5 cm.
- **§10 linear.** "2 stalls" means 2 in a row; a successful session resets the count. Doing fewer sets than prescribed counts as a stall. An unlogged RIR counts as meeting the RIR condition.
- **§10 double.** `exercise_state.current_rep_target` is the rep count the lowest set must reach.
  - If it isn't reached, the session is a stall. These are the stalls the §14 gate counts.
  - Reaching repMax on every set adds load even if RIR was above target + 1, because reps cannot go above repMax.
  - Increases add exactly one increment, with no rounding.
- **§10 −8 % reset.** The new load is rounded to the increment but kept within a 5–10 % cut (RESEARCH). If no load fits (for example 10 kg with 2.5 kg steps), the weight stays and reps rebuild from repMin.
- **§10 skipped exercise.** An exercise with no sets logged leaves the progression state unchanged.
- **§11 very low volume.** The "very low" warning applies under 4 sets, or under the band if the band starts lower (beginner abs 3–6).
- **§12 warm-up.** 50 % × 8, 70 % × 5, 85 % × 2, rounded to the increment. Duplicate sets, and sets at or above the working weight, are dropped.
- **§15 streak.**
  - The current, unfinished week is never counted.
  - A failed week is covered by an automatic freeze if none was used in the previous 3 weeks (at most one per 4 weeks). Otherwise the streak restarts at 0.
  - Frozen weeks keep the streak alive but don't add to it.
  - The habit ring counts total days done out of 66, not days in a row (Lally et al. 2010: one miss doesn't affect habit formation).
- **§16 steps.** The baseline is the average of the first 7 days with steps (≥ 3 days needed), rounded to 100. The target is baseline + 1,000 a week, capped at 8,000 by default (user can raise it to 10,000), and never below the baseline.
- **§10 starting weight (Phase 4, 22/12/2026).** The first time on an exercise with `load` `external` or `assisted` (data field; see DATA_MODEL), the session asks for the starting setting once per exercise and stores it in `exercise_setting`.
  - **External loads:** the lightest setting, then one increment at a time until the target reps leave the week's reserve (§12: 3–4 in weeks 1–4, then 1–3).
  - **Assisted machines:** the ramp starts at the **most help** and goes down one increment at a time, because less help is harder.
  - The lighter (or more-assisted) tries are logged as warm-ups. The chosen weight is that session's working weight, and progression starts from it.
  - `added` loads (weighted dip and pull-up) skip the flow and start at 0 kg added, stepping up by the dumbbell increment. `bodyweight` and `time` never use a load.
- **§10 lifted weight.** Progression starts from the weight actually lifted today: the lightest work set, or the most help on assisted machines. It does not start from the stored target, so a session done lighter than planned is never counted as a hit.
- **§12 RIR shown.** The session shows the week's RIR from `targetRir` (level, week, compound or isolation), not the fixed `program_exercise.target_rir`.
- **§10 shared progress (v0.5.1).** `exercise_state` is per exercise, not per session slot, so one exercise in two sessions shares its weight and mode (e.g. pec-deck first on split days, last in Full Body B). When a session loads, the saved rep target is clamped to that session's rep range, so a target from an 8–12 slot never pre-fills 10 reps in a 5–8 slot.
