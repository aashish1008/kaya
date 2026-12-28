import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router';
import { ChoiceChips } from '../../components/ChoiceChips';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logFoods, undoLogs } from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import type { Food } from '../../db/schema';
import { STANDARD_MEALS } from '../../domain/constants';
import { partSnapshot } from '../../domain/cooking';
import { unitsFor, type Unit } from '../../domain/portions';
import { parseNumber } from '../../lib/number';
import { usePlateStore, type PlateItem } from '../../stores/plateStore';
import { useToastStore } from '../../stores/toastStore';
import { amountProblem, convertQty, itemsText, plateLine, unitOf, unitShort } from './plateLines';
import { isStandardMeal, kcalText, mealLabel, useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

const fmt = (n: number) => String(Math.round(n * 10) / 10);
const approx = (food: Food) => (food.verified ? '' : '≈ ');

/** Your plate (v1.2.0): review the foods picked on Add food, then add them all to one meal. */
export function PlateScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const location = useLocation();
  const { date, meal: startMeal, query } = useFoodParams();
  const { items, clear } = usePlateStore();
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
    return l ? [{ item, ...l, problem: amountProblem(l.grams, l.n.kcal) }] : [];
  });
  const total = lines.reduce((s, l) => s + Math.max(0, l.n.kcal), 0);
  const anyApprox = lines.some((l) => !l.food.verified);
  const valid = lines.length > 0 && lines.every((l) => !l.problem);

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
      // Back past Add food to Food (as Portion does), or straight there from a direct link.
      if (location.key === 'default') navigate(`/food?date=${date}`, { replace: true });
      else navigate(-2);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'plate' });
      show("Couldn't save. Nothing was added.");
      setBusy(false);
    }
  };

  // Plain foods first under "Foods", then each cooking-guide dish under its name.
  const groups = new Map<string, typeof lines>();
  for (const l of lines) {
    const k = l.item.dish ?? '';
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }

  return (
    <SubScreen
      historyBack
      title="Your plate"
      eyebrow={`${itemsText(lines.length)} · ${anyApprox ? '≈ ' : ''}${kcalText(total)} kcal`}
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
          {dish ? (
            <p className="muted-note plate-note">
              Estimate from the cooking guide. Adjust if you know the amounts.
            </p>
          ) : null}
          {group.map((l) => (
            <PlateRow
              key={l.item.key}
              item={l.item}
              food={l.food}
              unit={l.unit}
              grams={l.grams}
              kcal={l.n.kcal}
              problem={l.problem}
            />
          ))}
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

type RowProps = {
  item: PlateItem;
  food: Food;
  unit: Unit;
  grams: number;
  kcal: number;
  problem: string | null;
};

/** One food on the plate: amount in its unit (typed text kept while typing), unit, remove. */
function PlateRow({ item, food, unit, grams, kcal, problem }: RowProps) {
  const { setQty, setUnit, remove } = usePlateStore();
  // What is typed ("1.", "") stays as typed; the plate keeps the last number that parses.
  const [text, setText] = useState<string | null>(null);
  const units = unitsFor(food);
  const step = unit.g === 1 ? 10 : 1;
  const qty = text == null ? item.qty : (parseNumber(text) ?? 0);
  const stepTo = (v: number) => {
    setText(null);
    setQty(item.key, Math.round(Math.max(0, v) * 10) / 10);
  };
  return (
    <div className="plate-row" role="group" aria-label={food.name}>
      <div className="plate-row__head">
        <span className="plate-row__name">{food.name}</span>
        <span className="plate-row__kcal">
          {approx(food)}
          {kcalText(Math.max(0, kcal))} kcal
        </span>
        <button
          type="button"
          className="plate-row__remove"
          aria-label={`Remove ${food.name}`}
          onClick={() => remove(item.key)}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="plate-row__amount">
        <button
          type="button"
          className="portion-step portion-step--sm"
          aria-label={`Less ${food.name}`}
          disabled={qty <= step}
          onClick={() => stepTo(qty - step)}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <label className="plate-row__qty">
          <input
            aria-label={`Amount in ${unit.g === 1 ? 'grams' : unit.name}`}
            inputMode="decimal"
            type="text"
            value={text ?? fmt(item.qty)}
            onChange={(e) => {
              setText(e.target.value);
              const v = parseNumber(e.target.value);
              setQty(item.key, v != null && v >= 0 ? v : 0);
            }}
            onBlur={() => setText(null)}
          />
          <span>{unit.g === 1 ? 'g' : unitShort(unit.name)}</span>
        </label>
        <button
          type="button"
          className="portion-step portion-step--sm"
          aria-label={`More ${food.name}`}
          onClick={() => stepTo(qty + step)}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      {unit.g !== 1 ? <p className="portion-grams">= {fmt(grams)} g</p> : null}
      {problem && (text == null || text.trim() !== '') ? (
        <p className="field__error" role="alert">
          {problem}
        </p>
      ) : null}
      {units.length > 1 && !item.dish ? (
        <ChoiceChips
          solid
          label="Unit"
          options={units.map((u) => ({ value: u.name, label: u.g === 1 ? 'grams' : u.name }))}
          value={unit.name}
          onChange={(v) => {
            setText(null);
            setUnit(item.key, v, convertQty(unit.g, item.qty, unitOf(food, v).g));
          }}
        />
      ) : null}
    </div>
  );
}
