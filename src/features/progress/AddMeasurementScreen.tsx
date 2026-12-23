import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { saveMeasurement, type MeasurementInput } from '../../db/repos/body';
import { logDiagnostic } from '../../db/repos/meta';
import { getUnits, setUnits } from '../../db/repos/plan';
import { LIMITS } from '../../db/schema';
import { averageReadings } from '../../domain/body';
import { REMEASURE_GAP_CM } from '../../domain/constants';
import { formatDisplayDate } from '../../domain/localDate';
import { fromCm, toCm, type LengthUnit } from '../../domain/units';
import { today } from '../../lib/clock';
import { parseNumber } from '../../lib/number';
import { useToastStore } from '../../stores/toastStore';
import { SITES } from './progressText';
import '../../components/screen.css';
import './progress.css';

type Site = (typeof SITES)[number]['key'];
const LIMIT: Record<Site, readonly [number, number]> = {
  waist_navel_cm: LIMITS.waistCm,
  neck_cm: LIMITS.neckCm,
  chest_cm: LIMITS.chestCm,
  arm_cm: LIMITS.armCm,
  thigh_cm: LIMITS.thighCm,
  hips_cm: LIMITS.hipsCm,
};

/** Add measurement (AddMeasurement.dc.html): each site twice, the app keeps the average. */
export function AddMeasurementScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const show = useToastStore((s) => s.show);
  const t = today();
  const units = useLiveQuery(() => getUnits(db), [db]);
  const unit: LengthUnit = units?.length ?? 'cm';
  const [text, setText] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const cm = (key: string) => {
    const v = parseNumber(text[key] ?? '');
    return v == null ? null : toCm(v, unit);
  };
  const rows = SITES.map((s) => {
    const avg = averageReadings(cm(`${s.key}:1`), cm(`${s.key}:2`));
    const [lo, hi] = LIMIT[s.key];
    // Each reading must be in range, so a typo (9.15 for 91.5) can't average into range.
    const readings = [cm(`${s.key}:1`), cm(`${s.key}:2`)].filter((v): v is number => v != null);
    const bad = readings.some((v) => v < lo || v > hi);
    return { ...s, avg, bad, lo, hi };
  });
  const any = rows.some((r) => r.avg != null);
  const valid = any && rows.every((r) => !r.bad);

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const input: MeasurementInput = {
        date: t,
        waist_navel_cm: null,
        neck_cm: null,
        chest_cm: null,
        arm_cm: null,
        thigh_cm: null,
        hips_cm: null,
        notes: '',
      };
      for (const r of rows) input[r.key] = r.avg?.value ?? null;
      const saved = await saveMeasurement(db, input);
      navigate(`/progress/saved/${saved.id}`, { replace: true });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'add_measurement' });
      show("Couldn't save. Try again.");
      setBusy(false);
    }
  };

  return (
    <SubScreen
      historyBack
      backTo="/progress"
      title="Measurements"
      eyebrow={`${formatDisplayDate(t)} · saved in cm`}
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          disabled={!valid || busy}
          onClick={() => void save()}
        >
          Save measurements
        </button>
      }
    >
      <div className="chip-row" role="radiogroup" aria-label="Tape in">
        {(['cm', 'in'] as const).map((u) => (
          <button
            key={u}
            type="button"
            role="radio"
            className="chip"
            aria-checked={unit === u}
            onClick={() => {
              if (u === unit) return;
              // Convert what's already typed, so a switch never changes a measurement.
              setText((x) =>
                Object.fromEntries(
                  Object.entries(x).map(([k, v]) => {
                    const n = parseNumber(v);
                    return [k, n == null ? v : fromCm(toCm(n, unit), u).toFixed(1)];
                  }),
                ),
              );
              void setUnits(db, { ...(units ?? { length: 'cm', weight: 'kg' }), length: u });
            }}
          >
            {u === 'cm' ? 'cm' : 'inches'}
          </button>
        ))}
      </div>
      <table className="list-card measure-table">
        <thead>
          <tr>
            <th scope="col">Site</th>
            <th scope="col">1st</th>
            <th scope="col">2nd</th>
            <th scope="col">Avg</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                {r.label}
                <span className="measure-how">{r.how}</span>
              </th>
              {[1, 2].map((n) => (
                <td key={n}>
                  <input
                    className="measure-input"
                    aria-label={`${r.short}, ${n === 1 ? '1st' : '2nd'} reading`}
                    inputMode="decimal"
                    type="text"
                    aria-invalid={r.bad || undefined}
                    aria-describedby={r.bad || r.avg?.remeasure ? `${r.key}-err` : undefined}
                    value={text[`${r.key}:${n}`] ?? ''}
                    onChange={(e) => setText((x) => ({ ...x, [`${r.key}:${n}`]: e.target.value }))}
                  />
                </td>
              ))}
              <td className="measure-avg">
                {r.avg ? `${r.avg.value.toFixed(1)}${unit === 'in' ? ' cm' : ''}` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows
        .filter((r) => r.avg?.remeasure)
        .map((r) => (
          <p key={r.key} id={`${r.key}-err`} className="field__error" role="alert">
            {r.short}: the two readings are more than {REMEASURE_GAP_CM} cm
            {unit === 'in' ? ` (${fromCm(REMEASURE_GAP_CM, 'in').toFixed(1)} in)` : ''} apart.
            Measure once more and keep the two closest.
          </p>
        ))}
      {rows
        .filter((r) => r.bad)
        .map((r) => (
          <p key={r.key} id={`${r.key}-err`} className="field__error" role="alert">
            {r.short} should be between {r.lo} and {r.hi} cm.
          </p>
        ))}
      <p className="hint">
        Measure each spot twice, tape flat but not tight, same time of day (Sunday morning). The app
        keeps the average.
      </p>
    </SubScreen>
  );
}
