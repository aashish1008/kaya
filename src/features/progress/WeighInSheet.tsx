import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { useDb } from '../../db/DbContext';
import { saveWeight, weights } from '../../db/repos/body';
import { logDiagnostic } from '../../db/repos/meta';
import { getUnits, setUnits } from '../../db/repos/plan';
import { LIMITS } from '../../db/schema';
import { weighInOutlierPct } from '../../domain/body';
import { addDays, formatDisplayDate } from '../../domain/localDate';
import { trendOn, trendSeries } from '../../domain/trend';
import { fromKg, toKg, type WeightUnit } from '../../domain/units';
import { formatTime, nowMs, timeZone, today } from '../../lib/clock';
import { parseNumber } from '../../lib/number';
import { useToastStore } from '../../stores/toastStore';
import '../../pwa/pwa.css';
import '../../components/screen.css';
import './progress.css';

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Morning weigh-in (WeighIn.dc.html): one weight per day, checked against the trend. */
function WeighInBody({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const show = useToastStore((s) => s.show);
  const t = today();
  const data = useLiveQuery(async () => {
    const [rows, units] = await Promise.all([weights(db), getUnits(db)]);
    return { rows, units };
  }, [db]);
  const [text, setText] = useState<string | null>(null);
  const [asking, setAsking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const root = document.getElementById('root');
    const before = document.activeElement as HTMLElement | null;
    root?.setAttribute('inert', '');
    heading.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      root?.removeAttribute('inert');
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [onClose]);

  const rows = data?.rows ?? [];
  const unit: WeightUnit = data?.units.weight ?? 'kg';
  const series = trendSeries(
    rows.map((r) => ({ date: r.date, weightKg: r.weight_kg })),
    t,
  );
  // Today's trend before today's reading: yesterday's trend carried forward. With no earlier
  // weigh-in there is nothing to compare with, so no outlier question.
  const trendBefore = rows.some((r) => r.date < t) ? trendOn(series, addDays(t, -1)) : null;
  // Onboarding stores the first weigh-in, so there is always a last weight after setup.
  const last = rows.at(-1)?.weight_kg ?? 70;
  const startKg = rows.find((r) => r.date === t)?.weight_kg ?? last;
  const shown = text ?? fromKg(startKg, unit).toFixed(1);
  const value = parseNumber(shown);
  const kg = value == null ? null : r1(toKg(value, unit));
  const valid = kg != null && kg >= LIMITS.weightKg[0] && kg <= LIMITS.weightKg[1];
  const step = (d: number) => setText(Math.max(0, (value ?? fromKg(startKg, unit)) + d).toFixed(1));
  const newTrend =
    kg != null && valid
      ? (trendSeries(
          [
            ...rows.map((r) => ({ date: r.date, weightKg: r.weight_kg })),
            { date: t, weightKg: kg },
          ],
          t,
        ).at(-1)?.trendKg ?? null)
      : null;
  const weekAgo = trendOn(series, addDays(t, -7));
  const weekChange = newTrend != null && weekAgo != null ? r1(newTrend - weekAgo) : null;

  const save = async (confirmed = false) => {
    // Earlier weigh-ins must be loaded, or the 3 % check would have nothing to compare with.
    if (!valid || kg == null || !data) return;
    const outlier = confirmed ? null : weighInOutlierPct(kg, trendBefore);
    if (outlier != null) {
      setAsking(outlier);
      return;
    }
    setBusy(true);
    try {
      await saveWeight(db, t, kg);
      show(`Saved ${kg.toFixed(1)} kg`);
      onClose();
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'weigh_in' });
      show("Couldn't save. Try again.");
      setBusy(false);
    }
  };

  return createPortal(
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet weigh" role="dialog" aria-modal="true" aria-labelledby={`${id}t`}>
        <h2 id={`${id}t`} className="sheet__title" ref={heading} tabIndex={-1}>
          Morning weigh-in
        </h2>
        <p className="sheet__note">
          {formatDisplayDate(t)} · {formatTime(nowMs(), timeZone())}
        </p>
        <div className="weigh__amount">
          <button
            type="button"
            className="portion-step"
            aria-label="Less"
            onClick={() => step(-0.1)}
          >
            <Minus size={22} aria-hidden="true" />
          </button>
          <span className="weigh__qty">
            <input
              ref={input}
              aria-label={`Weight, ${unit}`}
              inputMode="decimal"
              type="text"
              value={shown}
              onChange={(e) => {
                setText(e.target.value);
                setAsking(null);
              }}
            />
            <button
              type="button"
              className="weigh__unit"
              aria-label={`${unit}, switch to ${unit === 'kg' ? 'pounds' : 'kilograms'}`}
              onClick={() => {
                const next: WeightUnit = unit === 'kg' ? 'lb' : 'kg';
                if (kg != null) setText(fromKg(kg, next).toFixed(1));
                void setUnits(db, {
                  ...(data?.units ?? { length: 'cm', weight: 'kg' }),
                  weight: next,
                });
              }}
            >
              {unit}
            </button>
          </span>
          <button
            type="button"
            className="portion-step"
            aria-label="More"
            onClick={() => step(0.1)}
          >
            <Plus size={22} aria-hidden="true" />
          </button>
        </div>
        {unit === 'lb' && kg != null ? <p className="portion-grams">= {kg.toFixed(1)} kg</p> : null}
        {!valid ? (
          <p className="field__error" role="alert">
            Enter a weight between {LIMITS.weightKg[0]} and {LIMITS.weightKg[1]} kg.
          </p>
        ) : null}

        {trendBefore != null ? (
          <div className="list-card weigh__trend">
            <div className="list-row">
              <span className="list-row__main">
                <span className="list-row__title">Trend weight</span>
                <span className="list-row__sub">Smoothed over ~10 days</span>
              </span>
              <span className="list-row__value">
                {trendBefore.toFixed(1)} → {(newTrend ?? trendBefore).toFixed(1)} kg
              </span>
            </div>
            {weekChange != null ? (
              <div className="list-row">
                <span className="list-row__main">
                  <span className="list-row__title">This week</span>
                  <span className="list-row__sub">Change in the trend</span>
                </span>
                <span className="list-row__value">
                  {weekChange < 0 ? '▼' : weekChange > 0 ? '▲' : '±'}{' '}
                  {Math.abs(weekChange).toFixed(1)} kg
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {asking != null && kg != null ? (
          <div className="hint weigh__ask" role="alert">
            <p>
              Is {kg.toFixed(1)} kg right? That's {Math.abs(asking).toFixed(1)} %{' '}
              {asking > 0 ? 'above' : 'below'} your trend ({trendBefore?.toFixed(1)} kg).
            </p>
            <div className="bottom-actions__row">
              <button
                type="button"
                className="btn-lg btn-lg--secondary"
                onClick={() => {
                  setAsking(null);
                  input.current?.focus();
                  input.current?.select();
                }}
              >
                Fix it
              </button>
              <button
                type="button"
                className="btn-lg btn-lg--primary"
                disabled={busy}
                onClick={() => void save(true)}
              >
                Yes, save
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="hint">
              Weigh after the toilet, before food or water, same scale. Daily jumps of 1 kg are
              water — watch the trend.
            </p>
            <button
              type="button"
              className="btn-lg btn-lg--primary"
              disabled={busy || !valid || !data}
              onClick={() => void save()}
            >
              Save weight
            </button>
          </>
        )}
      </section>
    </div>,
    document.body,
  );
}

/** Morning weigh-in sheet; a crash inside shows Try again / Close in the sheet, not the tab. */
export function WeighInSheet({ onClose }: { onClose: () => void }) {
  return (
    <ErrorBoundary area="Weigh-in" onClose={onClose}>
      <WeighInBody onClose={onClose} />
    </ErrorBoundary>
  );
}
