import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useDb } from '../../db/DbContext';
import { restore } from '../../db/repos/base';
import {
  copyMeal,
  deleteFoodLog,
  foodLogFor,
  saveMealFromLog,
  undoLogs,
} from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import { targetsOn } from '../../db/repos/profile';
import type { FoodLog } from '../../db/schema';
import { addDays, formatDisplayDate } from '../../domain/localDate';
import { isLowProteinMeal, mealsOfDay, sumNutrients } from '../../domain/nutrition';
import { MEAL_PROTEIN_MIN_G } from '../../domain/constants';
import { useToastStore } from '../../stores/toastStore';
import { defaultMeal, gText, kcalText, mealLabel, useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

const MACROS = [
  { key: 'protein_g', label: 'Protein', color: 'var(--protein)' },
  { key: 'carbs_g', label: 'Carbs', color: 'var(--carbs)' },
  { key: 'fat_g', label: 'Fat', color: 'var(--fat)' },
  { key: 'fibre_g', label: 'Fibre', color: 'var(--fibre)' },
] as const;

/** Food tab (Food.dc.html / Added.dc.html): day totals against targets and the day's meals. */
export function FoodScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date } = useFoodParams();
  const t = useToday();
  const show = useToastStore((s) => s.show);
  const [item, setItem] = useState<FoodLog | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [mealName, setMealName] = useState('');

  const data = useLiveQuery(async () => {
    const [rows, yesterday, targets] = await Promise.all([
      foodLogFor(db, date),
      foodLogFor(db, addDays(date, -1)),
      targetsOn(db, date),
    ]);
    const ids = [...new Set(rows.flatMap((r) => (r.food_id ? [r.food_id] : [])))];
    const foods = await db.food.bulkGet(ids);
    // Foods whose values are still being checked are never shown as exact.
    const unverified = new Set(foods.flatMap((f) => (f && !f.verified ? [f.id] : [])));
    return { rows, yesterday, targets, unverified };
  }, [db, date]);
  if (!data) return null;
  const { rows, yesterday, targets, unverified } = data;
  const fail = (e: unknown) => {
    void logDiagnostic(db, e, { screen: 'food' });
    show("Couldn't save. Try again.");
  };
  const approx = (r: FoodLog) => (r.food_id != null && unverified.has(r.food_id) ? '≈ ' : '');
  const totals = sumNutrients(rows);
  const meals = mealsOfDay(rows);
  const isToday = date === t;
  const go = (d: string) => navigate(d === t ? '/food' : `/food?date=${d}`, { replace: true });
  const addLink = (meal: string) => `/food/add?date=${date}&meal=${encodeURIComponent(meal)}`;

  const remove = async (row: FoodLog) => {
    setItem(null);
    try {
      await deleteFoodLog(db, row.id);
      show(`Removed ${row.name_snapshot}`, () => restore(db, 'food_log', row.id));
    } catch (e) {
      fail(e);
    }
  };
  const copy = async (meal: string) => {
    try {
      const copied = await copyMeal(db, addDays(date, -1), date, meal);
      const kcal = sumNutrients(copied).kcal;
      show(`Copied to ${mealLabel(meal)} · +${kcalText(kcal)} kcal`, () =>
        undoLogs(
          db,
          copied.map((r) => r.id),
        ),
      );
    } catch (e) {
      fail(e);
    }
  };
  const saveMeal = async () => {
    const meal = saving;
    const name = mealName.trim();
    if (!meal || !name) return;
    setSaving(null);
    setMealName('');
    try {
      await saveMealFromLog(db, name, date, meal);
      show(`Saved “${name}” to My meals`);
    } catch (e) {
      fail(e);
    }
  };

  const kcalTarget = targets?.kcal ?? null;
  const left = kcalTarget != null ? kcalTarget - totals.kcal : null;

  return (
    <>
      <ScreenHeader
        title="Food"
        eyebrow={formatDisplayDate(date)}
        action={
          <Link className="food-add" to={addLink(defaultMeal(date))} aria-label="Add food">
            <Plus size={16} aria-hidden="true" /> Add food
          </Link>
        }
      />
      <div className="food-day">
        <div className="food-daypick">
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous day"
            onClick={() => go(addDays(date, -1))}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          {isToday ? (
            <span className="food-daypick__label">Today</span>
          ) : (
            <button type="button" className="text-btn food-daypick__label" onClick={() => go(t)}>
              Back to today
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label="Next day"
            disabled={date >= t}
            onClick={() => go(addDays(date, 1))}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>

        <section
          className="list-card food-totals"
          aria-label={isToday ? 'Today’s totals' : `Totals for ${formatDisplayDate(date)}`}
        >
          <div className="food-totals__head">
            <p className="food-totals__kcal">
              <span className="food-totals__big">{kcalText(totals.kcal)}</span>
              {kcalTarget != null ? (
                <span className="food-totals__of"> / {kcalText(kcalTarget)} kcal</span>
              ) : (
                ' kcal'
              )}
            </p>
            {left != null ? (
              <p className={left >= 0 ? 'food-totals__left' : 'food-totals__over'}>
                {left >= 0 ? `${kcalText(left)} left` : `${kcalText(-left)} over`}
              </p>
            ) : null}
          </div>
          <div className="food-macros">
            {MACROS.map((m) => {
              const have = totals[m.key];
              const aim = targets?.[m.key] ?? null;
              const pct = aim ? Math.min(100, (have / aim) * 100) : 0;
              return (
                <div key={m.key} className="food-macro">
                  <span className="food-macro__bar" aria-hidden="true">
                    <span style={{ width: `${pct}%`, background: m.color }} />
                  </span>
                  <span className="food-macro__label">{m.label}</span>
                  <span className="food-macro__value">
                    {Math.round(have)}
                    {aim != null ? `/${aim}` : ''} g
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <Link className="food-search" to={addLink(defaultMeal(date))}>
          <Search size={18} aria-hidden="true" />
          <span>Search paneer, dal, roti, eggs…</span>
        </Link>

        {meals.map((m) => {
          const label = mealLabel(m.meal);
          const yesterdayHas = yesterday.some((r) => r.meal === m.meal);
          const hasFoods = m.items.some((r) => r.food_id);
          return (
            <section
              key={m.meal}
              className={`list-card food-meal${m.items.length ? '' : ' food-meal--empty'}`}
              aria-label={label}
            >
              <div className="food-meal__head">
                <h2 className="food-meal__title">{label}</h2>
                <span className="food-meal__total">
                  {m.items.length
                    ? `${kcalText(m.totals.kcal)} kcal · ${Math.round(m.totals.protein_g)} g P`
                    : ''}
                </span>
              </div>
              {m.items.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="food-item"
                  aria-label={`${r.name_snapshot}, ${r.food_id ? gText(r.grams) : 'quick add'}, ${approx(r) ? 'about ' : ''}${kcalText(r.kcal)} kcal`}
                  onClick={() => setItem(r)}
                >
                  <span className="food-item__main">
                    <span className="food-item__name">{r.name_snapshot}</span>
                    <span className="food-item__qty">
                      {r.food_id ? gText(r.grams) : 'Quick add'}
                      {approx(r) ? ' · check value' : ''}
                    </span>
                  </span>
                  <span className="food-item__vals">
                    <span className="food-item__kcal">
                      {approx(r)}
                      {kcalText(r.kcal)} kcal
                    </span>
                    <span className="food-item__p">{Math.round(r.protein_g)} g P</span>
                  </span>
                </button>
              ))}
              {isLowProteinMeal(m.totals) ? (
                <p className="food-meal__note">
                  Under {MEAL_PROTEIN_MIN_G} g protein. Adding curd, eggs, dal or another protein
                  would help.
                </p>
              ) : null}
              <div className="food-meal__actions">
                <Link className="text-btn" to={addLink(m.meal)} aria-label={`Add to ${label}`}>
                  + Add
                </Link>
                {!m.items.length && yesterdayHas ? (
                  <button
                    type="button"
                    className="text-btn"
                    aria-label={`Copy yesterday's ${label}`}
                    onClick={() => void copy(m.meal)}
                  >
                    Copy yesterday
                  </button>
                ) : null}
                {hasFoods ? (
                  <button
                    type="button"
                    className="text-btn"
                    aria-label={`Save ${label} as a meal`}
                    onClick={() => setSaving(m.meal)}
                  >
                    Save as meal
                  </button>
                ) : null}
              </div>
            </section>
          );
        })}
        <Link
          className="text-btn food-mymeals"
          to={`/food/meals?date=${date}&meal=${defaultMeal(date)}`}
        >
          My meals
        </Link>
      </div>

      {item ? (
        <ConfirmSheet
          title={item.name_snapshot}
          message={`${item.food_id ? gText(item.grams) : 'Quick add'} · ${kcalText(item.kcal)} kcal · ${Math.round(item.protein_g)} g protein. Remove it from ${mealLabel(item.meal)}?`}
          confirmLabel="Remove"
          destructive
          onConfirm={() => void remove(item)}
          onCancel={() => setItem(null)}
        />
      ) : null}
      {saving ? (
        <ConfirmSheet
          title={`Save ${mealLabel(saving)} as a meal`}
          message="Add the same foods again later with one tap from My meals."
          confirmLabel="Save meal"
          confirmDisabled={!mealName.trim()}
          onConfirm={() => void saveMeal()}
          onCancel={() => {
            setSaving(null);
            setMealName('');
          }}
        >
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              void saveMeal();
            }}
          >
            <label className="field__label" htmlFor="meal-name">
              Name
            </label>
            <input
              id="meal-name"
              className="text-field"
              type="text"
              maxLength={80}
              enterKeyHint="done"
              value={mealName}
              onChange={(e) => setMealName(e.target.value)}
            />
          </form>
        </ConfirmSheet>
      ) : null}
    </>
  );
}
