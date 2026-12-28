import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { foodLogFor } from '../../db/repos/food';
import { localDate } from '../../domain/localDate';
import { usePlateStore } from '../../stores/plateStore';
import { setupFoodScreens } from './foodTestSetup';

const t = setupFoodScreens();
const TODAY = localDate('2026-12-21');
const plate = () => usePlateStore.getState();
const PLATE = '/food/plate?date=2026-12-21&meal=lunch';

describe('Your plate', () => {
  it('lists the foods with amounts and total kcal; + and Remove change it', async () => {
    plate().add({ foodId: t.foodId('Banana'), unitName: '1 medium', qty: 1 });
    plate().add({ foodId: t.foodId('Carrot, raw'), unitName: '1 medium', qty: 1 });
    const u = userEvent.setup();
    t.renderAt(PLATE);
    const banana = await screen.findByRole('group', { name: 'Banana' });
    expect(within(banana).getByLabelText('Amount in 1 medium')).toHaveValue('1');
    expect(screen.getByText(/2 items · ≈ 130 kcal/)).toBeInTheDocument(); // 105 + 25
    await u.click(within(banana).getByRole('button', { name: 'More Banana' }));
    expect(within(banana).getByLabelText('Amount in 1 medium')).toHaveValue('2');
    await u.click(screen.getByRole('button', { name: 'Remove Carrot, raw' }));
    expect(screen.queryByRole('group', { name: 'Carrot, raw' })).toBeNull();
    expect(screen.getByText(/1 item · ≈ 210 kcal/)).toBeInTheDocument();
  });

  it('adds everything to the meal in one go; Undo takes it all back', async () => {
    plate().add({ foodId: t.foodId('Banana'), unitName: '1 medium', qty: 1 });
    plate().addMany([
      { foodId: t.foodId('Carrot, cooked'), unitName: 'grams', qty: 150, dish: 'Carrot fry' },
      { foodId: t.foodId('Cooking oil'), unitName: 'grams', qty: 11.3, dish: 'Carrot fry' },
    ]);
    const u = userEvent.setup();
    const router = t.renderAt(PLATE);
    expect(await screen.findByRole('heading', { name: 'Carrot fry' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Add 3 to Lunch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food'));
    const rows = await foodLogFor(t.db(), TODAY);
    expect(rows.map((r) => r.name_snapshot).sort()).toEqual([
      'Banana',
      'Carrot fry · Carrot, cooked',
      'Carrot fry · Cooking oil',
    ]);
    expect(rows.every((r) => r.meal === 'lunch')).toBe(true);
    expect(plate().items).toEqual([]);
    // Wait for Food to draw its own toast: the plate screen's Undo is detached on navigation.
    await screen.findByRole('heading', { level: 1, name: 'Food' });
    await u.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await foodLogFor(t.db(), TODAY)).toHaveLength(0));
  });

  it('amounts take decimals, and a row over the limits says so and blocks Add', async () => {
    plate().add({ foodId: t.foodId('Banana'), unitName: '1 medium', qty: 1 });
    const u = userEvent.setup();
    t.renderAt(PLATE);
    const banana = await screen.findByRole('group', { name: 'Banana' });
    const amount = within(banana).getByLabelText('Amount in 1 medium');
    await u.clear(amount);
    await u.type(amount, '1.5');
    expect(amount).toHaveValue('1.5');
    expect(plate().items[0]?.qty).toBe(1.5);
    expect(within(banana).getByText('= 177 g')).toBeInTheDocument();
    await u.clear(amount);
    await u.type(amount, '40');
    expect(within(banana).getByText('Up to 3000 g at a time.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add 1 to Lunch' })).toBeDisabled();
  });

  it('switching unit keeps about the same amount', async () => {
    plate().add({ foodId: t.foodId('Banana'), unitName: 'grams', qty: 236 });
    const u = userEvent.setup();
    t.renderAt(PLATE);
    const banana = await screen.findByRole('group', { name: 'Banana' });
    await u.click(within(banana).getByRole('radio', { name: '1 medium' }));
    expect(within(banana).getByLabelText('Amount in 1 medium')).toHaveValue('2');
  });

  it('unverified foods show ≈, and cooking-guide dishes say they are an estimate', async () => {
    plate().addMany([
      { foodId: t.foodId('Cooking oil'), unitName: '1 tsp', qty: 2.5, dish: 'Carrot fry' },
    ]);
    t.renderAt(PLATE);
    const oil = await screen.findByRole('group', { name: 'Cooking oil' });
    expect(within(oil).getByText(/^≈ \d+ kcal$/)).toBeInTheDocument();
    expect(screen.getByText(/Estimate from the cooking guide/)).toBeInTheDocument();
  });

  it('an empty plate says so', async () => {
    t.renderAt(PLATE);
    expect(await screen.findByText('Your plate is empty.')).toBeInTheDocument();
  });
});

