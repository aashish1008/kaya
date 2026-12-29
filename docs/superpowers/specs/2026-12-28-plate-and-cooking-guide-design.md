# Plate and "I cooked vegetables" guide — design (v1.2.0)

Date: 28/12/2026. Branch `feat/plate-cooking-guide` (built on `feat/vegetable-side-dishes`, PR #28; both go into `release/1.2.0`).

## Intent
Logging a home meal should feel like answering a few questions, not one search per food. Two problems from the user's iPhone test:
1. **One food per trip.** Today: search → Portion → **Add** → back to Food. A cucumber, a carrot and a banana means three trips.
2. **Home-cooked vegetables don't match the list.** A single vegetable fried or made into a curry (carrot fry, cabbage curry) has no food; only some dishes exist (Bhindi fry, Aloo sabzi).

Success: a plate of 3 foods is logged in one save; any vegetable or mix of vegetables, cooked any of four ways, is logged in about four taps, with honest (estimated) numbers.

## Goals
- **Plate:** pick several foods on **Add food**, set each amount in its own unit (1 cucumber, 1 carrot, grams), add them all to one meal in one transaction, with Undo.
- **Cooking guide:** "I cooked vegetables" asks *what* (one or more vegetables, or a known dish), *how* (raw / boiled / fry / curry), *how much*, *oil*; the result lands on the plate as its parts.

## Non-goals
- No new food rows for "carrot fry" etc.; no AI or photo recognition; no grouping of log rows into a named dish (no schema change). Each part is its own `food_log` row.
- Not for non-vegetable cooking (dal, chicken) in this version.

## Anti-goals
- Never hide how a guide result was made: parts keep the dish name and are real foods; the split and oil are the user's answers.
- Never lose what was logged: the plate writes all rows or none.
- No extra tap in the common case (oil pre-filled).

## Constraints (CLAUDE.md)
Metric storage and display; no emoji; touch targets ≥ 44 px; inputs ≥ 16 px; fits 320–440 pt; `src/domain` pure and unit tested; no external requests; every number in ALGORITHMS.md has a reason.

## Approaches considered
1. **Plate on Add food + guide that composes parts (chosen).** Reuses foods we have (cooked vegetables, oil, tomato, onion); honest because each part is a real food; no schema change. Cost: logs show 2–4 lines for one dish.
2. **Generate a "dish" food per cooking choice.** One log line, but creates many near-duplicate foods and hides where the numbers come from.
3. **Group log rows under a dish name.** Nicest display, but needs a `food_log` schema change and migration; left for later.

## The design

### Plate (Add food)
- On **Add food** (search results, Recent, Favourites), each food row gets a round **+** button on its right (44 px). Tapping it adds the food to the plate at its first unit × 1 (else 100 g), and the row shows a tick. Tapping the row itself still opens Portion as today.
- A bar sits at the bottom when the plate has items: "**3 items · 245 kcal**" and **Review**.
- **Review** opens a sheet listing items: name, amount stepper (− / +, in the item's unit; a unit picker like Portion; grams always available), kcal, **Remove**. Meal picker (same as Portion). **Add 3 to Lunch** → one transaction writes every row (`logFood` per item) → toast "3 foods added to Lunch" with **Undo** (removes them all) → back to Food.
- Plate lives in UI state (zustand). It survives moving between Add food, Portion, the guide, Create food and Quick add; it is cleared only on a successful add or an explicit discard. Leaving to Food (back from Add food) with items asks "Discard plate?". Not persisted (nothing is logged until Add).
- Portion keeps working for single foods. When opened from Add food with an empty plate: primary **Add to …** (as today) and secondary **Add to plate**. With items on the plate: primary **Add to plate** (no direct log, so nothing is logged twice).

### "I cooked vegetables" guide
Entry: a list row on **Add food** above the tabs, "I cooked vegetables" → full-screen steps (back goes one step).
1. **What did you cook?**
   - Vegetables, multi-select (the plain vegetables that have a cooked version, plus cucumber, onion, tomato, lettuce, radish for raw).
   - Below: "Already a dish?" shortcuts that go straight to search for: Aloo gobi, Aloo bhindi fry, Bhindi masala, Mixed veg sabzi, poriyals, Aloo matar, Baingan bharta (only foods in the list).
2. **How?** Raw / salad · Boiled or steamed · Fry (dry sabzi) · Curry (tomato–onion gravy). Raw is offered only if every picked vegetable has a raw food; boiled/fry/curry only if every picked vegetable has a cooked food.
3. **How much did you eat?** katori stepper (default 1 katori = 150 g), or grams.
4. **Oil** (fry and curry only): ½ · 1 · 1½ · 2 · **2½** · 3 tsp per katori; 2½ pre-selected (user's choice, 28/12/2026). Raw and boiled skip this step.
→ **Add to plate**: the parts go onto the plate (step Review above) under the dish name, e.g. "Carrot fry" (or "Carrot, beans curry"; raw = "… salad", boiled = "Boiled …").
- When logged, each part's `name_snapshot` is `"<dish> · <food name>"` (e.g. "Carrot fry · Carrot, cooked"), max 120 characters (dish name shortened first), so Food shows where it came from. `food_id` stays the real food, so Recent and saved meals use the plain food.

### Parts formula (`src/domain/cooking.ts`, pure)
For total grams `G`, vegetables `v1..vn`, method `m`, oil `t` tsp per katori:
- raw: each `vi, raw` gets `G / n`.
- boiled: each `vi, cooked` gets `G / n`.
- fry: each `vi, cooked` gets `G / n`; **Cooking oil** `t × 4.5 g × G / 150`.
- curry: vegetables share `0.60 G` (each `0.60 G / n`), **Tomato, raw** `0.25 G`, **Onion, raw** `0.15 G`; oil as fry.
- Grams rounded to 1 g, oil to 0.1 g.
Reasons (ALGORITHMS §18 addendum): default oil 2½ tsp per 150 g katori: the median fat of the 14 vegetable-only INDB dishes in `foods.json` is ≈ 6.8 g/100 g → ≈ 10 g per katori ≈ 2.3 tsp, rounded to the nearest ½ tsp (corrected after review; the earlier 8.1 g figure was one dish's value); the user confirmed 2½ for home cooking; curry split from the Bhindi masala recipe (okra 55, tomato 25, onion 12 of ~92 g solids, rounded 60/25/15). Cooked-vegetable values are boiled without fat, so the oil part carries the fat.

### Data and docs
- No new tables or fields. `food_log` rows as today (name_snapshot = part's food name). DATA_MODEL note: plate and guide write ordinary rows.
- ALGORITHMS §18: plate, parts formula, defaults with reasons.
- CHANGELOG under Unreleased.

## Left to the builder
Component structure; exact copy beyond the labels above; how the plate bar animates; test file layout. Screens must pass ui-reviewer (no mockup exists; follow DESIGN.md patterns of Portion and the bottom action bar).
