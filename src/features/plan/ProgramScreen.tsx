import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useDb } from '../../db/DbContext';
import { loadDayPlan } from '../../db/repos/plan';
import { getProfile } from '../../db/repos/profile';
import type { Exercise } from '../../db/schema';
import { muscleLabel, restLabel, setsReps } from './labels';
import '../../components/screen.css';
import './plan.css';

const TABS = [
  {
    id: 'full',
    label: 'Full body',
    program: 'beginner_alt',
    days: ['fb_a', 'fb_b', 'cardio_core', 'arms_abs_light'],
    level: 'beginner',
    eyebrow: 'Beginner · full-body week (weeks 1, 3, 5…)',
  },
  {
    id: 'split',
    label: 'Split',
    program: 'beginner_alt',
    days: [
      'split_chest_tri',
      'split_back_bi',
      'split_legs_abs',
      'split_shoulders_abs',
      'split_chest_tri_2',
      'split_back_bi_2',
    ],
    level: 'beginner',
    eyebrow: 'Beginner · split week (weeks 2, 4, 6…)',
  },
  {
    id: 'ul',
    label: 'Upper/Lower',
    program: 'intermediate_ul',
    days: null,
    level: 'intermediate',
    eyebrow: 'Intermediate · upper/lower, 4 days',
  },
  {
    id: 'ppl',
    label: 'PPL',
    program: 'advanced_ppl',
    days: null,
    level: 'advanced',
    eyebrow: 'Advanced · push/pull/legs',
  },
] as const;

const HINT: Record<string, string> = {
  full: 'Each workout trains your whole body. Full-body weeks: A Mon, B Wed, A Fri, then B, A, B next time. Tue and Thu cardio + core, Sat light arms.',
  split:
    'Two body parts a day, Monday to Saturday. Chest + triceps and back + biceps twice; legs and shoulders once.',
  ul: 'Unlocks at Intermediate, after 12+ weeks of training when adding weight has stalled. You can look ahead.',
  ppl: 'Unlocks at Advanced. Push, pull and legs twice a week in 4–6 week blocks. You can look ahead.',
};

const RANK = { beginner: 0, intermediate: 1, advanced: 2 } as const;

/** All workouts (mockup Program): every session, exercise, sets × reps and rest. */
export function ProgramScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('full');
  const [dayIdx, setDayIdx] = useState(0);
  const current = TABS.find((x) => x.id === tab) ?? TABS[0];
  const data = useLiveQuery(async () => {
    const profile = await getProfile(db);
    const days = current.days
      ? await db.program_day.bulkGet([...current.days])
      : await db.program_day.where('program_id').equals(current.program).sortBy('day_index');
    const list = days.filter((d): d is NonNullable<typeof d> => d != null);
    const exercises = new Map((await db.exercise.toArray()).map((e) => [e.id, e]));
    const day = list[Math.min(dayIdx, list.length - 1)];
    const plan = day ? await loadDayPlan(db, day.id) : null;
    return { profile, list, plan, exercises };
  }, [db, tab, dayIdx]);

  const locked = data?.profile && RANK[current.level] > RANK[data.profile.level];
  const describe = (ex: Exercise, all: Map<string, Exercise>) => {
    const parts = [muscleLabel(ex.primary_muscle)];
    const easier = ex.easier_id ? all.get(ex.easier_id)?.name : undefined;
    const harder = ex.harder_id ? all.get(ex.harder_id)?.name : undefined;
    if (easier) parts.push(`easier: ${easier.toLowerCase()}`);
    if (harder) parts.push(`harder: ${harder.toLowerCase()}`);
    return parts.join(' · ');
  };

  return (
    <>
      <div className="sub__head">
        <button
          type="button"
          className="back-btn"
          aria-label="Back to plan"
          onClick={() => navigate('/plan')}
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <div className="sub__head-text">
          <ScreenHeader title="Workouts" eyebrow={current.eyebrow} />
        </div>
      </div>
      <div className="segmented" role="tablist" aria-label="Program">
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            onClick={() => {
              setTab(x.id);
              setDayIdx(0);
            }}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="chip-row" role="tablist" aria-label="Session">
        {data?.list.map((d, i) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            className="chip"
            aria-selected={i === Math.min(dayIdx, data.list.length - 1)}
            onClick={() => setDayIdx(i)}
          >
            {d.name}
          </button>
        ))}
      </div>
      <p className="hint">
        {locked ? HINT[tab] : (HINT[tab] ?? '').replace(' You can look ahead.', '')}
      </p>
      <ol className="prog-list" aria-label={data?.plan?.day.name ?? 'Exercises'}>
        {data?.plan?.items.map((it, i) => (
          <li key={it.pe.id}>
            <button
              type="button"
              className="prog-row"
              onClick={() =>
                navigate(
                  `/exercise/${it.exercise.id}${locked ? '' : `?pe=${encodeURIComponent(it.pe.id)}`}`,
                )
              }
            >
              <span className="prog-row__n" aria-hidden="true">
                {i + 1}
              </span>
              <span className="prog-row__main">
                <span className="prog-row__name">{it.exercise.name}</span>
                <span className="prog-row__sub">{describe(it.exercise, data.exercises)}</span>
              </span>
              <span className="prog-row__rx">
                <span className="prog-row__sets">{setsReps(it.pe)}</span>
                <span className="prog-row__rest">rest {restLabel(it.pe.rest_sec)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
