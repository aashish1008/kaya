import { useState } from 'react';
import { useNavigate } from 'react-router';
import { NumberField } from '../../components/NumberField';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { quickAdd, undoLogs } from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import { LIMITS } from '../../db/schema';
import { useToastStore } from '../../stores/toastStore';
import { kcalText, mealLabel, useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

type Num = number | null;

/** Quick add: calories and macros only, for food you can't look up. */
export function QuickAddScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date, meal } = useFoodParams();
  const show = useToastStore((s) => s.show);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<Num>(null);
  const [protein, setProtein] = useState<Num>(null);
  const [carbs, setCarbs] = useState<Num>(null);
  const [fat, setFat] = useState<Num>(null);
  const [busy, setBusy] = useState(false);

  const tooMuch = kcal != null && kcal > LIMITS.logKcal[1];
  const ready = kcal != null && kcal > 0 && !tooMuch;
  const add = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const row = await quickAdd(db, {
        date,
        meal,
        name: name.trim() || 'Quick add',
        kcal,
        protein_g: protein ?? 0,
        carbs_g: carbs ?? 0,
        fat_g: fat ?? 0,
        fibre_g: 0,
      });
      show(`Added to ${mealLabel(meal)} · +${kcalText(row.kcal)} kcal`, () =>
        undoLogs(db, [row.id]),
      );
      navigate(`/food?date=${date}`, { replace: true });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'quick_add' });
      show("Couldn't save. Try again.");
      setBusy(false);
    }
  };

  return (
    <SubScreen
      historyBack
      backTo={`/food?date=${date}`}
      title="Quick add"
      eyebrow={`Adding to ${mealLabel(meal)}`}
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          disabled={!ready || busy}
          onClick={() => void add()}
        >
          Add to {mealLabel(meal)}
        </button>
      }
    >
      <div className="field">
        <label className="field__label" htmlFor="qa-name">
          Name
        </label>
        <input
          id="qa-name"
          className="text-field"
          type="text"
          maxLength={120}
          placeholder="e.g. Office canteen thali"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="grid2">
        <NumberField
          label="Calories"
          unit="kcal"
          value={kcal}
          onChange={setKcal}
          decimals={0}
          integer
        />
        <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} decimals={1} />
      </div>
      <div className="grid2">
        <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} decimals={1} />
        <NumberField label="Fat" unit="g" value={fat} onChange={setFat} decimals={1} />
      </div>
      {tooMuch ? (
        <p className="field__error" role="alert">
          Up to {LIMITS.logKcal[1].toLocaleString('en-GB')} kcal at a time.
        </p>
      ) : null}
      <p className="muted-note">
        Quick adds count toward your day but aren't saved as a food. If you eat it often, create the
        food instead.
      </p>
    </SubScreen>
  );
}
