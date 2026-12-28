# Plate and cooking guide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Log several foods in one go (a plate) and log home-cooked vegetables (raw / boiled / fry / curry) as honest parts.

**Architecture:** Pure maths in `src/domain/cooking.ts` (parts and dish name); plate held in a zustand UI store (`src/stores/plateStore.ts`); one batched write `logFoods` in `src/db/repos/food.ts`; new routes `/food/plate` (review) and `/food/cook` (guide); `+` buttons on Add food rows; Portion gains **Add to plate**.

**Tech Stack:** React 19, react-router, zustand, Dexie, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-28-plate-and-cooking-guide-design.md`

## Global Constraints
- Metric storage and display; no emoji; touch targets ≥ 44 px; input font ≥ 16 px; fits 320–440 pt.
- `src/domain` pure (no React, DOM, Dexie), 100 % unit tested; only `src/lib/clock.ts` reads time.
- Every number in ALGORITHMS.md has a reason; no schema change (no new table or field).
- Conventional Commits, no AI attribution; tests first (watch them fail).
- Oil default **2½ tsp** per 150 g katori; tsp = 4.5 g (Cooking oil unit); choices ½, 1, 1½, 2, 2½, 3.
- Curry split: vegetables 0.60 G, Tomato, raw 0.25 G, Onion, raw 0.15 G. Grams to 1 g, oil to 0.1 g.

## Review Focus
1. Plate add is all-or-nothing: a failure mid-write logs nothing (one transaction).
2. Undo after "Add 3 to Lunch" removes all three rows.
3. `name_snapshot` stays ≤ 120 characters with long multi-vegetable dish names (dish name shortened first).
4. Portion with items on the plate never logs directly (primary is **Add to plate**), so nothing logs twice.
5. Leaving Add food back to Food with a non-empty plate asks before discarding; Cancel keeps the plate.

---

### Task 1: Parts formula (`src/domain/cooking.ts`)

**Files:** Create `src/domain/cooking.ts`, `src/domain/cooking.test.ts`; modify `docs/ALGORITHMS.md` §18.

**Interfaces — Produces:**
```ts
export type CookMethod = 'raw' | 'boiled' | 'fry' | 'curry';
export const KATORI_G = 150; export const TSP_OIL_G = 4.5;
export const OIL_CHOICES_TSP = [0.5, 1, 1.5, 2, 2.5, 3] as const; export const DEFAULT_OIL_TSP = 2.5;
export type PartRef = { role: 'veg' | 'tomato' | 'onion' | 'oil'; veg?: string; grams: number };
export function cookingParts(vegNames: readonly string[], method: CookMethod, grams: number, oilTsp: number): PartRef[];
export function dishName(vegNames: readonly string[], method: CookMethod): string;
export function partSnapshot(dish: string, foodName: string, max?: number): string; // max 120
```
`veg` is the vegetable's base name ("Carrot"); the screen maps it to "Carrot, raw" / "Carrot, cooked".

- [ ] **Step 1: failing tests** — `cooking.test.ts`:
  - `cookingParts(['Carrot'], 'fry', 150, 2.5)` → `[{role:'veg',veg:'Carrot',grams:150},{role:'oil',grams:11.3}]`
  - `cookingParts(['Carrot','Beans'], 'curry', 150, 2)` → veg 45 + 45, tomato 38 (37.5→38), onion 23 (22.5→23), oil 9
  - `cookingParts(['Cucumber','Carrot'], 'raw', 100, 2.5)` → 50 + 50, no oil; `'boiled'` same, no oil
  - oil scales with grams: `cookingParts(['Okra'],'fry',300,1)` oil 9
  - `dishName(['Carrot'],'fry')` = 'Carrot fry'; `(['Carrot','Beans'],'curry')` = 'Carrot, beans curry'; `(['Cucumber','Carrot'],'raw')` = 'Cucumber, carrot salad'; `(['Spinach'],'boiled')` = 'Boiled spinach'
  - `partSnapshot('Carrot fry','Carrot, cooked')` = 'Carrot fry · Carrot, cooked'; a 200-char dish → length 120, ends with ' · Carrot, cooked', dish cut with '…'
- [ ] **Step 2:** `npx vitest run src/domain/cooking.test.ts` → FAIL (module missing).
- [ ] **Step 3:** implement; add §18 addendum (formula + reasons from the spec).
- [ ] **Step 4:** test → PASS.
- [ ] **Step 5:** commit `feat(domain): split home-cooked vegetables into foods and oil`.

### Task 2: Batched log write (`logFoods`)

**Files:** Modify `src/db/repos/food.ts`; test `src/db/food.test.ts` (or the existing food repo test file).

**Interfaces — Produces:** `logFoods(db, input: {date: LocalDate; meal: string; items: {food: Food; grams: number; nameSnapshot?: string}[]}): Promise<FoodLog[]>` — one `rw` transaction over `food_log`; same row shape as `logFood` (validated via `putRow`/`validate`); `name_snapshot = nameSnapshot ?? food.name`.

- [ ] **Step 1: failing tests:** three items → three rows with the given meal/date and snapshots; an item with grams 0 (invalid) → throws and **no** rows written; `undoLogs(ids)` hides all three.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(food): log several foods in one transaction`.

