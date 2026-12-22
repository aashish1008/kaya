import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from './routes';
import { KayaDB } from '../db/db';
import { DbProvider } from '../db/DbContext';
import { localDate } from '../domain/localDate';

let db: KayaDB;

beforeEach(async () => {
  db = new KayaDB(`routes-${crypto.randomUUID()}`);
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
});

afterEach(async () => {
  await db.delete();
});

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <DbProvider db={db}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  return router;
}

describe('tab routes', () => {
  it.each([
    ['/', 'Today', 'Today'],
    ['/plan', 'Your plan', 'Plan'],
    ['/food', 'Food', 'Food'],
    ['/progress', 'Progress', 'Progress'],
    ['/me', 'Goals', 'Me'],
  ])('%s shows header "%s" with the %s tab active', async (path, header, tab) => {
    renderAt(path);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(header);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the five tabs in order', async () => {
    renderAt('/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Today', 'Plan', 'Food', 'Progress', 'Me']);
  });

  it('navigates between tabs', async () => {
    const router = renderAt('/');
    await userEvent.click(await screen.findByRole('link', { name: 'Food' }));
    expect(router.state.location.pathname).toBe('/food');
    // The Food tab draws once its day has loaded from IndexedDB.
    expect(await screen.findByRole('heading', { level: 1, name: 'Food' })).toBeInTheDocument();
  });

  it('redirects unknown paths to Today', async () => {
    const router = renderAt('/nope');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('sends a first launch (no profile) to onboarding', async () => {
    await db.profile.clear();
    const router = renderAt('/');
    await screen.findByRole('heading', { name: 'Welcome to Kaya' });
    expect(router.state.location.pathname).toBe('/onboarding');
  });
});
