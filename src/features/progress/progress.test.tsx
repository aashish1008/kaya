import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { measurements, saveMeasurement, savePhoto, saveWeight, weights } from '../../db/repos/body';
import { completeOnboarding } from '../../db/repos/onboarding';
import { finishSession, saveSet, startSession } from '../../db/repos/training';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;

beforeAll(() => {
  // jsdom has no object URLs for photo bytes.
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
});

beforeEach(async () => {
  setClock(fixedClock('2026-12-14T07:10', 'Asia/Kolkata'));
  db = new KayaDB(`progress-${crypto.randomUUID()}`);
  await seedDatabase(db);
  await completeOnboarding(db, {
    today: localDate('2026-12-14'),
    startDate: localDate('2026-12-14'),
    programId: 'beginner_alt',
    profile: {
      name: 'Me',
      birthDate: localDate('1996-06-01'),
      heightCm: 175,
      activityLevel: 2,
      dietType: 'veg',
      trainingDays: 6,
      equipment: ['machines', 'dumbbells', 'cables', 'barbell'],
      dbIncrementKg: 2.5,
      bbUpperIncrementKg: 2.5,
      bbLowerIncrementKg: 5,
      machineIncrementKg: 5,
    },
    body: { weightKg: 80, waistCm: 92, neckCm: 38 },
    targets: {
      kcal: 2000,
      proteinG: 150,
      carbsG: 190,
      fatG: 60,
      fibreG: 30,
      steps: 8000,
      tdee: 2405,
    },
    goals: { targetWeightKg: 74, targetWaistCm: 87, strength: null },
  });
  setClock(fixedClock('2026-12-21T07:10', 'Asia/Kolkata'));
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

describe('Progress tab', () => {
  it('shows the weight trend, the change and the measurement grid', async () => {
    await saveWeight(db, localDate('2026-12-21'), 79);
    renderAt('/progress');
    expect(await screen.findByRole('heading', { name: 'Progress' })).toBeInTheDocument();
    expect(screen.getByText('Since 14/12/2026')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Weight' })).toHaveAttribute('aria-checked', 'true');
    const chart = screen.getByRole('group', { name: /Weight trend/ });
    expect(chart).toHaveAccessibleName(/goal 74 kg/);
    expect(screen.getByRole('region', { name: 'Measurements' })).toHaveTextContent(
      /Waist\s*92(\.0)? cm/,
    );
  });

  it('body fat is always labelled as an estimate', async () => {
    const u = userEvent.setup();
    renderAt('/progress');
    await u.click(await screen.findByRole('radio', { name: 'Body fat' }));
    expect(screen.getByText(/likely reads low for South Asians/)).toBeInTheDocument();
  });

  it('strength shows the most-logged lifts, or how to get them', async () => {
    const u = userEvent.setup();
    renderAt('/progress');
    await u.click(await screen.findByRole('radio', { name: 'Strength' }));
    expect(screen.getByText(/Log a few workouts/)).toBeInTheDocument();
  });

  it('strength: a lift with history gets a chip and a chart', async () => {
    const s = await startSession(db, { name: 'A', programDayId: null });
    await saveSet(db, {
      session_id: s.id,
      exercise_id: 'bb_bench_press',
      set_idx: 0,
      is_warmup: 0,
      weight_kg: 40,
      reps: 10,
      seconds: null,
      rir: 2,
      completed: 1,
    });
    await finishSession(db, s.id, { states: [] });
    const u = userEvent.setup();
    renderAt('/progress');
    await u.click(await screen.findByRole('radio', { name: 'Strength' }));
    expect(await screen.findByRole('radio', { name: /Barbell bench press/i })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /estimated 1-rep max/i })).toBeInTheDocument();
  });
});

describe('Progress periods (v1.2.0)', () => {
  /** The visible readout of the selected point (the hidden list repeats every point). */
  const readout = () => document.querySelector('.progress-readout');
  // Four weekly weigh-ins before the program plus the two in it: a clear downward trend.
  const history = async () => {
    for (const [date, kg] of [
      ['2026-11-23', 82],
      ['2026-11-30', 81.5],
      ['2026-12-07', 81],
      ['2026-12-21', 79],
    ] as const)
      await saveWeight(db, localDate(date), kg);
  };

  it('opens on 3 months by week with the change in words and a weekly rate', async () => {
    await history();
    renderAt('/progress');
    expect(await screen.findByRole('radio', { name: '3M' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByText(/^Down [\d.]+ kg since 23\/11 · about [\d.]+ kg a week$/),
    ).toBeInTheDocument();
    // The big number is the trend whatever the grouping; this week is not over yet.
    expect(screen.getByText('Trend weight (smoothed)')).toBeInTheDocument();
    expect(readout()).toHaveTextContent(
      /^Week of 21\/12 \(so far\) · weighed 79\.0 kg · 1 weigh.in$/,
    );
  });

  it('a shorter range shows days; arrow keys move between points', async () => {
    const u = userEvent.setup();
    await history();
    renderAt('/progress');
    await u.click(await screen.findByRole('radio', { name: '1M' }));
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveAttribute('aria-checked', 'true');
    expect(readout()).toHaveTextContent(/^21\/12 · weighed 79\.0 kg · trend [\d.]+ kg$/);
    screen.getByRole('group', { name: /Weight trend/ }).focus();
    await u.keyboard('{ArrowLeft}');
    expect(readout()).toHaveTextContent(/^14\/12 · weighed 80\.0 kg · trend [\d.]+ kg$/);
  });

  it('Custom: pick dates, and the chip shows them', async () => {
    const u = userEvent.setup();
    await history();
    renderAt('/progress');
    await u.click(await screen.findByRole('button', { name: 'Custom range' }));
    const sheet = await screen.findByRole('dialog', { name: 'Custom range' });
    await u.clear(within(sheet).getByLabelText('From'));
    await u.type(within(sheet).getByLabelText('From'), '2026-12-01');
    await u.clear(within(sheet).getByLabelText('To'));
    await u.type(within(sheet).getByLabelText('To'), '2026-12-21');
    await u.click(within(sheet).getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('button', { name: 'Custom range' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('radio', { name: '3M' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/between 01\/12 and 21\/12/)).toBeInTheDocument();
  });

  it('a range with no readings says so, and the goal still uses today', async () => {
    const u = userEvent.setup();
    await history();
    renderAt('/progress');
    await u.click(await screen.findByRole('button', { name: 'Custom range' }));
    const sheet = await screen.findByRole('dialog', { name: 'Custom range' });
    await u.clear(within(sheet).getByLabelText('From'));
    await u.type(within(sheet).getByLabelText('From'), '2026-10-01');
    await u.clear(within(sheet).getByLabelText('To'));
    await u.type(within(sheet).getByLabelText('To'), '2026-10-15');
    await u.click(within(sheet).getByRole('button', { name: 'Apply' }));
    expect(
      screen.getByText('No readings between 01/10 and 15/10. Try a longer range.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Weigh in to start/)).toBeNull();
  });

  it('Apply explains why it is off when the dates are the wrong way round', async () => {
    const u = userEvent.setup();
    renderAt('/progress');
    await u.click(await screen.findByRole('button', { name: 'Custom range' }));
    const sheet = await screen.findByRole('dialog', { name: 'Custom range' });
    await u.clear(within(sheet).getByLabelText('From'));
    await u.type(within(sheet).getByLabelText('From'), '2026-12-20');
    await u.clear(within(sheet).getByLabelText('To'));
    await u.type(within(sheet).getByLabelText('To'), '2026-12-10');
    expect(within(sheet).getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(within(sheet).getByText('From must be on or before To.')).toBeInTheDocument();
  });

  it('a range longer than the data says since the first reading', async () => {
    const u = userEvent.setup();
    await history();
    renderAt('/progress');
    await u.click(await screen.findByRole('radio', { name: '1Y' }));
    expect(
      screen.getByText(/^Down [\d.]+ kg since 23\/11 · about [\d.]+ kg a week$/),
    ).toBeInTheDocument();
  });

  it('How to read this explains the chart', async () => {
    const u = userEvent.setup();
    renderAt('/progress');
    await u.click(await screen.findByRole('button', { name: 'How to read this' }));
    const sheet = await screen.findByRole('dialog', { name: 'How to read this' });
    expect(sheet).toHaveTextContent(/trend/i);
  });

  it('body fat: the change in whole % and always an estimate', async () => {
    const u = userEvent.setup();
    await saveMeasurement(db, {
      date: localDate('2026-12-21'),
      waist_navel_cm: 88,
      neck_cm: 38,
      chest_cm: null,
      arm_cm: null,
      thigh_cm: null,
      hips_cm: null,
      notes: '',
    });
    renderAt('/progress');
    await u.click(await screen.findByRole('radio', { name: 'Body fat' }));
    await u.click(screen.getByRole('radio', { name: 'Day' }));
    expect(
      screen.getByText(/^(Down \d+ percentage points?|No change) since 14\/12 \(estimate\)$/),
    ).toBeInTheDocument();
  });
});

describe('Weigh-in', () => {
  it('opens from Progress, steps by 0.1 kg and saves today', async () => {
    const u = userEvent.setup();
    renderAt('/progress');
    await u.click(await screen.findByRole('button', { name: 'Weigh in' }));
    const sheet = await screen.findByRole('dialog', { name: 'Morning weigh-in' });
    expect(within(sheet).getByLabelText('Weight, kg')).toHaveValue('80.0');
    await u.click(within(sheet).getByRole('button', { name: 'Less' }));
    await u.click(within(sheet).getByRole('button', { name: 'Save weight' }));
    await waitFor(async () =>
      expect((await weights(db)).find((w) => w.date === '2026-12-21')?.weight_kg).toBe(79.9),
    );
  });

  it('asks before saving a weight more than 3 % from the trend', async () => {
    const u = userEvent.setup();
    renderAt('/');
    await u.click(await screen.findByRole('button', { name: 'Weigh in' }));
    const sheet = await screen.findByRole('dialog', { name: 'Morning weigh-in' });
    const input = within(sheet).getByLabelText('Weight, kg');
    await u.clear(input);
    await u.type(input, '85');
    await u.click(within(sheet).getByRole('button', { name: 'Save weight' }));
    expect(await within(sheet).findByText(/Is 85\.0 kg right\?/)).toBeInTheDocument();
    expect((await weights(db)).some((w) => w.date === '2026-12-21')).toBe(false);
    await u.click(within(sheet).getByRole('button', { name: 'Yes, save' }));
    await waitFor(async () =>
      expect((await weights(db)).find((w) => w.date === '2026-12-21')?.weight_kg).toBe(85),
    );
  });
});

describe('Add measurement', () => {
  it('averages two readings per site and shows the result compared with the start', async () => {
    const u = userEvent.setup();
    const router = renderAt('/progress/measure');
    await u.type(await screen.findByLabelText('Waist, 1st reading'), '91.6');
    await u.type(screen.getByLabelText('Waist, 2nd reading'), '91.4');
    expect(screen.getByRole('row', { name: /Waist/ })).toHaveTextContent('91.5');
    await u.type(screen.getByLabelText('Neck, 1st reading'), '38');
    await u.type(screen.getByLabelText('Neck, 2nd reading'), '38');
    await u.click(screen.getByRole('button', { name: 'Save measurements' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/progress\/saved\//));
    expect(await screen.findByRole('heading', { name: 'Nice work' })).toBeInTheDocument();
    expect(screen.getByText(/compared with your start, 14\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/likely reads low for South Asians/)).toBeInTheDocument();
    const latest = (await measurements(db)).at(-1);
    expect(latest).toMatchObject({ waist_navel_cm: 91.5, neck_cm: 38, chest_cm: null });
  });

  it('asks to measure again when two readings are more than 2 cm apart', async () => {
    const u = userEvent.setup();
    renderAt('/progress/measure');
    await u.type(await screen.findByLabelText('Waist, 1st reading'), '90');
    await u.type(screen.getByLabelText('Waist, 2nd reading'), '93');
    expect(screen.getByText(/more than 2 cm apart/i)).toBeInTheDocument();
  });
});

describe('Review fixes', () => {
  it('inches are for typing only: the average shows in cm and switching converts typed values', async () => {
    const u = userEvent.setup();
    renderAt('/progress/measure');
    await u.type(await screen.findByLabelText('Thigh, 1st reading'), '57');
    await u.click(screen.getByRole('radio', { name: 'inches' }));
    expect(screen.getByLabelText('Thigh, 1st reading')).toHaveValue('22.4');
    await u.type(screen.getByLabelText('Waist, 1st reading'), '36');
    await u.type(screen.getByLabelText('Waist, 2nd reading'), '36');
    expect(screen.getByRole('row', { name: /Waist/ })).toHaveTextContent('91.4 cm');
    expect(screen.getByText(/saved in cm/)).toBeInTheDocument();
  });

  it('the photo picker lets you choose camera or library (no forced camera)', async () => {
    const u = userEvent.setup();
    renderAt('/progress/photos');
    await u.click(await screen.findByRole('button', { name: 'Take photos' }));
    const inputs = document.querySelectorAll('input[type="file"]');
    expect(inputs).toHaveLength(3);
    inputs.forEach((i) => expect(i).not.toHaveAttribute('capture'));
  });

  it('a waist that went down shows as a good change in the grid', async () => {
    await saveMeasurementQuick();
    renderAt('/progress');
    const grid = await screen.findByRole('region', { name: 'Measurements' });
    expect(within(grid).getByText('▼ 1.0 cm').closest('.progress-grid__change')).toHaveClass(
      'tone-good',
    );
    expect(within(grid).getByText('down 1.0 cm')).toBeInTheDocument(); // what VoiceOver reads
  });
});

async function saveMeasurementQuick() {
  const { saveMeasurement } = await import('../../db/repos/body');
  await saveMeasurement(db, {
    date: localDate('2026-12-20'),
    waist_navel_cm: 91,
    neck_cm: 38,
    chest_cm: null,
    arm_cm: null,
    thigh_cm: null,
    hips_cm: null,
    notes: '',
  });
}

describe('Toasts on full-screen pages', () => {
  it('a toast (with Undo) shows on a page without the tab bar', async () => {
    const { useToastStore } = await import('../../stores/toastStore');
    renderAt('/progress/photos');
    await screen.findByRole('heading', { level: 1, name: 'Photos' });
    act(() => useToastStore.getState().show('Photo deleted', async () => {}));
    expect(await screen.findByText('Photo deleted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });
});

describe('Weigh-in loading', () => {
  it('Save weight stays off until earlier weigh-ins have loaded, so the 3 % check always runs', async () => {
    const body = await import('../../db/repos/body');
    const u = userEvent.setup();
    renderAt('/');
    const open = await screen.findByRole('button', { name: 'Weigh in' });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const real = body.weights;
    const spy = vi.spyOn(body, 'weights').mockImplementation(async (d) => {
      await gate;
      return real(d);
    });
    await u.click(open);
    expect(screen.getByRole('button', { name: 'Save weight' })).toBeDisabled();
    release();
    await vi.waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save weight' })).toBeEnabled(),
    );
    spy.mockRestore();
  });
});

describe('Fitness review fixes', () => {
  it('first measurement: no comparison wording, no recomposition hint', async () => {
    await db.measurement.clear();
    const u = userEvent.setup();
    renderAt('/progress/measure');
    await u.type(await screen.findByLabelText('Waist, 1st reading'), '92');
    await u.click(screen.getByRole('button', { name: 'Save measurements' }));
    expect(await screen.findByText(/First measurement saved/)).toBeInTheDocument();
    expect(screen.queryByText(/losing fat/)).toBeNull();
  });

  it('shows the recomposition hint only when waist, strength and weight all agree', async () => {
    const { saveMeasurement } = await import('../../db/repos/body');
    // Bench on the day of the first measurement, then stronger after it; trend weight down.
    setClock(fixedClock('2026-12-14T18:00', 'Asia/Kolkata'));
    for (const [w, reps] of [
      [40, 8],
      [42.5, 8],
    ] as const) {
      const s = await startSession(db, { name: 'A', programDayId: null });
      await saveSet(db, {
        session_id: s.id,
        exercise_id: 'bb_bench_press',
        set_idx: 0,
        is_warmup: 0,
        weight_kg: w,
        reps,
        seconds: null,
        rir: 2,
        completed: 1,
      });
      await finishSession(db, s.id, { states: [] });
      setClock(fixedClock('2026-12-18T07:00', 'Asia/Kolkata'));
    }
    await saveWeight(db, localDate('2026-12-20'), 79.6);
    setClock(fixedClock('2026-12-21T07:10', 'Asia/Kolkata'));
    const m = await saveMeasurement(db, {
      date: localDate('2026-12-21'),
      waist_navel_cm: 91.2,
      neck_cm: 38,
      chest_cm: null,
      arm_cm: null,
      thigh_cm: null,
      hips_cm: null,
      notes: '',
    });
    renderAt(`/progress/saved/${m.id}`);
    expect(
      await screen.findByText(/a good sign you're losing fat and keeping muscle/),
    ).toBeInTheDocument();
  });

  it('a mistyped single reading is caught even when the average looks fine', async () => {
    const u = userEvent.setup();
    renderAt('/progress/measure');
    await u.type(await screen.findByLabelText('Waist, 1st reading'), '91.5');
    await u.type(screen.getByLabelText('Waist, 2nd reading'), '9.15');
    expect(screen.getByText(/Waist should be between 50 and 200 cm/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save measurements' })).toBeDisabled();
  });
});

describe('Photos', () => {
  it('lists sets by date and compares two of them', async () => {
    const bytes = new ArrayBuffer(8);
    for (const [date, pose] of [
      ['2026-12-14', 'front'],
      ['2026-12-14', 'side'],
      ['2026-12-20', 'front'],
    ] as const) {
      await savePhoto(db, {
        date: localDate(date),
        pose,
        flexed: 0,
        bytes,
        width: 810,
        height: 1080,
      });
    }
    await saveWeight(db, localDate('2026-12-20'), 78.4);
    const u = userEvent.setup();
    const router = renderAt('/progress/photos');
    expect(await screen.findByText(/Photos stay on this iPhone/)).toBeInTheDocument();
    await u.click(screen.getByRole('checkbox', { name: /Mon 14\/12\/2026/ }));
    await u.click(screen.getByRole('checkbox', { name: /Sun 20\/12\/2026/ }));
    await u.click(screen.getByRole('button', { name: 'Compare 2 dates' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/compare'));
    expect(await screen.findByText('14/12/2026')).toBeInTheDocument();
    expect(screen.getByText('20/12/2026')).toBeInTheDocument();
    // Trend weight, not a single scale reading: 80.0 → 79.84 after one 78.4 kg weigh-in.
    expect(screen.getByRole('region', { name: 'Change' })).toHaveTextContent(/Weight\s*−0\.2\s*kg/);
  });
});
