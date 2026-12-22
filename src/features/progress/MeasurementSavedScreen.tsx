import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { measurements, weights } from '../../db/repos/body';
import { getProfile } from '../../db/repos/profile';
import { bodyFatSeries } from '../../domain/body';
import {
  BODY_FAT_LABEL,
  isWaistAlert,
  isWaistToHeightHealthy,
  waistToHeight,
} from '../../domain/bodyfat';
import { WAIST_ALERT_CM, WHTR_TARGET } from '../../domain/constants';
import { changeText, dateOnly, isGoodChange, SITES } from './progressText';
import '../../components/screen.css';
import './progress.css';

/** Measurement saved (Charts.dc.html "Nice work"): compared with your first measurement. */
export function MeasurementSavedScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { id } = useParams();
  const data = useLiveQuery(async () => {
    const [all, profile, w] = await Promise.all([measurements(db), getProfile(db), weights(db)]);
    return { all, profile, w };
  }, [db]);
  if (!data) return null;
  const { all, profile, w } = data;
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
  const waistDown = (tiles.find((x) => x.key === 'waist_navel_cm')?.change ?? 0) < 0;
  const armUp = (tiles.find((x) => x.key === 'arm_cm')?.change ?? 0) > 0;
  const weightDrop = w.length > 1 ? (w.at(-1)?.weight_kg ?? 0) - (w[0]?.weight_kg ?? 0) : 0;

  return (
    <SubScreen
      title="Nice work"
      eyebrow={`Saved · compared with your start, ${dateOnly(start.date)}`}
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
              {changeText(x.change, 'cm')}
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
      {waistDown && armUp && weightDrop <= 0 ? (
        <p className="hint">
          Waist down and arms up while weight drops slowly = you're losing fat and building muscle.
        </p>
      ) : null}
    </SubScreen>
  );
}
