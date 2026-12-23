import { useState } from 'react';
import { Check, Circle } from 'lucide-react';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { useDb } from '../../db/DbContext';
import { logDiagnostic, setMeta } from '../../db/repos/meta';
import { moveUpLevel, type LevelStatus } from '../../db/repos/weekly';
import {
  addDays,
  formatDisplayDate,
  startOfWeekMonday,
  type LocalDate,
} from '../../domain/localDate';
import { useToastStore } from '../../stores/toastStore';

const LEVEL_NAME = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
const PROGRAM_OF = { intermediate: 'Upper / Lower', advanced: 'Push / Pull / Legs' } as const;

/** §14 level-up checklist (Goals.dc.html "Level up to Intermediate"), with an override. */
export function LevelCard({
  status,
  level,
  formChecked,
  today,
}: {
  status: LevelStatus;
  /** profile.level (already the new level while a move up waits for Monday). */
  level: keyof typeof LEVEL_NAME;
  formChecked: boolean;
  today: LocalDate;
}) {
  const db = useDb();
  const show = useToastStore((s) => s.show);
  const [asking, setAsking] = useState(false);

  if (status.pendingFrom) {
    return (
      <section className="level-card" aria-label="Level">
        <span className="level-card__eyebrow">Next level</span>
        {level === 'beginner' ? null : (
          <p className="level-card__text">
            {PROGRAM_OF[level]} starts {formatDisplayDate(status.pendingFrom)}
          </p>
        )}
      </section>
    );
  }
  if (!status.next) {
    return (
      <section className="level-card" aria-label="Level">
        <span className="level-card__eyebrow">Level</span>
        <p className="level-card__text">Advanced: the top level. Keep running 4–6 week blocks.</p>
      </section>
    );
  }
  const next = status.next as Exclude<typeof status.next, 'beginner' | null>;
  const monday = addDays(startOfWeekMonday(today), 7);
  const move = async () => {
    try {
      await moveUpLevel(db, today);
      setAsking(false);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'level_up' });
      show("Couldn't move up. Try again.");
    }
  };
  return (
    <section className="level-card" aria-labelledby="level-title">
      <h2 id="level-title" className="level-card__eyebrow">
        Level up to {LEVEL_NAME[next]}
      </h2>
      <p className="level-card__text">
        A guide, not a rule: move up when adding weight has stalled for a while and you rarely miss
        a session.
      </p>
      <ul className="level-checks">
        {status.checks
          .filter((c) => c.id !== 'form')
          .map((c) => (
            <li key={c.id} className={c.met ? 'level-check level-check--met' : 'level-check'}>
              {c.met ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Circle size={16} aria-hidden="true" />
              )}
              <span>
                {c.label}
                <span className="visually-hidden">{c.met ? ', met' : ', not yet'}</span>
              </span>
            </li>
          ))}
      </ul>
      <label className="level-form">
        <input
          type="checkbox"
          checked={formChecked}
          onChange={(e) => void setMeta(db, 'form_checked', e.target.checked)}
        />
        <span>Form self-check: I filmed a set of each main lift and it matches the how-to</span>
      </label>
      <button type="button" className="btn-lg btn-lg--secondary" onClick={() => setAsking(true)}>
        Move up to {LEVEL_NAME[next]}
      </button>
      {asking ? (
        <ConfirmSheet
          title={`Move up to ${LEVEL_NAME[next]}?`}
          message={`${
            status.eligible
              ? ''
              : 'Not every check is met yet. You can still move up if you feel ready. '
          }${PROGRAM_OF[next]} starts ${formatDisplayDate(monday)}; this week stays as planned.`}
          confirmLabel={status.eligible ? 'Move up' : 'Move up anyway'}
          onConfirm={() => void move()}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </section>
  );
}
