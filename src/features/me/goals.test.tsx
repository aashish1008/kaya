import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { activeGoals, getProfile } from '../../db/repos/profile';
import { onboardTestUser } from '../../db/testing';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
const at = (iso: string) => setClock(fixedClock(iso, 'Asia/Kolkata'));

beforeEach(async () => {
  at('2026-12-14T07:00');
  db = new KayaDB(`goals-${crypto.randomUUID()}`);
  await onboardTestUser(db);
  at('2026-12-22T07:10');
});
afterEach(async () => {
  resetClock();
  await db.delete();
});

const renderAt = (path = '/me') => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <DbProvider db={db}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  return router;
};

const tile = (label: string) =>
  (
    screen
      .getByText(label, { selector: '.goals-tile__label' })
      .closest('.goals-tile') as HTMLElement
  ).textContent;
const goalRow = (name: string) =>
  screen.getByText(name, { selector: '.goal__name' }).closest('.goal') as HTMLElement;

describe('Goals tab', () => {
  it('shows who, the targets and why', async () => {
    renderAt();
    expect(await screen.findByText('Me · 175 cm · 80.0 kg')).toBeInTheDocument();
    expect(tile('Calories')).toContain('2,000');
    expect(tile('Calories')).toContain('≈ 405 below maintenance');
    expect(tile('Protein')).toContain('150 g');
    expect(tile('Protein')).toContain('≈ 1.9 g per kg');
    expect(tile('Steps')).toContain('8,000');
    expect(tile('Training')).toContain('6 days');
  });

  it('shows each goal with progress and an ETA as a range, never a date', async () => {
    renderAt();
    const weight = goalRow(await screen.findByText('Reach 74 kg').then((e) => e.textContent!));
    expect(within(weight).getByText('11–17 weeks')).toBeInTheDocument();
    expect(within(weight).getByText('80.0 → 80.0 kg · lose 0.4–0.6 kg a week')).toBeInTheDocument();
    expect(weight).toHaveAccessibleName('Reach 74 kg, 11–17 weeks, 0 % there. Edit goal');
    const waist = goalRow('Waist under 87 cm');
    expect(within(waist).getByText('5.0 cm to go')).toBeInTheDocument();
  });

  it('edits and removes a goal', async () => {
    const u = userEvent.setup();
    renderAt();
    await u.click(await screen.findByRole('button', { name: /Reach 74 kg/ }));
    const field = screen.getByLabelText('Target, kg');
    await u.clear(field);
    await u.type(field, '75');
    await u.click(screen.getByRole('button', { name: 'Save goal' }));
    expect(await screen.findByText('Reach 75 kg')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /Waist under 87 cm/ }));
    await u.click(screen.getByRole('button', { name: 'Remove goal' }));
    await vi.waitFor(async () =>
      expect((await activeGoals(db)).map((g) => g.kind)).toEqual(['weight']),
    );
  });

  it('a goal row tells VoiceOver its name, ETA and progress', async () => {
    renderAt();
    expect(
      await screen.findByRole('button', {
        name: 'Reach 74 kg, 11–17 weeks, 0 % there. Edit goal',
      }),
    ).toBeInTheDocument();
  });

  it('a body-fat goal needs a measurement first (else progress would never move)', async () => {
    await db.measurement.clear();
    const u = userEvent.setup();
    renderAt();
    await u.click(await screen.findByRole('button', { name: 'Add goal' }));
    await u.click(screen.getByRole('radio', { name: 'Body fat' }));
    await u.type(screen.getByLabelText('Target, %'), '15');
    expect(screen.getByText(/Measure waist and neck first/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save goal' })).toBeDisabled();
  });

  it('a weight goal can be typed in pounds and is saved in kg', async () => {
    const { setUnits } = await import('../../db/repos/plan');
    await setUnits(db, { length: 'cm', weight: 'lb' });
    const u = userEvent.setup();
    renderAt();
    await u.click(await screen.findByRole('button', { name: /Reach 74 kg/ }));
    const field = await screen.findByLabelText('Target, lb');
    await u.clear(field);
    await u.type(field, '165');
    await u.click(screen.getByRole('button', { name: 'Save goal' }));
    expect(await screen.findByText('Reach 74.8 kg')).toBeInTheDocument();
  });

  it('adds a body-fat goal with its estimate caveat', async () => {
    const u = userEvent.setup();
    renderAt();
    await u.click(await screen.findByRole('button', { name: 'Add goal' }));
    await u.click(screen.getByRole('radio', { name: 'Body fat' }));
    await u.type(screen.getByLabelText('Target, %'), '15');
    await u.click(screen.getByRole('button', { name: 'Save goal' }));
    const row = goalRow(await screen.findByText('Body fat ≈ 15 %').then((e) => e.textContent!));
    expect(within(row).getByText(/± 3–4 %/)).toBeInTheDocument();
    expect(within(row).getByText(/weeks$/)).toBeInTheDocument();
  });

  it('level up: checklist, form self-check, and moving up early with a warning', async () => {
    const u = userEvent.setup();
    renderAt();
    const card = (await screen.findByRole('heading', { name: 'Level up to Intermediate' })).closest(
      'section',
    ) as HTMLElement;
    const form = within(card).getByRole('checkbox', { name: /form/i });
    expect(form).not.toBeChecked();
    await u.click(form);
    await vi.waitFor(() =>
      expect(within(card).getByRole('checkbox', { name: /form/i })).toBeChecked(),
    );

    await u.click(within(card).getByRole('button', { name: 'Move up to Intermediate' }));
    expect(screen.getByText(/Not every check is met yet/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Move up anyway' }));
    expect(await screen.findByText('Upper / Lower starts Mon 28/12/2026')).toBeInTheDocument();
    expect(await getProfile(db)).toMatchObject({ level: 'intermediate' });
  });

  it('opens the check-in history, which says when the first check-in is', async () => {
    const u = userEvent.setup();
    const router = renderAt();
    await u.click(await screen.findByRole('link', { name: 'Weekly check-ins' }));
    expect(router.state.location.pathname).toBe('/me/checkins');
    expect(
      await screen.findByText('Your first check-in is on Sun 27/12/2026.'),
    ).toBeInTheDocument();
  });

  it('the gear opens Settings', async () => {
    const u = userEvent.setup();
    const router = renderAt();
    await u.click(await screen.findByRole('link', { name: 'Settings' }));
    expect(router.state.location.pathname).toBe('/me/settings');
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  });
});
