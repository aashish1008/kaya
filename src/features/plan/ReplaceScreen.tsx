import { useState } from 'react';
import { Info } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { alwaysUse } from '../../db/repos/plan';
import type { Exercise } from '../../db/schema';
import { ExercisePreviewSheet } from '../exercise/ExercisePreviewSheet';
import { equipmentLabel } from './labels';
import '../../components/screen.css';
import '../workout/workout.css';

const FILTERS = ['all', 'machine', 'dumbbell', 'barbell', 'cable'] as const;
type Filter = (typeof FILTERS)[number];

function relation(current: Exercise, e: Exercise): string {
  if (current.easier_id === e.id) return 'Easier';
  if (current.harder_id === e.id) return 'Harder';
  if (e.mechanic === 'isolation' && current.mechanic === 'compound') return 'Isolation';
  if (e.equipment === 'machine') return 'Stable';
  return 'Same muscle';
}

/** Replace (mockup Replace): pick a same-muscle exercise to use in the plan from now on. */
export function ReplaceScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { id } = useParams();
  const [search] = useSearchParams();
  const pe = search.get('pe');
  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Exercise | null>(null);
  const data = useLiveQuery(async () => {
    const current = id ? await db.exercise.get(id) : undefined;
    if (!current) return null;
    const options = (
      await db.exercise.where('primary_muscle').equals(current.primary_muscle).toArray()
    )
      .filter((e) => e.id !== current.id)
      .sort((a, b) => {
        const rank = (e: Exercise) =>
          e.id === current.easier_id ? 0 : e.id === current.harder_id ? 1 : 2;
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
      });
    return { current, options };
  }, [db, id]);

  if (data === undefined) return null;
  if (data === null) {
    return (
      <SubScreen title="Exercise not found" backTo="/plan">
        <p className="empty">This exercise is not in the library.</p>
      </SubScreen>
    );
  }
  const { current, options } = data;
  const shown = options.filter((e) => filter === 'all' || e.equipment === filter);
  const choice = options.find((e) => e.id === picked);

  const use = async () => {
    if (!pe || !choice) return;
    try {
      await alwaysUse(db, pe, choice.id);
      navigate('/plan', { replace: true });
    } catch (e) {
      await logDiagnostic(db, e, { screen: 'replace' });
      setError('Could not save. Please try again.');
    }
  };

  return (
    <SubScreen
      eyebrow={`Replacing ${current.name.toLowerCase()}`}
      title="Pick a replacement"
      actions={
        <div className="bottom-actions__row">
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            disabled={!choice || !pe}
            onClick={() => void use()}
          >
            {choice ? `Use ${choice.name.toLowerCase()}` : 'Pick an exercise'}
          </button>
        </div>
      }
    >
      <div className="chip-row" role="radiogroup" aria-label="Equipment">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={filter === f}
            className="chip"
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : equipmentLabel(f)}
          </button>
        ))}
      </div>
      <div className="list-card" role="radiogroup" aria-label="Replacement">
        {shown.length === 0 ? (
          <p className="empty">Nothing for this muscle with that equipment.</p>
        ) : null}
        {shown.map((e, i) => (
          <div key={e.id} style={{ display: 'contents' }}>
            {i > 0 ? <div className="list-card__divider" aria-hidden="true" /> : null}
            <div className="pick-row">
              <button
                type="button"
                role="radio"
                aria-checked={picked === e.id}
                className={`list-row${picked === e.id ? ' tone-accent' : ''}`}
                onClick={() => setPicked(e.id)}
              >
                <span className="list-row__main">
                  <span className="list-row__title">{e.name}</span>
                  <span className="list-row__sub">
                    {[equipmentLabel(e.equipment), relation(current, e)]
                      .filter((x) => x !== 'Same muscle')
                      .join(' · ')}
                  </span>
                </span>
                <span
                  className={`swap__radio${picked === e.id ? ' swap__radio--on' : ''}`}
                  aria-hidden="true"
                >
                  <span />
                </span>
              </button>
              <button
                type="button"
                className="pick-row__preview"
                aria-label={`Preview ${e.name}`}
                onClick={() => setPreview(e)}
              >
                <Info size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="hint">
        Keeps your sets and reps. Weights start from your first logged session with the new
        exercise.
      </p>
      {!pe ? <p className="empty">Open this from a day in your plan to replace it there.</p> : null}
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
      {preview ? (
        <ExercisePreviewSheet
          exercise={preview}
          actionLabel={picked === preview.id ? 'Picked' : 'Pick this exercise'}
          onAction={() => {
            setPicked(preview.id);
            setPreview(null);
          }}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </SubScreen>
  );
}
