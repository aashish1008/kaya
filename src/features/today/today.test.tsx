import { updateProfile } from '../../db/repos/profile';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { saveWeight, stepsBetween } from '../../db/repos/body';
import { quickAdd } from '../../db/repos/food';
import { getMeta, setMeta } from '../../db/repos/meta';
import { onboardTestUser } from '../../db/testing';
import { addDays, localDate as d } from '../../domain/localDate';
import { fixedClock, nowMs, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
const at = (iso: string) => setClock(fixedClock(iso, 'Asia/Kolkata'));

beforeEach(async () => {
  at('2026-12-14T07:00');
  db = new KayaDB(`today-${crypto.randomUUID()}`);
  await onboardTestUser(db);
  at('2026-12-21T07:10');
});
afterEach(async () => {
  resetClock();
  await db.delete();
});

const renderAt = (path = '/') => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <DbProvider db={db}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  return router;
};

const food = (date: string, kcal: number, protein = 0) =>
  quickAdd(db, {
    date: d(date),
    meal: 'Lunch',
    name: 'Meal',
    kcal,
    protein_g: protein,
    carbs_g: 0,
    fat_g: 0,
    fibre_g: 0,
  });

describe('Today', () => {
  it('shows the day, week and week type, then calories left and macros', async () => {
    await food('2026-12-21', 1240, 92);
    renderAt();
    expect(await screen.findByText('Mon 21/12/2026 · Week 2 · Split')).toBeInTheDocument();
    const ring = await screen.findByRole('link', {
      name: 'Food: 1,240 of 2,000 kcal eaten, 760 left',
    });
    expect(
      within(ring.closest('section') as HTMLElement).getByText('92/150 g'),
    ).toBeInTheDocument();
  });

  it('before the program starts, says when week 1 begins instead of "rest day"', async () => {
    at('2026-12-12T08:00');
    renderAt();
    expect(
      await screen.findByRole('heading', { name: 'Week 1 starts Monday' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Program starts Mon 14/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Sat 12/12/2026')).toBeInTheDocument(); // no "Week 1" yet
    expect(screen.queryByText('Rest and recover')).toBeNull();
  });

  it('shows the trend weight and its change this week', async () => {
    for (let i = 0; i <= 7; i++) await saveWeight(db, addDays(d('2026-12-14'), i), 80 - i * 0.2);
    renderAt();
    const tile = (await screen.findByText('Weight · trend')).closest('a') as HTMLElement;
    expect(within(tile).getByText(/kg this week/)).toHaveTextContent('▼');
  });

  it('enters today’s steps from the Steps tile', async () => {
    const u = userEvent.setup();
    renderAt();
    await u.click(await screen.findByRole('button', { name: /Steps/ }));
    await u.type(screen.getByLabelText('Steps today'), '6420');
    await u.click(screen.getByRole('button', { name: 'Save steps' }));
    expect(await screen.findByText('6,420')).toBeInTheDocument();
    expect(screen.getByText('Goal 8,000')).toBeInTheDocument();
    expect((await stepsBetween(db, d('2026-12-21'), d('2026-12-21')))[0]?.steps).toBe(6420);
  });

  it('shows the check-in banner on check-in day', async () => {
    at('2026-12-27T08:00');
    renderAt();
    const link = await screen.findByRole('link', { name: /Weekly check-in/ });
    expect(link).toHaveAttribute('href', '/checkin/2026-12-27');
  });

  it('a missed check-in opens by itself once, then stays as a banner', async () => {
    at('2026-12-29T08:00');
    const router = renderAt();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Weekly check-in' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/checkin/2026-12-27');
    expect(await getMeta(db, 'checkin_opened_for')).toBe('2026-12-27');
  });

  it('does not open the missed check-in again after the first time', async () => {
    at('2026-12-29T08:00');
    await setMeta(db, 'checkin_opened_for', '2026-12-27');
    renderAt();
    expect(await screen.findByRole('link', { name: /Weekly check-in/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
  });

  it('asks to back up on Sunday, and not once backed up today', async () => {
    at('2026-12-20T09:00');
    renderAt();
    expect(await screen.findByRole('button', { name: 'Back up now' })).toBeInTheDocument();
  });

  it('no backup card on a Sunday already backed up', async () => {
    at('2026-12-20T09:00');
    await setMeta(db, 'last_backup_at', nowMs());
    renderAt();
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await screen.findByText('Weight · trend');
    expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
  });
});

describe('Training time on Today (v1.2.0)', () => {
  it('an evening session shows when it is planned and the caffeine tip', async () => {
    await updateProfile(db, { training_time: '19:00' });
    renderAt();
    const card = await screen.findByRole('region', { name: "Today's workout" });
    expect(within(card).getByText('Planned for 19:00')).toBeInTheDocument();
    expect(
      within(card).getByText(
        'Late session: caffeine is best stopped 6–8 h before bed, so you may want to skip it before this one.',
      ),
    ).toBeInTheDocument();
  });

  it('a morning session shows the time but no caffeine tip', async () => {
    await updateProfile(db, { training_time: '07:00' });
    renderAt();
    const card = await screen.findByRole('region', { name: "Today's workout" });
    expect(within(card).getByText('Planned for 07:00')).toBeInTheDocument();
    expect(within(card).queryByText(/Late session/)).toBeNull();
  });

  it('no training time set: neither shows', async () => {
    renderAt();
    const card = await screen.findByRole('region', { name: "Today's workout" });
    expect(within(card).queryByText(/Planned for/)).toBeNull();
    expect(within(card).queryByText(/Late session/)).toBeNull();
  });
});
