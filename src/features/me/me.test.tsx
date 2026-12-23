import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../../app/routes';
import { MeasureField } from '../../components/MeasureField';
import { KayaDB } from '../../db/db';
import { DbProvider } from '../../db/DbContext';
import { getSessionMinutes } from '../../db/repos/plan';
import { getProfile, saveProfile } from '../../db/repos/profile';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';

let db: KayaDB;
beforeEach(async () => {
  db = new KayaDB(`me-${crypto.randomUUID()}`);
  await seedDatabase(db);
});
afterEach(async () => {
  cleanup();
  await db.delete();
});

describe('units for typing', () => {
  it('a waist typed in inches is kept in cm', async () => {
    const u = userEvent.setup();
    function Harness() {
      const [cm, setCm] = useState<number | null>(null);
      return (
        <DbProvider db={db}>
          <MeasureField kind="length" label="Waist" value={cm} onChange={setCm} />
          <output data-testid="cm">{String(cm)}</output>
        </DbProvider>
      );
    }
    render(<Harness />);
    await u.click(
      await screen.findByRole('button', { name: /Units: centimetres. Switch to inches/ }),
    );
    await screen.findByRole('button', { name: /Units: inches/ });
    await u.type(screen.getByRole('textbox', { name: 'Waist, in' }), '36.2');
    expect(screen.getByTestId('cm')).toHaveTextContent('91.9');
  });
});

describe('workout length', () => {
  it('Settings changes workout length', async () => {
    const u = userEvent.setup();
    await saveProfile(db, {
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
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/me/settings'] });
    render(
      <DbProvider db={db}>
        <RouterProvider router={router} />
      </DbProvider>,
    );
    const group = await screen.findByRole('radiogroup', { name: 'Workout length' });
    expect(within(group).getByRole('radio', { name: '60 min' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await u.click(within(group).getByRole('radio', { name: '90 min' }));
    await waitFor(async () => expect(await getSessionMinutes(db)).toBe(90));
  });
});

describe('reset app', () => {
  it('needs RESET typed, then deletes everything and starts setup again', async () => {
    const u = userEvent.setup();
    await saveProfile(db, {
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
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/me/settings'] });
    render(
      <DbProvider db={db}>
        <RouterProvider router={router} />
      </DbProvider>,
    );
    await u.click(await screen.findByRole('button', { name: 'Reset app' }));
    expect(screen.getByRole('button', { name: 'Back up first' })).toBeInTheDocument();
    const del = screen.getByRole('button', { name: 'Delete everything' });
    expect(del).toBeDisabled();
    await u.type(screen.getByLabelText('Type RESET to confirm'), 'reset');
    expect(del).toBeDisabled(); // must be exactly RESET
    await u.clear(screen.getByLabelText('Type RESET to confirm'));
    await u.type(screen.getByLabelText('Type RESET to confirm'), 'RESET');
    await u.click(del);
    await screen.findByRole('heading', { name: 'Welcome to Kaya' });
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(await getProfile(db)).toBeUndefined();
    expect(await db.exercise.count()).toBe(70);
  });
});
