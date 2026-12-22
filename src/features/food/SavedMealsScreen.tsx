import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import {
  deleteMealTemplate,
  logMealTemplate,
  mealTemplatesWithItems,
  undoLogs,
} from '../../db/repos/food';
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
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const meals = useLiveQuery(() => mealTemplatesWithItems(db), [db]);
  if (!meals) return null;
  if (!meals.length) {
    return (
      <p className="empty">
        No saved meals yet. On the Food tab, tap “Save as meal” under a meal you eat often.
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
      navigate(`/food?date=${date}`, { replace: true });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'saved_meals' });
      show("Couldn't save. Try again.");
      setBusy(false);
    }
  };
  return (
    <div className="saved-meals">
      {meals.map(({ template, items, totals }) => {
        // Saved values come from today's food values; unchecked ones are not shown as exact.
        const approx = items.some((i) => !i.food.verified) ? '≈ ' : '';
        return (
          <section key={template.id} className="list-card saved-meal" aria-label={template.name}>
            <div className="saved-meal__main">
              <h2 className="saved-meal__title">{template.name}</h2>
              <p className="saved-meal__items">
                {items.map((i) => `${i.food.name} ${Math.round(i.grams)} g`).join(' · ')}
              </p>
              <p className="saved-meal__totals">
                {approx}
                {kcalText(totals.kcal)} kcal · {Math.round(totals.protein_g)} g P
              </p>
            </div>
            <button
              type="button"
              className="icon-btn saved-meal__del"
              aria-label={`Delete ${template.name}`}
              onClick={() => setDeleting({ id: template.id, name: template.name })}
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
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
        );
      })}
      {deleting ? (
        <ConfirmSheet
          title={`Delete ${deleting.name}?`}
          message="It goes from My meals. Days you already logged stay as they are."
          confirmLabel="Delete"
          destructive
          onConfirm={() => {
            const d = deleting;
            setDeleting(null);
            deleteMealTemplate(db, d.id).then(
              () => show(`Deleted ${d.name}`),
              (e: unknown) => {
                void logDiagnostic(db, e, { screen: 'saved_meals' });
                show("Couldn't delete. Try again.");
              },
            );
          }}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

/** My meals (SavedMeals.dc.html). */
export function SavedMealsScreen() {
  const db = useDb();
  const { date, meal } = useFoodParams();
  const count = useLiveQuery(() => db.meal_template.count(), [db]);
  return (
    <SubScreen
      historyBack
      title="My meals"
      eyebrow="One tap adds every item"
      backTo={`/food?date=${date}`}
    >
      <SavedMealList date={date} meal={meal} />
      {count ? (
        <p className="hint">
          Save more from the Food tab with “Save as meal”. Deleting a saved meal never changes days
          you already logged.
        </p>
      ) : null}
    </SubScreen>
  );
}
