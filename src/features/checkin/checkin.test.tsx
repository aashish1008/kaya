import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { saveWeight, supplementEvents } from '../../db/repos/body';
import { quickAdd } from '../../db/repos/food';
import { checkinHistory, targetsOn } from '../../db/repos/profile';
import { onboardTestUser } from '../../db/testing';
import { addDays, localDate as d, type LocalDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
const at = (iso: string) => setClock(fixedClock(iso, 'Asia/Kolkata'));

/** Flat 80 kg every morning and 2,000 kcal every day from the start up to `to`. */
async function logs(to: LocalDate) {
  for (let x = d('2026-12-14'); x <= to; x = addDays(x, 1)) {
    await saveWeight(db, x, 80);
    if (x < to) {
      await quickAdd(db, {
        date: x,
        meal: 'Lunch',
        name: 'Meal',
        kcal: 2000,
        protein_g: 150,
        carbs_g: 190,
        fat_g: 60,
        fibre_g: 30,
      });
    }
  }
}

beforeEach(async () => {
  at('2026-12-14T07:00');
  db = new KayaDB(`checkin-${crypto.randomUUID()}`);
  await onboardTestUser(db);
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

describe('Weekly check-in', () => {
  it('shows the week in numbers and keeps targets when there is one week of rates', async () => {
    await logs(d('2026-12-27'));
    at('2026-12-27T08:00');
    renderAt('/checkin/2026-12-27');
    expect(await screen.findByText('Sun 27/12/2026 · weeks 1–2')).toBeInTheDocument();
    const tile = (label: string) =>
      (screen.getByText(label).closest('.checkin-tile') as HTMLElement).textContent;
    expect(tile('Trend weight')).toContain('80.00 kg');
    expect(tile('Food logged')).toContain('7 / 7 days');
    expect(tile('Food logged')).toContain('avg 2,000 kcal');
    expect(tile('Waist')).toContain('92.0 cm');
    expect(tile('Maintenance')).toContain('≈ 2,405');
    expect(tile('Maintenance')).toContain('starting estimate');
    expect(screen.getByRole('heading', { name: 'Keep your targets' })).toBeInTheDocument();
    // Nothing to accept: one Done button, which saves the check-in.
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(screen.getByText(/Maintenance updates from your logs/)).toBeInTheDocument();
  });

  it('Accept saves new targets and shows them, old → new', async () => {
    // Weeks 2–3 flat, deficit already 405 → +150 would pass 500, so steps go up instead.
    await logs(d('2027-01-03'));
    at('2027-01-03T08:00');
    const u = userEvent.setup();
    const router = renderAt('/checkin/2027-01-03');
    expect(
      await screen.findByRole('heading', { name: 'Add 1,000 steps a day' }),
    ).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Accept' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'New targets' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/checkin/2027-01-03/targets');
    expect(screen.getByText('From Mon 04/01/2027')).toBeInTheDocument();
    const steps = screen.getByText('Steps').closest('.list-row') as HTMLElement;
    expect(within(steps).getByText('8,000 → 9,000')).toBeInTheDocument();
    expect(screen.getByText('Sun 10/01/2027')).toBeInTheDocument();
    expect(await targetsOn(db, d('2027-01-04'))).toMatchObject({ steps: 9000, kcal: 2000 });
    await u.click(screen.getByRole('button', { name: 'Done' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('Keep current with an event saves the event, skips the change and goes home', async () => {
    await logs(d('2027-01-03'));
    at('2027-01-03T08:00');
    const u = userEvent.setup();
    const router = renderAt('/checkin/2027-01-03');
    await u.click(await screen.findByRole('button', { name: 'Started creatine' }));
    expect(screen.getByRole('button', { name: 'Started creatine' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Keep current' }));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect((await supplementEvents(db)).map((e) => e.kind)).toEqual(['creatine_start']);
    expect((await checkinHistory(db))[0]).toMatchObject({ accepted: 0 });
    expect(await targetsOn(db, d('2027-01-04'))).toMatchObject({ steps: 8000 });
  });

  it('a check-in already saved shows what was decided instead of asking again', async () => {
    await logs(d('2027-01-03'));
    at('2027-01-03T08:00');
    const u = userEvent.setup();
    renderAt('/checkin/2027-01-03');
    await u.click(await screen.findByRole('button', { name: 'Keep current' }));
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    cleanup();
    renderAt('/checkin/2027-01-03');
    expect(await screen.findByText(/Saved · targets kept/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });
});
