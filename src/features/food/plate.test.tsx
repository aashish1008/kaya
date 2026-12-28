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
    expect(screen.getByText(/2 items · 130 kcal/)).toBeInTheDocument(); // 105 + 25
    await u.click(within(banana).getByRole('button', { name: 'More' }));
    expect(within(banana).getByLabelText('Amount in 1 medium')).toHaveValue('2');
    await u.click(screen.getByRole('button', { name: 'Remove Carrot, raw' }));
    expect(screen.queryByRole('group', { name: 'Carrot, raw' })).toBeNull();
    expect(screen.getByText(/1 item · 210 kcal/)).toBeInTheDocument();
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
    await u.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await foodLogFor(t.db(), TODAY)).toHaveLength(0));
  });

  it('an empty plate says so', async () => {
    t.renderAt(PLATE);
    expect(await screen.findByText('Your plate is empty.')).toBeInTheDocument();
  });
});
