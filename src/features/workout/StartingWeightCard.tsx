import { useState } from 'react';
import { NumberField } from '../../components/NumberField';
import { SET_IDX } from '../../db/schema';
import type { WorkoutItem } from './sessionData';

type Props = {
  item: WorkoutItem;
  /** Logs one light try as a warm-up set. */
  onTry: (weightKg: number, reps: number) => void;
  onLightest: (kg: number) => void;
  onUse: (weightKg: number) => void;
  /** Removes the last try (a mistaken "Too easy", or the step up was too heavy). */
  onUndo: (setId: string) => void;
};

const kg = (n: number) => `${Number(n.toFixed(2))} kg`;

/**
 * "Find your starting weight" (first time on a loaded exercise). Start at the lightest
 * setting, add one jump at a time, stop when the target reps leave 3–4 in the tank.
 */
export function StartingWeightCard({ item, onTry, onLightest, onUse, onUndo }: Props) {
  const inc = item.incrementKg || 1;
  const assisted = item.exercise.load === 'assisted';
  const reserve =
    item.rir.min === item.rir.max ? `${item.rir.min}` : `${item.rir.min}–${item.rir.max}`;
  const lightest = item.setting?.lightest_kg ?? null;
  const tries = item.sets
    .filter((s) => s.is_warmup === 1 && s.set_idx >= SET_IDX.startingTry)
    .sort((a, b) => a.set_idx - b.set_idx);
  const lastTry = tries[tries.length - 1];
  // Assisted machines start at the most help and take help away (less help = harder).
  const next =
    lightest == null
      ? null
      : Math.max(0, Number((lightest + (assisted ? -1 : 1) * tries.length * inc).toFixed(2)));
  const [lightestDraft, setLightestDraft] = useState<number | null>(null);
  const reps = item.reps;
  const machine = item.exercise.equipment === 'machine' || item.exercise.equipment === 'cable';

  return (
    <section className="start-card" aria-labelledby="start-title">
      <h2 id="start-title" className="start-card__title">
        Find your starting weight
      </h2>
      <p className="start-card__lead">
        First time on <strong>{item.exercise.name}</strong>. Start light and work up. You only do
        this once.
      </p>
      <NumberField
        label={
          assisted
            ? 'Most help on this machine'
            : machine
              ? 'Lightest setting on this machine'
              : 'Lightest weight you have'
        }
        unit="kg"
        decimals={1}
        commitOnBlur
        value={lightestDraft ?? lightest}
        onChange={(v) => {
          setLightestDraft(v);
          if (v != null && (assisted ? v >= 0 : v > 0)) onLightest(v);
        }}
        hint={
          assisted
            ? 'More weight on this machine means more help. Start with the most.'
            : machine
              ? 'The first plate or pin on the stack. You can change it later.'
              : 'The smallest dumbbell or plate you would use.'
        }
      />
      {next != null ? (
        <>
          <ol className="start-card__steps">
            <li>
              Do <strong>{reps} reps</strong> {assisted ? 'with' : 'at'} <strong>{kg(next)}</strong>
              {assisted ? ' of help' : ''}.
            </li>
            <li>
              Too easy (you could do more than {item.rir.max} extra reps)?{' '}
              {assisted ? 'Take off' : 'Add'} <strong>{kg(inc)}</strong>
              {assisted ? ' of help' : ''} and try again.
            </li>
            <li>
              Stop adding weight when rep {reps} feels like you have only{' '}
              <strong>{reserve} reps left</strong>.
            </li>
          </ol>
          <p className="start-card__note">
            The {assisted ? 'setting' : 'weight'} where you stop is your{' '}
            <strong>working weight</strong>. The {assisted ? 'easier' : 'lighter'} tries count as
            warm-ups.
          </p>
          {tries.length ? (
            <p className="start-card__tries">
              Tried: {tries.map((t) => kg(t.weight_kg)).join(' · ')}
            </p>
          ) : null}
          <div className="start-card__actions">
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              onClick={() => onTry(next, reps)}
            >
              Too easy: {assisted ? `take off ${kg(inc)} of help` : `add ${kg(inc)}`}
            </button>
            {lastTry ? (
              <button
                type="button"
                className="btn-lg btn-lg--secondary"
                onClick={() => onUndo(lastTry.id)}
              >
                Too heavy: go back to {kg(lastTry.weight_kg)}
              </button>
            ) : null}
            <button type="button" className="btn-lg btn-lg--primary" onClick={() => onUse(next)}>
              Use {kg(next)} as my working weight
            </button>
          </div>
        </>
      ) : (
        <p className="start-card__note">Enter the lightest setting to begin.</p>
      )}
    </section>
  );
}
