import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { allFoods, favouriteFoods, nutrientsFor, recentFoods } from '../../db/repos/food';
import type { Food } from '../../db/schema';
import { buildFoodIndex } from '../../domain/foodSearch';
import { gText, kcalText, mealLabel, useFoodParams } from './foodNav';
import { SavedMealList } from './SavedMealsScreen';
import { sourceLabel } from './foodText';
import '../../components/screen.css';
import './food.css';

type Tab = 'recent' | 'favourites' | 'meals';

/** Add food (AddFood.dc.html): search, Recent / Favourites / My meals, create or quick add. */
export function AddFoodScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date, meal, query } = useFoodParams();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('recent');

  const data = useLiveQuery(async () => {
    const [foods, recent, favourites] = await Promise.all([
      allFoods(db),
      recentFoods(db),
      favouriteFoods(db),
    ]);
    return { foods, recent, favourites };
  }, [db]);
  const index = useMemo(() => (data ? buildFoodIndex(data.foods) : null), [data]);
  if (!data || !index) return null;

  const boost = new Set([
    ...data.recent.map((r) => r.food.id),
    ...data.favourites.map((f) => f.id),
  ]);
  const results = q.trim() ? index.search(q, { boost }) : null;
  const open = (food: Food, grams?: number) =>
    navigate(`/food/portion/${food.id}?${query}${grams ? `&g=${grams}` : ''}`, {
      state: { fromAdd: true },
    });

  const row = (food: Food, grams?: number) => {
    const g = grams ?? (food.basis === 'perServing' ? (food.serving_g ?? 100) : 100);
    const n = nutrientsFor(food, g);
    const qty =
      food.basis === 'perServing' && food.serving_name && g === food.serving_g
        ? `${food.serving_name} (${gText(g)})`
        : gText(g);
    const meta = [
      qty,
      food.state === 'raw' ? 'raw weight' : food.state === 'cooked' ? 'cooked' : null,
      sourceLabel(food),
      food.verified ? null : 'check value',
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <button key={food.id} type="button" className="list-row" onClick={() => open(food, grams)}>
        <span className="list-row__main">
          <span className="list-row__title">{food.name}</span>
          <span className="list-row__sub">{meta}</span>
        </span>
        <span className="food-row__vals">
          <span className="food-row__kcal">{kcalText(n.kcal)} kcal</span>
          <span className="food-row__p">{Math.round(n.protein_g)} g P</span>
        </span>
      </button>
    );
  };

  const list = (rows: React.ReactNode[], empty: string) =>
    rows.length ? (
      <div className="list-card food-list">{rows}</div>
    ) : (
      <p className="empty">{empty}</p>
    );

  return (
    <SubScreen
      historyBack
      title="Add food"
      eyebrow={`Adding to ${mealLabel(meal)}`}
      backTo={`/food?date=${date}`}
    >
      <label className="food-searchbox">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search foods"
          placeholder="paneer, dal, roti, eggs…"
          value={q}
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>

      {results ? (
        <>
          <p className="visually-hidden" aria-live="polite">
            {results.length ? `${results.length} foods found` : 'No foods found'}
          </p>
          {list(
            results.map((f) => row(f)),
            `Nothing matches "${q.trim()}". Create it, or quick add the calories.`,
          )}
        </>
      ) : (
        <>
          <div className="chip-row" role="group" aria-label="Show">
            {(
              [
                ['recent', 'Recent'],
                ['favourites', 'Favourites'],
                ['meals', 'My meals'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className="chip"
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'recent'
            ? list(
                data.recent.map((r) => row(r.food, r.grams)),
                'Foods you log show up here.',
              )
            : null}
          {tab === 'favourites'
            ? list(
                data.favourites.map((f) => row(f)),
                'Tap the star on a food to keep it here.',
              )
            : null}
          {tab === 'meals' ? <SavedMealList date={date} meal={meal} /> : null}
        </>
      )}

      <div className="food-links">
        <Link className="text-btn" to={`/food/custom?${query}`}>
          Can't find it? Create food
        </Link>
        <Link className="text-btn" to={`/food/quick?${query}`}>
          Quick add kcal
        </Link>
      </div>
    </SubScreen>
  );
}
