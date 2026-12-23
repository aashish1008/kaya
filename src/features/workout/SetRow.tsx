import { useState } from 'react';
import { Check } from 'lucide-react';
import { fromKg, toLoadKg, type WeightUnit } from '../../domain/units';
import { parseNumber } from '../../lib/number';

export type SetRowValue = { weightKg: number; reps: number | null; done: boolean };

type Props = {
  /** "1", "2"… or "W1" for warm-ups. */
  label: string;
  lastTime: string;
  value: SetRowValue;
  /** Holds (plank): the reps column is seconds and there is no weight. */
  timed?: boolean;
  /** Bodyweight moves: no weight to enter. */
  noWeight?: boolean;
  unit: WeightUnit;
  onChange: (value: SetRowValue) => void;
};

const fmt = (n: number) => String(Number(n.toFixed(2)));

/** One set: last time, weight, reps, and a one-tap done tick (≤ 2 taps when pre-filled). */
export function SetRow({
  label,
  lastTime,
  value,
  timed = false,
  noWeight = false,
  unit,
  onChange,
}: Props) {
  const [kgText, setKgText] = useState<string | null>(null);
  const [repsText, setRepsText] = useState<string | null>(null);
  // Shown in kg; with lb chosen, the cell switches to lb only while you type (input only).
  const shownKg = kgText ?? fmt(value.weightKg);
  const shownReps = repsText ?? (value.reps == null ? '' : String(value.reps));
  const what = timed ? 'seconds' : 'reps';

  return (
    <div className="set-row" role="group" aria-label={`Set ${label}`}>
      <span className="set-row__n">{label}</span>
      <span className="set-row__last">
        <span className="visually-hidden">Last time: </span>
        {lastTime === '—' ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="visually-hidden">none</span>
          </>
        ) : (
          lastTime
        )}
      </span>
      {noWeight || timed ? (
        <span className="set-row__cell set-row__cell--static" aria-hidden="true">
          —
        </span>
      ) : (
        <input
          className="set-row__cell"
          inputMode="decimal"
          aria-label={`Set ${label} weight, ${unit}`}
          value={shownKg}
          onFocus={(e) => {
            setKgText(fmt(fromKg(value.weightKg, unit)));
            e.currentTarget.select();
          }}
          onChange={(e) => setKgText(e.target.value)}
          onBlur={() => {
            const n = parseNumber(kgText ?? '');
            setKgText(null);
            if (n != null && n >= 0) onChange({ ...value, weightKg: toLoadKg(n, unit) });
          }}
        />
      )}
      <input
        className="set-row__cell"
        inputMode="numeric"
        aria-label={`Set ${label} ${what}`}
        value={shownReps}
        placeholder="—"
        onFocus={(e) => {
          setRepsText(shownReps);
          e.currentTarget.select();
        }}
        onChange={(e) => setRepsText(e.target.value)}
        onBlur={() => {
          const n = parseNumber(repsText ?? '');
          setRepsText(null);
          if (n != null && Number.isInteger(n) && n >= 0) onChange({ ...value, reps: n });
        }}
      />
      <button
        type="button"
        className={`set-row__done${value.done ? ' set-row__done--on' : ''}`}
        aria-pressed={value.done}
        aria-label={`Set ${label} done`}
        onClick={() => onChange({ ...value, done: !value.done })}
      >
        <Check size={20} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );
}