### Task 3: Plate store

**Files:** Create `src/stores/plateStore.ts`, `src/stores/plateStore.test.ts`.

**Interfaces — Produces:**
```ts
export type PlateItem = { key: string; foodId: string; unitName: string; qty: number; dish?: string };
usePlateStore: { items: PlateItem[]; add(item: Omit<PlateItem,'key'>): void; addMany(items: Omit<PlateItem,'key'>[]): void;
  setQty(key: string, qty: number): void; setUnit(key: string, unitName: string, qty: number): void;
  remove(key: string): void; clear(): void; has(foodId: string): boolean }
```
`key` from a module counter. `add` of a food already on the plate without `dish` bumps its qty by 1 instead of a second row.

- [ ] Steps: failing tests (add, add same food bumps qty, addMany keeps dish, remove, clear, has) → FAIL → implement → PASS → commit `feat(food): plate store for foods picked before adding`.

### Task 4: Plate review screen `/food/plate`

**Files:** Create `src/features/food/PlateScreen.tsx`; modify `src/app/routes.tsx`, `src/features/food/food.css`; test `src/features/food/plate.test.tsx`.

**Interfaces — Consumes:** `usePlateStore`, `logFoods`, `undoLogs`, `unitsFor`, `gramsFor`, `nutrientsFor`, `partSnapshot`, `useFoodParams`, `ChoiceChips` (meal), `useToastStore`.

Screen: SubScreen title "Your plate", eyebrow "N items · X kcal"; groups rows by `dish` (dish name as a small heading, plain items under "Foods"); each row: name, − / qty / + (step 1, or 10 for grams), unit chips when >1 unit, kcal, **Remove** (text button, aria-label `Remove <name>`). Meal chips as Portion. Primary **Add N to <Meal>** → `logFoods` with `nameSnapshot = partSnapshot(dish, food.name)` for dish items → toast `N foods added to <Meal>` with Undo (`undoLogs` all ids) → `clear()` → navigate to `/food?date=…` (replace). Empty plate: "Your plate is empty." and **Back to Add food**.

- [ ] **Step 1: failing tests** (seeded db, `renderAt('/food/plate?date=2026-12-21&meal=lunch')` after pre-filling the store): shows both items and total kcal; + changes qty; Remove drops one; **Add 2 to Lunch** writes 2 rows and toast has Undo; Undo removes both; dish items log `name_snapshot` 'Carrot fry · Carrot, cooked'.
- [ ] Steps 2–4: FAIL → implement → PASS.
- [ ] **Step 5:** commit `feat(food): review the plate and add it to a meal`.

### Task 5: Add food — `+` buttons, plate bar, discard prompt

**Files:** Modify `src/features/food/AddFoodScreen.tsx`, `src/components/SubScreen.tsx` (optional `onBack?: () => void` that replaces the default back), `src/features/food/food.css`; test in `plate.test.tsx`.

