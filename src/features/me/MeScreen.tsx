import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Plus, Settings } from 'lucide-react';
import { Link } from 'react-router';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useDb } from '../../db/DbContext';
import { measurements, weights } from '../../db/repos/body';
import { getMeta } from '../../db/repos/meta';
import { activeGoals, getProfile, targetsOn } from '../../db/repos/profile';
import { liftHistory } from '../../db/repos/training';
import { levelUpStatus } from '../../db/repos/weekly';
import type { Goal } from '../../db/schema';
import { bestE1rmByDate, bodyFatSeries } from '../../domain/body';
import { DEFICIT_MAX_KCAL } from '../../domain/constants';
import { trendOn, trendSeries } from '../../domain/trend';
import { kcalText } from '../food/foodNav';
import { loadWeek } from '../plan/weekData';
import { GoalSheet } from './GoalSheet';
import { goalView, type GoalNow } from './goalView';
import { LevelCard } from './LevelCard';
import './me.css';

/** Goals tab (Goals.dc.html): targets and why, goals with ETAs, level-up, check-ins. */
export function MeScreen() {
  const db = useDb();
  const t = useToday();
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const data = useLiveQuery(async () => {
    const [profile, targets, w, m, goals, lifts, level, form, week] = await Promise.all([
      getProfile(db),
      targetsOn(db, t),
      weights(db),
      measurements(db),
      activeGoals(db),
      liftHistory(db),
      levelUpStatus(db, t),
      getMeta<boolean>(db, 'form_checked'),
      loadWeek(db, null, t),
    ]);
    return { profile, targets, w, m, goals, lifts, level, form, week };
  }, [db, t]);
  if (!data?.profile) return null;
  const { profile, targets, w, m, goals, lifts, level, form, week } = data;

  const series = trendSeries(
    w.map((x) => ({ date: x.date, weightKg: x.weight_kg })),
    t,
  );
  const trendKg = w.length ? trendOn(series, t) : null;
  const now: GoalNow = {
    trendKg,
    waistCm: m.filter((x) => x.waist_navel_cm != null).at(-1)?.waist_navel_cm ?? null,
    bodyFatPct: bodyFatSeries(m, profile.height_cm).at(-1)?.pct ?? null,
    e1rm: new Map(
      lifts.map((l) => [l.exerciseId, Math.max(0, ...bestE1rmByDate(l.sets).map((p) => p.e1rm))]),
    ),
    heightCm: profile.height_cm,
  };
  const order = ['weight', 'waist', 'bodyfat', 'strength', 'custom'];
  const sorted = [...goals].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const below = targets ? targets.tdee_estimate - targets.kcal : null;
  const perKg = targets && trendKg ? (targets.protein_g / trendKg).toFixed(1) : null;
  const weekType =
    week?.week.label
      .replace(/ week$/i, '')
      .replace('-', ' ')
      .toLowerCase() ?? '';

  return (
    <>
      <ScreenHeader
        title="Goals"
        eyebrow={`${profile.name || 'You'} · ${profile.height_cm} cm${trendKg != null ? ` · ${trendKg.toFixed(1)} kg` : ''}`}
        action={
          <Link to="/me/settings" className="icon-btn goals-gear" aria-label="Settings">
            <Settings size={20} aria-hidden="true" />
          </Link>
        }
      />

      {targets ? (
        <div className="goals-tiles">
          <div className="goals-tile">
            <span className="goals-tile__label">Calories</span>
            <span className="goals-tile__value">{kcalText(targets.kcal)}</span>
            <span className="goals-tile__sub">
              {below != null && below > 0
                ? `≈ ${kcalText(below)} below maintenance`
                : 'at maintenance'}
            </span>
          </div>
          <div className="goals-tile">
            <span className="goals-tile__label">Protein</span>
            <span className="goals-tile__value">{targets.protein_g} g</span>
            <span className="goals-tile__sub">
              {perKg ? `≈ ${perKg} g per kg` : 'about 2 g per kg'}
            </span>
          </div>
          <div className="goals-tile">
            <span className="goals-tile__label">Steps</span>
            <span className="goals-tile__value">{kcalText(targets.steps)}</span>
            <span className="goals-tile__sub">every day</span>
          </div>
          <div className="goals-tile">
            <span className="goals-tile__label">Training</span>
            <span className="goals-tile__value">{profile.training_days} days</span>
            <span className="goals-tile__sub">{weekType || 'a week'}</span>
          </div>
        </div>
      ) : null}
      <p className="goals-why">
        Calories stay at most {DEFICIT_MAX_KCAL} kcal below maintenance and protein near 2 g per kg,
        to help keep muscle while you lose fat. The weekly check-in adjusts them from your logs.
      </p>

      <section className="goals-card" aria-labelledby="goals-title">
        <div className="goals-card__head">
          <h2 id="goals-title" className="goals-card__title">
            Your goals
          </h2>
          <Link to="/me/checkins" className="goals-card__link">
            Weekly check-ins <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {sorted.length === 0 ? (
          <p className="empty">
            No goals yet. Tap Add goal to set a weight, waist or body-fat target.
          </p>
        ) : null}
        {sorted.map((g) => {
          const v = goalView(g, now, t);
          return (
            <button
              key={g.id}
              type="button"
              className="goal"
              aria-label={`${v.name}, ${v.eta}, ${Math.round(v.progress * 100)} % there. Edit goal`}
              onClick={() => setEditing(g)}
            >
              <span className="goal__head" aria-hidden="true">
                <span className="goal__name">{v.name}</span>
                <span className={v.reached ? 'goal__eta tone-good' : 'goal__eta'}>{v.eta}</span>
              </span>
              <span className="goal__bar" aria-hidden="true">
                <span style={{ width: `${v.progress * 100}%` }} />
              </span>
              <span className="goal__sub" aria-hidden="true">
                {v.sub}
              </span>
            </button>
          );
        })}
        {sorted.filter((g) => ['weight', 'waist', 'bodyfat'].includes(g.kind)).length < 3 ? (
          <button type="button" className="text-btn goals-add" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden="true" /> Add goal
          </button>
        ) : null}
      </section>

      <LevelCard status={level} level={profile.level} formChecked={form === true} today={t} />

      {editing ? (
        <GoalSheet
          goal={editing === 'new' ? null : editing}
          taken={goals.map((g) => g.kind)}
          now={now}
          today={t}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}
