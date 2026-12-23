import { ChangeText } from '../../components/ChangeText';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { measurements, weights } from '../../db/repos/body';
import { getProfile } from '../../db/repos/profile';
import { bestE1rmByDate, bodyFatSeries, recompositionHint, topLifts } from '../../domain/body';
import { trendOn, trendSeries, weeklyRatePct } from '../../domain/trend';
import { liftHistory } from '../../db/repos/training';
import {
  BODY_FAT_LABEL,
  isWaistAlert,
  isWaistToHeightHealthy,
  waistToHeight,
} from '../../domain/bodyfat';
import { WAIST_ALERT_CM, WHTR_TARGET } from '../../domain/constants';
import { dateOnly, isGoodChange, SITES } from './progressText';
import '../../components/screen.css';
import './progress.css';

/** Measurement saved (Charts.dc.html "Nice work"): compared with your first measurement. */
export function MeasurementSavedScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { id } = useParams();
  const data = useLiveQuery(async () => {
    const [all, profile, w, lifts, exercises] = await Promise.all([
      measurements(db),
      getProfile(db),
      weights(db),
      liftHistory(db),
      db.exercise.toArray(),
    ]);
    return { all, profile, w, lifts, exercises };
  }, [db]);
  if (!data) return null;
  const { all, profile, w, lifts, exercises } = data;
  const m = all.find((x) => x.id === id);
  const start = all[0];
  if (!m || !start) {
    return (
      <SubScreen title="Measurement not found" backTo="/progress">
        <p className="empty">This measurement is no longer here.</p>
      </SubScreen>
    );
  }
  const firstOf = (key: (typeof SITES)[number]['key']) =>
    all.find((x) => x[key] != null)?.[key] ?? null;
  const tiles = SITES.filter((s) => m[s.key] != null).map((s) => {
    const first = firstOf(s.key);
    return {
      ...s,
      value: m[s.key] as number,
      change: first != null ? (m[s.key] as number) - first : 0,
    };
  });
  const height = profile?.height_cm ?? 0;
  const bf = bodyFatSeries([m], height)[0];
  const whtr = m.waist_navel_cm != null && height ? waistToHeight(m.waist_navel_cm, height) : null;
  const isFirst = m.id === start.id;

  // §6 recomposition hint: compare with the previous measurement that has a waist.
  const withWaist = all.filter((x) => x.waist_navel_cm != null && x.date <= m.date);
  const upTo = withWaist.slice(0, withWaist.findIndex((x) => x.id === m.id) + 1);
  const prev = upTo.at(-2);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const [top] = topLifts(
    lifts.map((l) => ({
      exerciseId: l.exerciseId,
      sessions: l.sessions,
      compound: byId.get(l.exerciseId)?.mechanic === 'compound',
      loaded: byId.get(l.exerciseId)?.load === 'external',
    })),
  );
  const best = top ? bestE1rmByDate(lifts.find((l) => l.exerciseId === top)?.sets ?? []) : [];
  const maxOf = (pts: typeof best) => (pts.length ? Math.max(...pts.map((p) => p.e1rm)) : null);
  const series = trendSeries(
    w.map((x) => ({ date: x.date, weightKg: x.weight_kg })),
    m.date,
  );
  const trendAt = (d: string) => trendOn(series, d as typeof m.date);
  const rate = weeklyRatePct(series, m.date);
  const recomp =
    prev != null &&
    recompositionHint({
      waists: upTo.map((x) => x.waist_navel_cm as number),
      e1rmBefore: maxOf(best.filter((p) => p.date <= prev.date)),
      e1rmSince: maxOf(best.filter((p) => p.date > prev.date)),
      trendChangeKg:
        trendAt(m.date) != null && trendAt(prev.date) != null
          ? (trendAt(m.date) as number) - (trendAt(prev.date) as number)
          : null,
      weeklyRatePct: rate.ok ? rate.value : null,
    });

  return (
    <SubScreen
      title="Nice work"
      eyebrow={
        isFirst
          ? 'First measurement saved · your starting point'
          : `Saved · compared with your start, ${dateOnly(start.date)}`
      }
      backTo="/progress"
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          onClick={() => navigate('/progress', { replace: true })}
        >
          View progress
        </button>
      }
    >
      <div className="grid3">
        {tiles.map((x) => (
          <div key={x.key} className="stat-tile">
            <span className="stat-tile__label">{x.short}</span>
            <span className="stat-tile__value">{x.value.toFixed(1)}</span>
            <span
              className={`progress-grid__change${isGoodChange(x.key, x.change) ? ' tone-good' : ''}`}
            >
              <ChangeText change={x.change} unit={'cm'} />
            </span>
          </div>
        ))}
      </div>
      {bf ? (
        <section className="list-card" aria-label="Body-fat estimate">
          <p className="list-card__title">Body-fat estimate</p>
          <div className="list-row">
            <span className="list-row__main">
              <span className="list-row__title">US Navy tape formula</span>
              <span className="list-row__sub">
                Waist {m.waist_navel_cm} · neck {m.neck_cm} · height {height} cm
              </span>
            </span>
            <span className="list-row__value tone-accent">≈ {Math.round(bf.pct)} %</span>
          </div>
          <p className="muted-note">{BODY_FAT_LABEL}. Use the trend, not the number.</p>
        </section>
      ) : null}
      {whtr != null && m.waist_navel_cm != null ? (
        <section className="list-card" aria-label="Health markers">
          <p className="list-card__title">Health markers</p>
          <div className="list-row">
            <span className="list-row__main">
              <span className="list-row__title">Waist-to-height</span>
              <span className="list-row__sub">Aim under {WHTR_TARGET.toFixed(2)}</span>
            </span>
            <span
              className={`list-row__value ${isWaistToHeightHealthy(whtr) ? 'tone-good' : 'tone-warn'}`}
            >
              {whtr.toFixed(2)}
            </span>
          </div>
          <div className="list-row">
            <span className="list-row__main">
              <span className="list-row__title">Waist</span>
              <span className="list-row__sub">Aim under {WAIST_ALERT_CM} cm</span>
            </span>
            <span
              className={`list-row__value ${isWaistAlert(m.waist_navel_cm) ? 'tone-warn' : 'tone-good'}`}
            >
              {m.waist_navel_cm.toFixed(1)} cm
            </span>
          </div>
        </section>
      ) : null}
      {recomp ? (
        <p className="hint">
          Waist down and strength up while your weight trend holds steady or falls slowly: a good
          sign you're losing fat and keeping muscle.
        </p>
      ) : null}
    </SubScreen>
  );
}
