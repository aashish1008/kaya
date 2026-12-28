import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePlateStore } from '../../stores/plateStore';
import { setupFoodScreens } from './foodTestSetup';

const t = setupFoodScreens();
const COOK = ['/food/add?date=2026-12-21&meal=lunch', '/food/cook?date=2026-12-21&meal=lunch'];
const veg = (name: string) => screen.getByRole('checkbox', { name });
const next = () => screen.getByRole('button', { name: 'Next' });

describe('I cooked vegetables', () => {
  it('carrot fry: one katori with the usual 2½ tsp oil lands on the plate as its parts', async () => {
    const u = userEvent.setup();
    const router = t.renderAt(COOK);
    expect(await screen.findByRole('heading', { name: 'What did you cook?' })).toBeInTheDocument();
    expect(next()).toBeDisabled();
    await u.click(veg('Carrot'));
    await u.click(next());
    await u.click(await screen.findByRole('button', { name: /^Fry/ }));
    expect(await screen.findByLabelText('Katoris')).toHaveValue('1');
    expect(screen.getByText('= 150 g')).toBeInTheDocument();
    await u.click(next());
    expect(await screen.findByRole('radio', { name: '2½ tsp' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await u.click(screen.getByRole('button', { name: 'Add to plate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food/plate'));
    expect(await screen.findByRole('heading', { name: 'Carrot fry' })).toBeInTheDocument();
    const oil = screen.getByRole('group', { name: 'Cooking oil' });
    expect(within(oil).getByLabelText('Amount in 1 tsp')).toHaveValue('2.5');
    const carrot = screen.getByRole('group', { name: 'Carrot, cooked' });
    expect(within(carrot).getByLabelText('Amount in grams')).toHaveValue('150');
  });

  it('a raw salad skips the oil question', async () => {
    const u = userEvent.setup();
    t.renderAt(COOK);
    await u.click(await screen.findByRole('checkbox', { name: 'Cucumber' }));
    await u.click(veg('Carrot'));
    await u.click(next());
    await u.click(await screen.findByRole('button', { name: /^Raw/ }));
    await u.click(await screen.findByRole('button', { name: 'Add to plate' }));
    expect(usePlateStore.getState().items.map((i) => [i.foodId, i.qty, i.dish])).toEqual([
      [t.foodId('Cucumber, raw'), 75, 'Cucumber, carrot salad'],
      [t.foodId('Carrot, raw'), 75, 'Cucumber, carrot salad'],
    ]);
  });

  it('a curry adds tomato and onion; cooking needs a cooked version of every vegetable', async () => {
    const u = userEvent.setup();
    t.renderAt(COOK);
    await u.click(await screen.findByRole('checkbox', { name: 'Okra' }));
    await u.click(veg('Potato'));
    await u.click(next());
    await u.click(await screen.findByRole('button', { name: /^Curry/ }));
    await u.click(next());
    await u.click(await screen.findByRole('button', { name: 'Add to plate' }));
    expect(usePlateStore.getState().items.map((i) => i.foodId)).toEqual([
      t.foodId('Okra, cooked'),
      t.foodId('Potato, cooked'),
      t.foodId('Tomato, raw'),
      t.foodId('Onion, raw'),
      t.foodId('Cooking oil'),
    ]);
  });

  it('cucumber has no cooked version, so only raw is offered', async () => {
    const u = userEvent.setup();
    t.renderAt(COOK);
    await u.click(await screen.findByRole('checkbox', { name: 'Cucumber' }));
    await u.click(next());
    expect(await screen.findByRole('button', { name: /^Raw/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Fry/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Boiled/ })).toBeDisabled();
  });

  it('Add food links to the guide', async () => {
    const u = userEvent.setup();
    const router = t.renderAt('/food/add?date=2026-12-21&meal=lunch');
    await u.click(await screen.findByRole('link', { name: /I cooked vegetables/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food/cook'));
  });
});
