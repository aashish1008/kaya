import { useLiveQuery } from 'dexie-react-hooks';
import { ChoiceChips } from '../../components/ChoiceChips';
import { Placeholder } from '../../components/Placeholder';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useDb } from '../../db/DbContext';
import {
  getSessionMinutes,
  getUnits,
  SESSION_MINUTES,
  setSessionMinutes,
  setUnits,
} from '../../db/repos/plan';
import { METRIC, type LengthUnit, type WeightUnit } from '../../domain/units';
import { usePwaStore } from '../../stores/pwaStore';
import { ResetApp } from './ResetApp';
import './me.css';

const STORAGE_LABEL = {
  unknown: 'Checking…',
  persisted: 'Persistent (iOS will not clear it automatically)',
  'best-effort': 'Best effort (may be cleared if the phone is low on space)',
  unsupported: 'Not supported by this browser',
} as const;

export function MeScreen() {
  const db = useDb();
  const storage = usePwaStore((s) => s.storagePersistence);
  const units = useLiveQuery(() => getUnits(db), [db]) ?? METRIC;
  const minutes = useLiveQuery(() => getSessionMinutes(db), [db]) ?? 60;
  return (
    <>
      <ScreenHeader title="Goals" />
      <Placeholder>Targets, goals and level will appear here.</Placeholder>

      <section className="me-section" aria-labelledby="length-title">
        <h2 id="length-title" className="me-section__title">
          Training
        </h2>
        <p className="me-section__text">
          Includes warm-up and rests. Suggested days are fitted to it; days you edited stay as they
          are.
        </p>
        <ChoiceChips
          label="Workout length"
          options={SESSION_MINUTES.map((m) => ({ value: m, label: `${m} min` }))}
          value={minutes}
          onChange={(v) => void setSessionMinutes(db, v)}
        />
      </section>

      <section className="me-section" aria-labelledby="units-title">
        <h2 id="units-title" className="me-section__title">
          Units for typing
        </h2>
        <p className="me-section__text">
          Type measurements in the unit you like. Kaya always stores and shows them in cm and kg.
        </p>
        <ChoiceChips
          label="Body measurements"
          options={[
            { value: 'cm', label: 'cm' },
            { value: 'in', label: 'inches' },
          ]}
          value={units.length}
          onChange={(v) => void setUnits(db, { ...units, length: v as LengthUnit })}
        />
        <ChoiceChips
          label="Weights"
          options={[
            { value: 'kg', label: 'kg' },
            { value: 'lb', label: 'lb' },
          ]}
          value={units.weight}
          onChange={(v) => void setUnits(db, { ...units, weight: v as WeightUnit })}
        />
      </section>

      <section className="me-section" aria-labelledby="testing-title">
        <h2 id="testing-title" className="me-section__title">
          Start over
        </h2>
        <ResetApp />
      </section>

      <p className="me-storage" aria-live="polite">
        Storage: {STORAGE_LABEL[storage]}
      </p>
    </>
  );
}