- Each food row becomes a row with two buttons: the existing row button (opens Portion) and a 44 px round button `aria-label="Add <name> to plate"` (`aria-pressed` when `has(id)`), which calls `add({foodId, unitName: firstUnit, qty: 1})` where firstUnit = first non-gram unit of `unitsFor(food)` else grams with qty 100.
- Plate bar (sticky bottom actions) when items exist: text `N items · X kcal` and primary **Review** → `/food/plate?…`.
- `onBack`: if plate non-empty, ConfirmDialog "Discard plate?" (label **Discard**, destructive) → `clear()` then default back; Cancel keeps it.
- Row for "I cooked vegetables" above the tabs (link to `/food/cook?…`), added in Task 7.

- [ ] **Step 1: failing tests:** tapping `Add Banana to plate` twice → bar shows "1 item"; adding Carrot, raw → "2 items"; Review navigates to plate; back with items asks "Discard plate?", Cancel keeps, Discard clears and goes to Food.
- [ ] Steps 2–4. **Step 5:** commit `feat(food): pick several foods onto a plate from Add food`.

### Task 6: Portion — Add to plate

**Files:** Modify `src/features/food/PortionScreen.tsx`; test in `plate.test.tsx`.

- Opened from Add food (`location.state.fromAdd`): plate empty → primary **Add to <Meal>** (unchanged) + secondary **Add to plate**; plate non-empty → primary **Add to plate** only. Add to plate → `add({foodId, unitName: unit.name, qty})` → `navigate(-1)`.
- [ ] Failing tests: empty plate shows both buttons; with an item, only **Add to plate**, and tapping it adds with the chosen unit/qty and logs nothing. Then implement, pass, commit `feat(food): add a portion to the plate`.

### Task 7: Cooking guide `/food/cook`

**Files:** Create `src/features/food/CookGuideScreen.tsx`; modify `src/app/routes.tsx`, `AddFoodScreen.tsx` (entry row), `food.css`; test `src/features/food/cookGuide.test.tsx`.

**Interfaces — Consumes:** `cookingParts`, `dishName`, `OIL_CHOICES_TSP`, `DEFAULT_OIL_TSP`, `KATORI_G`, `usePlateStore.addMany`, `allFoods`.

Vegetable list: base names of foods with category `vegetable` (strip ", raw"/", cooked"), with flags hasRaw / hasCooked. Steps held in component state (`step` 1–4; Back goes to the previous step, from step 1 leaves):
1. multi-select vegetables (`aria-pressed`), **Next** disabled until ≥ 1; "Already a dish?" links to Portion of Aloo gobi, Aloo bhindi fry, Bhindi masala, Mixed veg sabzi, Beans poriyal, Aloo matar, Baingan bharta (only those that exist).
2. method chips Raw / salad · Boiled or steamed · Fry (dry sabzi) · Curry (tomato–onion gravy); raw disabled unless all picked have raw; others unless all have cooked.
3. amount: katori stepper (½ steps, default 1) with grams shown, or a grams input.
4. oil chips (fry/curry only), 2½ pre-selected.
**Add to plate** → map parts to foods ('veg' → `<veg>, raw|cooked`, 'tomato' → `Tomato, raw`, 'onion' → `Onion, raw`, 'oil' → `Cooking oil`), `addMany` with `unitName: 'grams'`, `qty: grams`, `dish: dishName(...)` → navigate to `/food/plate?…`.

- [ ] **Step 1: failing tests:** pick Carrot → Fry → 1 katori → oil default 2½ selected → Add to plate → plate shows dish "Carrot fry" with Carrot, cooked 150 g and Cooking oil 11.3 g; pick Cucumber + Carrot → Raw skips the oil step; Okra + Potato → Curry adds tomato and onion; Fry disabled when Cucumber picked (no cooked).
- [ ] Steps 2–4. **Step 5:** commit `feat(food): guide for logging vegetables you cooked`.

### Task 8: Docs, review, checks

- [ ] DATA_MODEL note (plate and guide write ordinary `food_log` rows; dish in `name_snapshot`); CHANGELOG Unreleased bullets.
- [ ] fitness-domain-reviewer on `src/domain/cooking.ts` + §18; ui-reviewer on Add food, Plate, Cook guide (screenshots at 320 and 402 pt); fix blockers.
- [ ] Full checks: typecheck, lint, Prettier, `npx vitest run`, build. Commit `docs: changelog for the plate and cooking guide`.
- [ ] Push; PR into `release/1.2.0` after #28 (base it on `feat/vegetable-side-dishes` until #28 merges).
