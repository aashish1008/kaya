import { useState } from 'react';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { useDb } from '../../db/DbContext';
import { saveSteps } from '../../db/repos/body';
import { logDiagnostic } from '../../db/repos/meta';
import { LIMITS } from '../../db/schema';
import type { LocalDate } from '../../domain/localDate';
import { useToastStore } from '../../stores/toastStore';
import { kcalText } from '../food/foodNav';
import '../../components/fields.css';

/** Today's steps, typed in from the iPhone Health or Fitness app (no HealthKit in a web app). */
export function StepsSheet({
  date,
  current,
  onClose,
}: {
  date: LocalDate;
  current: number | null;
  onClose: () => void;
}) {
  const db = useDb();
  const show = useToastStore((s) => s.show);
  const [text, setText] = useState(current != null ? String(current) : '');
  const n = text.trim() === '' ? null : Number(text.replace(/[,\s]/g, ''));
  const valid = n != null && Number.isInteger(n) && n >= LIMITS.steps[0] && n <= LIMITS.steps[1];
  const save = async () => {
    if (!valid || n == null) return;
    try {
      await saveSteps(db, date, n);
      onClose();
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'steps' });
      show("Couldn't save. Try again.");
    }
  };
  return (
    <ConfirmSheet
      title="Today's steps"
      message="Copy today's count from the Health or Fitness app."
      confirmLabel="Save steps"
      confirmDisabled={!valid}
      onConfirm={() => void save()}
      onCancel={onClose}
    >
      <div className="field">
        <label className="field__label" htmlFor="steps-today">
          Steps today
        </label>
        <input
          id="steps-today"
          className="text-field"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={text !== '' && !valid ? true : undefined}
          aria-describedby={text !== '' && !valid ? 'steps-err' : undefined}
        />
        {text !== '' && !valid ? (
          <p id="steps-err" className="field__error">
            Enter a whole number up to {kcalText(LIMITS.steps[1])}.
          </p>
        ) : null}
      </div>
    </ConfirmSheet>
  );
}
