import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../../app/routes';
import { KayaDB } from '../../db/db';
import { DbProvider } from '../../db/DbContext';
import { getSessionMinutes } from '../../db/repos/plan';
import { getProfile, targetsOn } from '../../db/repos/profile';
import { loadDraft } from '../../db/repos/onboarding';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;

beforeEach(async () => {
  setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
  db = new KayaDB(`onb-${crypto.randomUUID()}`);
  await seedDatabase(db);
});

afterEach(async () => {
  resetClock();
  await db.delete();
});

function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <DbProvider db={db}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  return router;
}

const user = () => userEvent.setup();
const next = (u: ReturnType<typeof user>, name = 'Continue') =>
  u.click(screen.getByRole('button', { name }));

describe('onboarding', () => {
  it('first launch goes through every step and lands on Today', async () => {
    const u = user();
    const router = renderApp('/');
    await screen.findByRole('heading', { name: 'Welcome to Kaya' });
    expect(router.state.location.pathname).toBe('/onboarding');

    // Welcome: the disclaimer must be confirmed.
    await next(u, 'Get started');
    expect(screen.getByRole('status')).toHaveTextContent('Tick the box');
    expect(screen.getByRole('checkbox', { name: 'I understand' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await u.click(screen.getByRole('checkbox', { name: 'I understand' }));
    await next(u, 'Get started');

    // 1. Start date: default is today (Monday 21/12/2026).
    expect(await screen.findByText('Step 1 of 6')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Mon 21\/12\/2026/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await u.click(screen.getByRole('radio', { name: /Mon 14\/12\/2026/ }));
    await next(u);

    // 2. About you.
    await u.type(screen.getByLabelText('Name'), 'Me');
    await u.type(screen.getByLabelText('Date of birth'), '1996-06-01');
    await next(u);

    // 3. Your body, with the live starting estimate.
    expect(screen.getByText('Step 3 of 6')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Height, cm'), '175');
    await u.type(screen.getByLabelText('Weight, kg'), '80');
    await u.type(screen.getByLabelText('Waist at belly button, cm'), '92');
    await u.type(screen.getByLabelText('Neck, cm'), '38');
    const card = screen.getByRole('region', { name: 'Starting estimate' });
    expect(card).toHaveTextContent('≈ 2,405 kcal');
    expect(card).toHaveTextContent('1,970 kcal');
    await next(u);

    // 4. Activity and diet: training time defaults to the evening, 19:00; pick 19:30.
    expect(screen.getByRole('radio', { name: 'Evening' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Usual start time')).toHaveValue('19:00');
    await u.click(screen.getByRole('radio', { name: 'Morning' }));
    expect(screen.getByLabelText('Usual start time')).toHaveValue('07:00');
    await u.click(screen.getByRole('radio', { name: 'Evening' }));
    await u.clear(screen.getByLabelText('Usual start time'));
    await u.type(screen.getByLabelText('Usual start time'), '19:30');
    // 5–6: keep the defaults, but train 75 min a workout.
    await next(u);
    expect(screen.getByRole('radio', { name: '60 min' })).toHaveAttribute('aria-checked', 'true');
    await u.click(screen.getByRole('radio', { name: '75 min' }));
    await next(u);
    await u.type(screen.getByLabelText('Target weight, kg'), '75');
    expect(screen.getByText(/Around 01\/03\/2027 – 29\/03\/2027/)).toBeInTheDocument();
    await next(u);

    // Summary.
    expect(screen.getByRole('heading', { name: 'Your starting plan' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Each day' })).toHaveTextContent('160 g');
    await next(u, 'Finish setup');

    await screen.findByRole('heading', { name: 'Today' });
    expect(router.state.location.pathname).toBe('/');
    expect(await getProfile(db)).toMatchObject({
      name: 'Me',
      level_started_on: '2026-12-14',
      training_time: '19:30',
    });
    expect((await targetsOn(db, localDate('2026-12-21')))?.kcal).toBe(1970);
    expect(await getSessionMinutes(db)).toBe(75);
  });

  it('resumes at the same step after the app is closed', async () => {
    const u = user();
    renderApp('/onboarding');
    await u.click(await screen.findByRole('checkbox', { name: 'I understand' }));
    await next(u, 'Get started');
    await screen.findByText('Step 1 of 6');
    await waitFor(async () => expect((await loadDraft<{ step: number }>(db))?.step).toBe(1));
    cleanup(); // the app is closed

    renderApp('/');
    expect(await screen.findByText('Step 1 of 6')).toBeInTheDocument();
  });

  it('is skipped once a profile exists', async () => {
    await db.profile.put({
      id: 'me',
      name: 'Me',
      birth_date: localDate('1996-06-01'),
      sex: 'male',
      height_cm: 175,
      activity_level: 2,
      diet_type: 'egg',
      training_days: 6,
      checkin_weekday: 0,
      db_increment_kg: 2.5,
      bb_upper_increment_kg: 2.5,
      bb_lower_increment_kg: 5,
      machine_increment_kg: 5,
      level: 'beginner',
      level_started_on: localDate('2026-12-14'),
      equipment: ['machines'],
      created_at: 1,
      updated_at: 1,
    });
    const router = renderApp('/onboarding');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();
  });
});
