import { useState } from 'react';
import { Minus, Plus, Star } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChoiceChips } from '../../components/ChoiceChips';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { allFoods, logFood, nutrientsFor, setFavourite, undoLogs } from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import { LIMITS } from '../../db/schema';
import { STANDARD_MEALS } from '../../domain/constants';
import { proteinPer100Kcal } from '../../domain/nutrition';
import { GRAMS, gramsFor, rawCookedPartner, unitsFor, type Unit } from '../../domain/portions';
import { parseNumber } from '../../lib/number';
import { usePlateStore } from '../../stores/plateStore';
import { useToastStore } from '../../stores/toastStore';
import { isStandardMeal, kcalText, mealLabel, useFoodParams } from './foodNav';
import { sourceLine } from './foodText';
import '../../components/screen.css';
import './food.css';

const OTHER = '__other';
const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** Portion (Portion.dc.html): how much, in which unit, to which meal. */
export function PortionScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [sp] = useSearchParams();
  const plateCount = usePlateStore((s) => s.items.length);
  const addToPlate = usePlateStore((s) => s.add);
  const { date, meal: startMeal } = useFoodParams();
  const show = useToastStore((s) => s.show);
  const foods = useLiveQuery(() => allFoods(db), [db]);
  const food = foods?.find((f) => f.id === id);

  const startG = parseNumber(sp.get('g') ?? '');
  const [unitName, setUnitName] = useState<string | null>(null);
  const [qtyText, setQtyText] = useState<string | null>(null);
  const [meal, setMeal] = useState(startMeal);
  const [other, setOther] = useState(isStandardMeal(startMeal) ? '' : startMeal);
  const [busy, setBusy] = useState(false);

  if (foods === undefined) return null;
  if (!food) {
    return (
      <SubScreen historyBack title="Food not found" backTo={`/food?date=${date}`}>
        <p className="empty">This food is no longer in your list.</p>
      </SubScreen>
    );
  }

  const units = unitsFor(food);
  // Start on the food's serving for per-serving foods, else grams.
  const initialUnit: Unit =
    (startG == null && food.basis === 'perServing'
      ? units.find((u) => u.name === food.serving_name)
      : undefined) ?? GRAMS;
  const unit = units.find((u) => u.name === unitName) ?? initialUnit;
  const defaultQty = unit.g === 1 ? (startG ?? food.serving_g ?? 100) : 1;
  const qty = qtyText == null ? defaultQty : (parseNumber(qtyText) ?? 0);
  const grams = gramsFor(unit, qty);
  const full = nutrientsFor(food, grams);
  const tooMuch = full.kcal > LIMITS.logKcal[1];
  const valid = grams > 0 && grams <= LIMITS.foodGrams[1] && !tooMuch;
  const n = nutrientsFor(food, valid ? grams : 0);
  const per100 = nutrientsFor(food, 100);
  // Protein density only matters for foods with some protein (not oil, ghee or sugar).
  const density = per100.protein_g >= 1 ? proteinPer100Kcal(per100) : null;
  const partner = rawCookedPartner(food, foods);
  const chosenMeal = meal === OTHER ? other.trim() : meal;
  const step = unit.g === 1 ? 10 : 1;
  const setQty = (v: number) => setQtyText(fmt(Math.max(0, v)));

  const fromAdd = Boolean((location.state as { fromAdd?: boolean } | null)?.fromAdd);
  const toPlate = () => {
    if (!valid) return;
    addToPlate({ foodId: food.id, unitName: unit.name, qty });
    navigate(-1);
  };

  const add = async () => {
    if (!valid || !chosenMeal) return;
    setBusy(true);
    try {
      const row = await logFood(db, { date, meal: chosenMeal, food, grams });
      show(`Added to ${mealLabel(chosenMeal)} · +${kcalText(row.kcal)} kcal`, () =>
        undoLogs(db, [row.id]),
      );
      if (location.key === 'default') navigate(`/food?date=${date}`);
      else navigate(fromAdd ? -2 : -1);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'portion' });
      show("Couldn't save. Try again.");
      setBusy(false);
    }
  };

  const mealOptions = [
    ...STANDARD_MEALS.map((m) => ({ value: m as string, label: mealLabel(m) })),
    { value: OTHER, label: 'Other…' },
  ];

  return (
    <SubScreen
      historyBack
      title={food.name}
      eyebrow={sourceLine(food)}
      backTo={`/food/add?date=${date}&meal=${encodeURIComponent(startMeal)}`}
      actions={
        fromAdd && plateCount > 0 ? (
          // Foods already on the plate: this one joins them (never logged on its own).
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            disabled={!valid}
            onClick={toPlate}
          >
            Add to plate
          </button>
        ) : (
          <div className={fromAdd ? 'bottom-actions__row' : undefined}>
            {fromAdd ? (
              <button
                type="button"
                className="btn-lg btn-lg--secondary"
                disabled={busy || !valid}
                onClick={toPlate}
              >
                Add to plate
              </button>
            ) : null}
            <button
              type="button"
              className="btn-lg btn-lg--primary"
              disabled={busy || !valid || !chosenMeal}
              onClick={() => void add()}
            >
              Add to {chosenMeal ? mealLabel(chosenMeal) : 'meal'}
            </button>
          </div>
        )
      }
    >
      <div className="portion-amount">
        <button
          type="button"
          className="portion-step"
          aria-label="Less"
          disabled={qty <= step}
          onClick={() => setQty(qty - step)}
        >
          <Minus size={22} aria-hidden="true" />
        </button>
        <label className="portion-qty">
          <input
            aria-label={`Amount in ${unit.g === 1 ? 'grams' : unit.name}`}
            inputMode="decimal"
            type="text"
            value={qtyText ?? fmt(defaultQty)}
            onChange={(e) => setQtyText(e.target.value)}
          />
          <span className="portion-unit">{unit.g === 1 ? 'g' : unit.name}</span>
        </label>
        <button
          type="button"
          className="portion-step"
          aria-label="More"
          onClick={() => setQty(qty + step)}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      </div>
      {unit.g !== 1 ? <p className="portion-grams">= {fmt(grams)} g</p> : null}
      {tooMuch ? (
        <p className="field__error" role="alert">
          That's too much for one entry. Log it in smaller parts.
        </p>
      ) : grams > LIMITS.foodGrams[1] ? (
        <p className="field__error" role="alert">
          Up to {LIMITS.foodGrams[1]} g at a time.
        </p>
      ) : null}

      {units.length > 1 ? (
        <ChoiceChips
          solid
          label="Unit"
          options={units.map((u) => ({
            value: u.name,
            label: u.g === 1 ? 'grams' : `${u.name} (${fmt(u.g)} g)`,
          }))}
          value={unit.name}
          onChange={(v) => {
            setUnitName(v);
            setQtyText(null);
          }}
        />
      ) : null}

      {partner ? (
        <ChoiceChips
          solid
          label="Weighed"
          options={[
            { value: 'raw', label: 'Raw' },
            { value: 'cooked', label: 'Cooked' },
          ]}
          value={food.state}
          onChange={(v) => {
            if (v !== food.state)
              navigate(`/food/portion/${partner.id}?${sp.toString()}`, {
                replace: true,
                state: location.state,
              });
          }}
        />
      ) : null}

      <div className="grid4 portion-tiles">
        {(
          [
            ['kcal', kcalText(n.kcal)],
            ['Protein', fmt(n.protein_g)],
            ['Carbs', fmt(n.carbs_g)],
            ['Fat', fmt(n.fat_g)],
          ] as const
        ).map(([label, v]) => (
          <div key={label} className="stat-tile">
            <span className="stat-tile__label">{label}</span>
            <span className="stat-tile__value">{v}</span>
          </div>
        ))}
      </div>

      {density != null ? (
        <p className="hint">
          {density >= 10
            ? `${food.name} gives about ${fmt(density)} g protein per 100 kcal: a strong protein source.`
            : `${food.name} gives about ${fmt(density)} g protein per 100 kcal. Chicken, egg whites, soya, whey or Greek yogurt give 10 or more for the same calories.`}
        </p>
      ) : null}
      {!food.verified && food.check_note ? (
        <p className="muted-note">Being checked: {food.check_note}</p>
      ) : null}

      <ChoiceChips
        solid
        label="Meal"
        options={mealOptions}
        value={isStandardMeal(meal) ? meal : OTHER}
        onChange={setMeal}
      />
      {meal === OTHER ? (
        <div className="field">
          <label className="field__label" htmlFor="other-meal">
            Meal name
          </label>
          <input
            id="other-meal"
            className="text-field"
            type="text"
            maxLength={40}
            placeholder="e.g. Pre-workout"
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
        </div>
      ) : null}

      <button
        type="button"
        className="text-btn portion-fav"
        aria-pressed={food.is_favourite === 1}
        onClick={() => void setFavourite(db, food.id, food.is_favourite !== 1)}
      >
        <Star size={18} aria-hidden="true" fill={food.is_favourite ? 'currentColor' : 'none'} />
        {food.is_favourite ? 'In favourites' : 'Add to favourites'}
      </button>
    </SubScreen>
  );
}