describe('Add food: picking onto the plate', () => {
  const ADD = ['/food?date=2026-12-21', '/food/add?date=2026-12-21&meal=lunch'];

  it('+ puts a food on the plate; the bar counts items and opens the plate', async () => {
    const u = userEvent.setup();
    const router = t.renderAt(ADD);
    const search = await screen.findByRole('searchbox', { name: 'Search foods' });
    await u.type(search, 'banana');
    await u.click(await screen.findByRole('button', { name: 'Add Banana to plate' }));
    await u.click(screen.getByRole('button', { name: 'Add another Banana (1 on plate)' }));
    expect(screen.getByText('1 item · ≈ 210 kcal')).toBeInTheDocument();
    await u.clear(search);
    await u.type(search, 'carrot');
    await u.click(await screen.findByRole('button', { name: 'Add Carrot, raw to plate' }));
    expect(screen.getByText('2 items · ≈ 235 kcal')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Review plate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food/plate'));
  });

  it('a plate left over from another day or meal is not carried into this one', async () => {
    plate().start('2026-12-20|dinner');
    plate().add({ foodId: t.foodId('Banana'), unitName: '1 medium', qty: 1 });
    t.renderAt(ADD);
    expect(await screen.findByRole('searchbox', { name: 'Search foods' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review plate' })).toBeNull();
    expect(plate().items).toEqual([]);
  });

  it('going back with foods on the plate asks first; Cancel keeps them', async () => {
    plate().start('2026-12-21|lunch');
    plate().add({ foodId: t.foodId('Banana'), unitName: '1 medium', qty: 1 });
    const u = userEvent.setup();
    const router = t.renderAt(ADD);
    await u.click(await screen.findByRole('button', { name: 'Back' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Discard plate?');
    await u.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(router.state.location.pathname).toBe('/food/add');
    expect(plate().items).toHaveLength(1);
    await u.click(screen.getByRole('button', { name: 'Back' }));
    await u.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/food'));
    expect(plate().items).toEqual([]);
  });
});

describe('Portion: add to plate', () => {
  const at = (name: string) => [
    '/food/add?date=2026-12-21&meal=lunch',
    {
      pathname: `/food/portion/${t.foodId(name)}`,
      search: '?date=2026-12-21&meal=lunch',
      state: { fromAdd: true },
    },
  ];

  it('with an empty plate offers both: add to the meal, or to the plate', async () => {
    t.renderAt(at('Banana'));
    expect(await screen.findByRole('button', { name: 'Add to Lunch' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to plate' })).toBeInTheDocument();
  });

  it('with foods on the plate, only Add to plate: it adds this amount and logs nothing', async () => {
    plate().start('2026-12-21|lunch');
    plate().add({ foodId: t.foodId('Apple'), unitName: '1 medium', qty: 1 });
    const u = userEvent.setup();
    const router = t.renderAt(at('Banana'));
    await u.click(await screen.findByRole('button', { name: 'More' }));
    expect(screen.queryByRole('button', { name: 'Add to Lunch' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Add to plate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food/add'));
    expect(plate().items.at(-1)).toMatchObject({
      foodId: t.foodId('Banana'),
      unitName: 'grams', // Portion starts per-100 g foods in grams: 118 g serving + 10
      qty: 128,
    });
    expect(await foodLogFor(t.db(), TODAY)).toHaveLength(0);
  });
});
