import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logMealTemplate, mealTemplatesWithItems, undoLogs } from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import type { LocalDate } from '../../domain/localDate';
import { sumNutrients } from '../../domain/nutrition';
import { useToastStore } from '../../stores/toastStore';
import { kcalText, mealLabel, useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

/** The saved meals with a one-tap add (used on My meals and in Add food's My meals tab). */
export function SavedMealList({ date, meal }: { date: LocalDate; meal: string }) {
  const db = useDb();
  const navigate = useNavigate();
  const show = useToastStore((s) => s.show);
  const [busy, setBusy] = useState(false);
  const meals = useLiveQuery(() => mealTemplatesWithItems(db), [db]);
  if (!meals) return null;
  if (!meals.length) {
    return (
      <p className="empty">
        No saved meals yet. On the Food tab, tap "Save as meal" under a meal you eat often.
      </p>
    );
  }
  const add = async (id: string, name: string) => {
    setBusy(true);
    try {
      const rows = await logMealTemplate(db, id, date, meal);
      show(`Added ${name} to ${mealLabel(meal)} · +${kcalText(sumNutrients(rows).kcal)} kcal`, () =>
        undoLogs(
          db,
          rows.map((r) => r.id),
        ),
      );
      navigate(`/food${date ? `?date=${date}` : ''}`);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'saved_meals' });
      setBusy(false);
    }
  };
  return (
    <div className="saved-meals">
      {meals.map(({ template, items, totals }) => (
        <section key={template.id} className="list-card saved-meal" aria-label={template.name}>
          <div className="saved-meal__main">
            <h2 className="saved-meal__title">{template.name}</h2>
            <p className="saved-meal__items">{items.map((i) => i.food.name).join(' · ')}</p>
            <p className="saved-meal__totals">
              {kcalText(totals.kcal)} kcal · {Math.round(totals.protein_g)} g P
            </p>
          </div>
          <button
            type="button"
            className="saved-meal__add"
            aria-label={`Add ${template.name} to ${mealLabel(meal)}`}
            disabled={busy}
            onClick={() => void add(template.id, template.name)}
          >
            <Plus size={22} aria-hidden="true" />
          </button>
        </section>
      ))}
    </div>
  );
}

/** My meals (SavedMeals.dc.html). */
export function SavedMealsScreen() {
  const { date, meal } = useFoodParams();
  return (
    <SubScreen title="My meals" eyebrow="One tap adds every item" backTo={`/food?date=${date}`}>
      <SavedMealList date={date} meal={meal} />
      <p className="hint">
        Save any meal from the food log with "Save as meal". Edits to a saved meal don't change past
        days.
      </p>
    </SubScreen>
  );
}
