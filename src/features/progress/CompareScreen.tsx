import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router';
import { ChoiceChips } from '../../components/ChoiceChips';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { measurements, photos, weights } from '../../db/repos/body';
import type { Photo } from '../../db/schema';
import { daysBetween, isLocalDate, type LocalDate } from '../../domain/localDate';
import { trendOn, trendSeries } from '../../domain/trend';
import { PhotoImg } from './photoUrl';
import { dateOnly } from './progressText';
import '../../components/screen.css';
import './progress.css';

const signed = (n: number) =>
  `${n < 0 ? '−' : n > 0 ? '+' : '±'}${Math.abs(Math.round(n * 10) / 10).toFixed(1)}`;

function Side({ photo, date, pose }: { photo: Photo | undefined; date: LocalDate; pose: string }) {
  return photo?.bytes ? (
    <PhotoImg
      className="compare-img"
      bytes={photo.bytes}
      alt={`${pose} photo, ${dateOnly(date)}`}
    />
  ) : (
    <span className="compare-img compare-img--empty">No photo for this pose</span>
  );
}

/** Compare (Compare.dc.html): two dates side by side with weight, waist and days between. */
export function CompareScreen() {
  const db = useDb();
  const [sp] = useSearchParams();
  const [pose, setPose] = useState<Photo['pose']>('front');
  const raw = [sp.get('a') ?? '', sp.get('b') ?? ''].filter(isLocalDate).sort() as LocalDate[];
  const data = useLiveQuery(async () => {
    const [list, w, m] = await Promise.all([photos(db), weights(db), measurements(db)]);
    return { list, w, m };
  }, [db]);
  if (!data) return null;
  const [a, b] = raw;
  if (!a || !b) {
    return (
      <SubScreen historyBack title="Compare" backTo="/progress/photos">
        <p className="empty">Pick two dates on the Photos screen.</p>
      </SubScreen>
    );
  }
  const { list, w, m } = data;
  // Trend weight on each date (one morning reading can swing ±1 kg); waist: closest on or before.
  const series = trendSeries(
    w.map((x) => ({ date: x.date, weightKg: x.weight_kg })),
    b,
  );
  const weightOn = (d: LocalDate) =>
    trendOn(series, d) ?? [...series].reverse().find((p) => p.date <= d)?.trendKg ?? null;
  const waistOn = (d: LocalDate) =>
    [...m].reverse().find((x) => x.date <= d && x.waist_navel_cm != null)?.waist_navel_cm ?? null;
  const facts = (d: LocalDate) =>
    [
      weightOn(d) != null ? `${weightOn(d)?.toFixed(1)} kg` : null,
      waistOn(d) != null ? `waist ${waistOn(d)?.toFixed(1)} cm` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  const wa = weightOn(a);
  const wb = weightOn(b);
  const xa = waistOn(a);
  const xb = waistOn(b);

  return (
    <SubScreen
      historyBack
      backTo="/progress/photos"
      title="Compare"
      eyebrow={`${pose === 'front' ? 'Front' : pose === 'side' ? 'Side' : 'Back'} · relaxed`}
    >
      <ChoiceChips
        solid
        label="Pose"
        options={[
          { value: 'front', label: 'Front' },
          { value: 'side', label: 'Side' },
          { value: 'back', label: 'Back' },
        ]}
        value={pose}
        onChange={setPose}
      />
      <div className="compare">
        {[a, b].map((d) => (
          <figure key={d} className="compare__side">
            <Side
              date={d}
              pose={pose === 'front' ? 'Front' : pose === 'side' ? 'Side' : 'Back'}
              photo={list.find((p) => p.date === d && p.pose === pose)}
            />
            <figcaption>
              <span className="compare__date">{dateOnly(d)}</span>
              <span className="compare__facts">{facts(d)}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <section className="grid3" aria-label="Change">
        <div className="stat-tile">
          <span className="stat-tile__label">Weight</span>
          <span className="stat-tile__value">
            {wa != null && wb != null ? signed(wb - wa) : '—'}
          </span>
          <span className="stat-tile__label">kg</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile__label">Waist</span>
          <span className="stat-tile__value">
            {xa != null && xb != null ? signed(xb - xa) : '—'}
          </span>
          <span className="stat-tile__label">cm</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile__label">Days</span>
          <span className="stat-tile__value">{daysBetween(a, b)}</span>
        </div>
      </section>
      <p className="hint">
        Changes look small week to week. Compare 4–8 weeks apart to really see them.
      </p>
    </SubScreen>
  );
}
