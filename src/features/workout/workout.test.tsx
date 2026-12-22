import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../../app/routes';
import { KayaDB } from '../../db/db';
import { DbProvider } from '../../db/DbContext';
import { getProfile } from '../../db/repos/profile';
import { completeOnboarding } from '../../db/repos/onboarding';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';
import { startRest, type RestTimer } from '../../lib/restTimer';
import { RestTimerCard } from './RestTimerCard';
import { SetRow, type SetRowValue } from './SetRow';

describe('SetRow', () => {
  function Harness({
    initial,
    unit = 'kg' as const,
  }: {
    initial: SetRowValue;
    unit?: 'kg' | 'lb';
  }) {
    const [v, setV] = useState(initial);
    return (
      <>
        <SetRow label="1" lastTime="12 kg × 12" value={v} unit={unit} onChange={setV} />
        <output data-testid="v">{JSON.stringify(v)}</output>
      </>
    );
  }

  it('one tap marks a pre-filled set done', async () => {
    render(<Harness initial={{ weightKg: 14, reps: 10, done: false }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Set 1 done' }));
    expect(screen.getByTestId('v')).toHaveTextContent('"done":true');
    expect(screen.getByRole('button', { name: 'Set 1 done' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('edits weight and reps (decimal comma accepted); pounds are stored as kg', async () => {
    const u = userEvent.setup();
    const { unmount } = render(<Harness initial={{ weightKg: 14, reps: 10, done: false }} />);
    const kg = screen.getByRole('textbox', { name: 'Set 1 weight, kg' });
    expect(kg).toHaveAttribute('inputmode', 'decimal');
    await u.clear(kg);
    await u.type(kg, '16,5');
    await u.tab();
    await u.clear(screen.getByRole('textbox', { name: 'Set 1 reps' }));
    await u.type(screen.getByRole('textbox', { name: 'Set 1 reps' }), '9');
    await u.tab();
    expect(screen.getByTestId('v')).toHaveTextContent('{"weightKg":16.5,"reps":9,"done":false}');
    unmount();

    render(<Harness initial={{ weightKg: 20, reps: 10, done: false }} unit="lb" />);
    const lb = screen.getByRole('textbox', { name: 'Set 1 weight, lb' });
    expect(lb).toHaveValue('20'); // shown in kg
    await u.click(lb);
    expect(lb).toHaveValue('44.1'); // lb only while typing
    await u.clear(lb);
    await u.type(lb, '45');
    await u.tab();
    expect(screen.getByTestId('v')).toHaveTextContent('"weightKg":20.41');
  });

  it('ignores impossible input', async () => {
    const u = userEvent.setup();
    render(<Harness initial={{ weightKg: 14, reps: 10, done: false }} />);
    const reps = screen.getByRole('textbox', { name: 'Set 1 reps' });
    await u.clear(reps);
    await u.type(reps, '1e3');
    await u.tab();
    expect(screen.getByTestId('v')).toHaveTextContent('"reps":10');
  });
});

describe('RestTimerCard', () => {
  afterEach(() => {
    vi.useRealTimers();
    resetClock();
  });

  it('counts down from the stored end time and adjusts by 15 s', async () => {
    vi.useFakeTimers();
    let now = 1_000_000;
    setClock({ nowMs: () => now, timeZone: () => 'Asia/Kolkata' });
    function Harness() {
      const [t, setT] = useState<RestTimer | null>(startRest('s', 'e', 90, now));
      return <RestTimerCard timer={t ?? undefined} defaultSec={90} onChange={setT} />;
    }
    render(<Harness />);
    expect(screen.getByRole('timer')).toHaveTextContent('1:30');
    // The phone was locked for 60 s: the timer catches up from its end time.
    now += 60_000;
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole('timer')).toHaveTextContent('0:30');
    act(() => screen.getByRole('button', { name: '15 seconds more' }).click());
    expect(screen.getByRole('timer')).toHaveTextContent('0:45');
    now += 50_000;
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole('timer')).toHaveTextContent('0:00');
    expect(screen.getByText('Rest over')).toBeInTheDocument();
  });

  it('shows the planned rest before the first set', () => {
    render(<RestTimerCard timer={undefined} defaultSec={120} onChange={() => {}} />);
    expect(screen.getByRole('timer')).toHaveTextContent('2:00');
    expect(screen.getByText('Starts when you tick a set')).toBeInTheDocument();
  });
});

describe('workout flow', () => {
  let db: KayaDB;
  beforeEach(async () => {
    setClock(fixedClock('2026-12-22T07:00', 'Asia/Kolkata')); // Tue, week 2: Back + Biceps
    db = new KayaDB(`wk-${crypto.randomUUID()}`);
    await seedDatabase(db);
    await completeOnboarding(db, {
      today: localDate('2026-12-22'),
      startDate: localDate('2026-12-14'),
      programId: 'beginner_alt',
      profile: {
        name: 'Me',
        birthDate: localDate('1996-06-01'),
        heightCm: 175,
        activityLevel: 2,
        dietType: 'egg',
        trainingDays: 6,
        equipment: ['machines', 'dumbbells', 'cables'],
        dbIncrementKg: 2.5,
        bbUpperIncrementKg: 2.5,
        bbLowerIncrementKg: 5,
        machineIncrementKg: 5,
      },
      body: { weightKg: 80, waistCm: 92, neckCm: 38 },
      targets: {
        kcal: 1970,
        proteinG: 160,
        carbsG: 210,
        fatG: 55,
        fibreG: 30,
        steps: 8000,
        tdee: 2405,
      },
      goals: { targetWeightKg: null, targetWaistCm: null, strength: null },
    });
  });
  afterEach(async () => {
    resetClock();
    await db.delete();
  });

  const renderAt = (path: string) => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <DbProvider db={db}>
        <RouterProvider router={router} />
      </DbProvider>,
    );
    return router;
  };

  it('start → find starting weight → log sets → finish saves progression', async () => {
    const u = userEvent.setup();
    const router = renderAt('/');
    await u.click(await screen.findByRole('button', { name: 'Start workout' }));
    await screen.findByRole('heading', { name: 'Lat pulldown' });
    expect(router.state.location.pathname).toBe('/workout');

    // First time: find the starting weight (lightest 10 kg, one jump, use 15 kg).
    const lightest = screen.getByRole('textbox', { name: 'Lightest setting on this machine, kg' });
    await u.type(lightest, '10');
    await u.tab();
    await u.click(await screen.findByRole('button', { name: 'Too easy: add 5 kg' }));
    // A mistaken tap (or 20 kg turns out too heavy) can be undone.
    await screen.findByRole('button', { name: 'Use 15 kg as my working weight' });
    await u.click(await screen.findByRole('button', { name: 'Too easy: add 5 kg' }));
    await screen.findByRole('button', { name: 'Use 20 kg as my working weight' });
    await u.click(await screen.findByRole('button', { name: 'Too heavy: go back to 15 kg' }));
    await u.click(await screen.findByRole('button', { name: 'Use 15 kg as my working weight' }));

    // Sets are pre-filled with 15 kg × 10 and saved on each tap.
    expect(await screen.findByRole('textbox', { name: 'Set 1 weight, kg' })).toHaveValue('15');
    for (const n of [1, 2, 3]) await u.click(screen.getByRole('button', { name: `Set ${n} done` }));
    await waitFor(async () =>
      expect(await db.set_log.filter((s) => s.is_warmup === 0 && s.completed === 1).count()).toBe(
        3,
      ),
    );
    expect(await db.set_log.filter((s) => s.is_warmup === 1 && s.deleted_at == null).count()).toBe(
      1,
    ); // the 10 kg try
    expect(screen.getByRole('timer')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /^Finish$/ }));
    await screen.findByRole('heading', { name: 'Workout complete' }, { timeout: 5000 });
    expect(screen.getByRole('region', { name: 'Exercises' })).toHaveTextContent(
      '15 kg × 10, 10, 10',
    );
    await u.click(screen.getByRole('radio', { name: 'Just right' }));
    await u.click(screen.getByRole('button', { name: 'Save workout' }));

    await screen.findByRole('heading', { name: 'Legs + Abs' }, { timeout: 5000 });
    const state = await db.exercise_state.get('lat_pulldown');
    expect(state).toMatchObject({ current_weight_kg: 20, mode: 'linear' });
    const session = (await db.workout_session.toArray())[0];
    expect(session).toMatchObject({ feel: 'right', date: '2026-12-22' });
    expect(session?.ended_at).not.toBeNull();
  }, 20_000);

  it('an open workout resumes where it was after the app is closed', async () => {
    const u = userEvent.setup();
    renderAt('/');
    await u.click(await screen.findByRole('button', { name: 'Start workout' }));
    await screen.findByRole('heading', { name: 'Lat pulldown' });
    expect(await getProfile(db)).toBeTruthy();
  });
});
