import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { ChoiceChips } from '../../components/ChoiceChips';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logFoods, nutrientsFor, undoLogs } from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import type { Food } from '../../db/schema';
import { STANDARD_MEALS } from '../../domain/constants';
import { partSnapshot } from '../../domain/cooking';
import { GRAMS, gramsFor, unitsFor } from '../../domain/portions';
import { parseNumber } from '../../lib/number';
import { usePlateStore, type PlateItem } from '../../stores/plateStore';
import { useToastStore } from '../../stores/toastStore';
import { isStandardMeal, kcalText, mealLabel, useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

const fmt = (n: number) => String(Math.round(n * 10) / 10);
const unitOf = (food: Food, name: string) => unitsFor(food).find((u) => u.name === name) ?? GRAMS;

/** Grams and nutrients of one plate item (null when its food is gone). */
export function plateLine(item: PlateItem, foods: ReadonlyMap<string, Food>) {
  const food = foods.get(item.foodId);
  if (!food) return null;
  const unit = unitOf(food, item.unitName);
  const grams = gramsFor(unit, item.qty);
  return { food, unit, grams, n: nutrientsFor(food, grams) };
}

export const itemsText = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

/** Your plate (v1.2.0): review the foods picked on Add food, then add them all to one meal. */
export function PlateScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date, meal: startMeal, query } = useFoodParams();
  const { items, setQty, setUnit, remove, clear } = usePlateStore();
  const show = useToastStore((s) => s.show);
  const [meal, setMeal] = useState(startMeal);
  const [busy, setBusy] = useState(false);
  const foods = useLiveQuery(async () => {
    const rows = await db.food.bulkGet([...new Set(items.map((i) => i.foodId))]);
    return new Map(rows.flatMap((f) => (f ? [[f.id, f] as const] : [])));
  }, [db, items]);
  if (!foods) return null;

  const lines = items.flatMap((item) => {
    const l = plateLine(item, foods);
    return l ? [{ item, ...l }] : [];
  });
  const total = lines.reduce((s, l) => s + l.n.kcal, 0);
  const valid = lines.length > 0 && lines.every((l) => l.grams > 0);

  const add = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const rows = await logFoods(db, {
        date,
        meal,
        items: lines.map((l) => ({
          food: l.food,
          grams: l.grams,
          ...(l.item.dish ? { nameSnapshot: partSnapshot(l.item.dish, l.food.name) } : {}),
        })),
      });
      const kcal = rows.reduce((s, r) => s + r.kcal, 0);
      show(
        `${rows.length} ${rows.length === 1 ? 'food' : 'foods'} added to ${mealLabel(meal)} · +${kcalText(kcal)} kcal`,
        () =>
          undoLogs(
            db,
            rows.map((r) => r.id),
          ),
      );
      clear();
      navigate(`/food?date=${date}`, { replace: true });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'plate' });
      show("Couldn't save. Nothing was added.");
      setBusy(false);
    }
  };

  // Dish parts under their dish name; plain foods first under "Foods".
  const groups = new Map<string, typeof lines>();
  for (const l of lines) {
    const k = l.item.dish ?? '';
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }

  return (
    <SubScreen
      historyBack
      title="Your plate"
      eyebrow={`${itemsText(lines.length)} · ${kcalText(total)} kcal`}
      backTo={`/food/add?${query}`}
      actions={
        lines.length ? (
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            disabled={busy || !valid}
            onClick={() => void add()}
          >
            Add {lines.length} to {mealLabel(meal)}
          </button>
        ) : (
          <button
            type="button"
            className="btn-lg btn-lg--secondary"
            onClick={() => navigate(`/food/add?${query}`, { replace: true })}
          >
            Back to Add food
          </button>
        )
      }
    >
      {lines.length === 0 ? <p className="empty">Your plate is empty.</p> : null}
      {[...groups].map(([dish, group]) => (
        <section key={dish || 'foods'} className="list-card plate-group">
          <h2 className="list-card__title">{dish || 'Foods'}</h2>
          {group.map(({ item, food, unit, n }) => {
            const units = unitsFor(food);
            const step = unit.g === 1 ? 10 : 1;
            return (
              <div key={item.key} className="plate-row" role="group" aria-label={food.name}>
                <div className="plate-row__head">
                  <span className="plate-row__name">{food.name}</span>
                  <span className="plate-row__kcal">{kcalText(n.kcal)} kcal</span>
                </div>
                <div className="plate-row__amount">
                  <button
                    type="button"
                    className="portion-step portion-step--sm"
                    aria-label="Less"
                    disabled={item.qty <= step}
                    onClick={() => setQty(item.key, Math.max(step, item.qty - step))}
                  >
                    <Minus size={18} aria-hidden="true" />
                  </button>
                  <label className="plate-row__qty">
                    <input
                      aria-label={`Amount in ${unit.g === 1 ? 'grams' : unit.name}`}
                      inputMode="decimal"
                      type="text"
                      value={fmt(item.qty)}
                      onChange={(e) => setQty(item.key, parseNumber(e.target.value) ?? 0)}
                    />
                    <span>{unit.g === 1 ? 'g' : unit.name}</span>
                  </label>
                  <button
                    type="button"
                    className="portion-step portion-step--sm"
                    aria-label="More"
                    onClick={() => setQty(item.key, item.qty + step)}
                  >
                    <Plus size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="text-btn"
                    aria-label={`Remove ${food.name}`}
                    onClick={() => remove(item.key)}
                  >
                    Remove
                  </button>
                </div>
                {units.length > 1 && !item.dish ? (
                  <ChoiceChips
                    label="Unit"
                    options={units.map((u) => ({
                      value: u.name,
                      label: u.g === 1 ? 'grams' : u.name,
                    }))}
                    value={unit.name}
                    onChange={(v) => {
                      const next = unitOf(food, v);
                      const grams = gramsFor(unit, item.qty);
                      setUnit(item.key, v, next.g === 1 ? Math.round(grams) : 1);
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </section>
      ))}
      {lines.length ? (
        <ChoiceChips
          solid
          label="Meal"
          options={[
            ...STANDARD_MEALS.map((m) => ({ value: m as string, label: mealLabel(m) })),
            ...(isStandardMeal(startMeal) ? [] : [{ value: startMeal, label: startMeal }]),
          ]}
          value={meal}
          onChange={setMeal}
        />
      ) : null}
    </SubScreen>
  );
}
