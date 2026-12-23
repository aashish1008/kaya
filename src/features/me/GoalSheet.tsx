import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getUnits } from '../../db/repos/plan';
import { fromCm, fromKg, METRIC, toCm, toKg } from '../../domain/units';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { addGoal, updateGoal } from '../../db/repos/profile';
import { LIMITS, type Goal } from '../../db/schema';
import type { LocalDate } from '../../domain/localDate';
import { parseNumber } from '../../lib/number';
import { useToastStore } from '../../stores/toastStore';
import { minHealthyWeightKg } from '../onboarding/model';
import type { GoalNow } from './goalView';
import '../../components/fields.css';

type Kind = 'weight' | 'waist' | 'bodyfat';
const KINDS: { value: Kind; label: string; unit: string; range: readonly [number, number] }[] = [
  { value: 'weight', label: 'Weight', unit: 'kg', range: LIMITS.weightKg },
  { value: 'waist', label: 'Waist', unit: 'cm', range: LIMITS.waistCm },
  // Input sanity check only (like LIMITS), not a recommendation.
  { value: 'bodyfat', label: 'Body fat', unit: '%', range: [5, 50] },
];
const LABEL: Record<Kind, string> = {
  weight: 'Target weight',
  waist: 'Target waist',
  bodyfat: 'Target body fat',
};

/** Edit a goal's target or remove it; or add a weight, waist or body-fat goal. */
export function GoalSheet({
  goal,
  taken,
  now,
  today,
  onClose,
}: {
  goal: Goal | null;
  /** Kinds that already have an active goal (one of each). */
  taken: readonly string[];
  now: GoalNow;
  today: LocalDate;
  onClose: () => void;
}) {
  const db = useDb();
  const show = useToastStore((s) => s.show);
  const free = KINDS.filter((k) => !taken.includes(k.value));
  const units = useLiveQuery(() => getUnits(db), [db]) ?? METRIC;
  const [kind, setKind] = useState<string>(goal?.kind ?? free[0]?.value ?? 'weight');
  const spec = KINDS.find((k) => k.value === kind);
  // Typing unit (Settings): pounds or inches are converted; goals are stored in kg and cm.
  const unit =
    kind === 'weight' ? units.weight : kind === 'waist' ? units.length : (spec?.unit ?? '%');
  const shownTarget = (g: Goal) =>
    g.kind === 'weight'
      ? Number(fromKg(g.target_value, units.weight).toFixed(1))
      : g.kind === 'waist'
        ? Number(fromCm(g.target_value, units.length).toFixed(1))
        : g.target_value;
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (goal ? String(shownTarget(goal)) : '');
  const typed = parseNumber(shown);
  const value =
    typed == null
      ? null
      : kind === 'weight'
        ? Math.round(toKg(typed, units.weight) * 10) / 10
        : kind === 'waist'
          ? Math.round(toCm(typed, units.length) * 10) / 10
          : typed;
  const current = kind === 'weight' ? now.trendKg : kind === 'waist' ? now.waistCm : now.bodyFatPct;
  const needs =
    kind === 'weight'
      ? 'Weigh in first, so progress can count from today.'
      : kind === 'waist'
        ? 'Measure your waist first, so progress can count from today.'
        : 'Measure waist and neck first, so progress can count from today.';
  const floor = kind === 'weight' ? minHealthyWeightKg(now.heightCm) : null;
  const [lo, hi] = spec?.range ?? [0, 1000];
  const error =
    !goal && current == null
      ? needs
      : value == null
        ? null
        : floor != null && value < floor
          ? `Target weight should be at least ${floor} kg (a healthy BMI for your height).`
          : value < lo || value > hi
            ? `Enter a target between ${lo} and ${hi} ${spec?.unit ?? ''}.`
            : null;

  const save = async () => {
    if (value == null || error) return;
    try {
      if (goal) {
        await updateGoal(db, { ...goal, target_value: value });
      } else {
        await addGoal(db, {
          kind: kind as Kind,
          label: LABEL[kind as Kind],
          exercise_id: null,
          target_value: value,
          target_reps: null,
          start_value: current as number,
          start_date: today,
          target_date: null,
          achieved_on: null,
          archived: 0,
        });
      }
      onClose();
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'goal' });
      show("Couldn't save. Try again.");
    }
  };
  const remove = async () => {
    if (!goal) return;
    try {
      await updateGoal(db, { ...goal, archived: 1 });
      show('Goal removed', async () => {
        await updateGoal(db, { ...goal, archived: 0 });
      });
      onClose();
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'goal' });
      show("Couldn't remove. Try again.");
    }
  };

  return (
    <ConfirmSheet
      title={goal ? 'Edit goal' : 'Add goal'}
      message={
        goal
          ? 'Change the target. Progress keeps counting from where you started.'
          : 'Progress counts from today.'
      }
      confirmLabel="Save goal"
      confirmDisabled={value == null || error != null}
      onConfirm={() => void save()}
      onCancel={onClose}
    >
      {goal ? null : (
        <ChoiceChips
          label="Goal"
          options={free.map((k) => ({ value: k.value, label: k.label }))}
          value={kind}
          onChange={(v) => {
            setKind(v);
            setText('');
          }}
        />
      )}
      <div className="field">
        <label className="field__label" htmlFor="goal-target">
          Target, {unit}
        </label>
        <input
          id="goal-target"
          className="text-field"
          inputMode="decimal"
          autoComplete="off"
          value={shown}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'goal-err' : undefined}
        />
        {unit === 'lb' || unit === 'in' ? (
          <p className="field__hint">
            {value != null ? `= ${value} ${kind === 'weight' ? 'kg' : 'cm'} · ` : ''}saved in{' '}
            {kind === 'weight' ? 'kg' : 'cm'}
          </p>
        ) : null}
        {error ? (
          <p id="goal-err" className="field__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {goal ? (
        <button type="button" className="text-btn goal-remove" onClick={() => void remove()}>
          Remove goal
        </button>
      ) : null}
    </ConfirmSheet>
  );
}
