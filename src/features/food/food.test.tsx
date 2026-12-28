import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { foodLogFor, logFood, saveMealTemplate } from '../../db/repos/food';
import { completeOnboarding } from '../../db/repos/onboarding';
import { seedDatabase, seedFoodId } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
const TODAY = localDate('2026-12-21');
const YESTERDAY = localDate('2026-12-20');

beforeEach(async () => {
  setClock(fixedClock('2026-12-21T20:00', 'Asia/Kolkata')); // evening → Dinner by default
  db = new KayaDB(`food-${crypto.randomUUID()}`);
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
      equipment: ['machines', 'dumbbells', 'cables'],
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
    goals: { targetWeightKg: null, targetWaistCm: null, strength: null },
  });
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
const food = async (name: string) => (await db.food.get(seedFoodId(name)))!;

describe('Food day', () => {
  it('shows totals against targets, what is left, and the meals in order', async () => {
    await logFood(db, { date: TODAY, meal: 'breakfast', food: await food('Oats'), grams: 40 });
    renderAt('/food');
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument();
    expect(screen.getByText('Mon 21/12/2026')).toBeInTheDocument();
    const totals = screen.getByRole('region', { name: 'Today’s totals' });
    expect(totals).toHaveTextContent(/\/ 2,000 kcal/);
    expect(totals).toHaveTextContent(/left/);
    expect(totals).toHaveTextContent(/Protein/);
    const meals = screen.getAllByRole('region', { name: /^(Breakfast|Lunch|Snack|Dinner)$/ });
    expect(meals.map((m) => m.getAttribute('aria-label'))).toEqual([
      'Breakfast',
      'Lunch',
      'Snack',
      'Dinner',
    ]);
    expect(within(meals[0]!).getByText('Oats')).toBeInTheDocument();
  });

  it('flags a meal under 20 g protein, in a neutral note', async () => {
    await logFood(db, { date: TODAY, meal: 'snack', food: await food('Banana'), grams: 118 });
    renderAt('/food');
    const snack = await screen.findByRole('region', { name: 'Snack' });
    expect(within(snack).getByText(/under 20 g protein/i)).toBeInTheDocument();
  });

  it("copies yesterday's breakfast when today's is empty", async () => {
    await logFood(db, { date: YESTERDAY, meal: 'breakfast', food: await food('Oats'), grams: 40 });
    const u = userEvent.setup();
    renderAt('/food');
    await u.click(await screen.findByRole('button', { name: "Copy yesterday's Breakfast" }));
    await waitFor(async () => expect(await foodLogFor(db, TODAY)).toHaveLength(1));
    expect(await screen.findByText(/Copied to Breakfast/)).toBeInTheDocument();
  });

  it('removes an entry with undo', async () => {
    await logFood(db, { date: TODAY, meal: 'lunch', food: await food('Rice, cooked'), grams: 150 });
    const u = userEvent.setup();
    renderAt('/food');
    await u.click(await screen.findByRole('button', { name: /Rice, cooked/ }));
    const sheet = await screen.findByRole('dialog');
    await u.click(within(sheet).getByRole('button', { name: 'Remove' }));
    await waitFor(async () => expect(await foodLogFor(db, TODAY)).toHaveLength(0));
    await u.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await foodLogFor(db, TODAY)).toHaveLength(1));
  });

  it('saves a logged meal as a saved meal', async () => {
    await logFood(db, {
      date: TODAY,
      meal: 'dinner',
      food: await food('Chicken breast'),
      grams: 150,
    });
    const u = userEvent.setup();
    renderAt('/food');
    const dinner = await screen.findByRole('region', { name: 'Dinner' });
    await u.click(within(dinner).getByRole('button', { name: 'Save Dinner as a meal' }));
    const sheet = await screen.findByRole('dialog');
    await u.type(within(sheet).getByRole('textbox', { name: 'Name' }), 'Chicken dinner');
    await u.click(within(sheet).getByRole('button', { name: 'Save meal' }));
    await waitFor(async () => expect(await db.meal_template.count()).toBe(1));
  });
});

describe('Add food', () => {
  it('search → portion → add: the toast offers Undo', async () => {
    const u = userEvent.setup();
    const router = renderAt('/food');
    await u.click(await screen.findByRole('link', { name: 'Add food' }));
    expect(await screen.findByText('Adding to Dinner')).toBeInTheDocument();
    await u.type(screen.getByRole('searchbox', { name: 'Search foods' }), 'panner');
    await u.click(await screen.findByRole('button', { name: /^Paneer, full-fat/ }));

    expect(await screen.findByRole('heading', { name: 'Paneer, full-fat' })).toBeInTheDocument();
    expect(screen.getByText(/value being checked/)).toBeInTheDocument(); // unverified source
    expect(screen.getByText(/g protein per 100 kcal/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Add to Dinner' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/food'));
    expect(await screen.findByText('Added to Dinner · +305 kcal')).toBeInTheDocument();
    expect((await foodLogFor(db, TODAY))[0]).toMatchObject({ grams: 100, kcal: 305 });
    await u.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await foodLogFor(db, TODAY)).toHaveLength(0));
  });

  it('portion: + and − step the amount, a unit changes grams, and the meal can change', async () => {
    const u = userEvent.setup();
    renderAt(`/food/portion/${seedFoodId('Chapati / roti')}?date=2026-12-21&meal=dinner`);
    expect(await screen.findByRole('heading', { name: 'Chapati / roti' })).toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: /1 roti/ }));
    await u.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByLabelText('Amount in 1 roti')).toHaveValue('2');
    await u.click(screen.getByRole('radio', { name: 'Lunch' }));
    await u.click(screen.getByRole('button', { name: 'Add to Lunch' }));
    await waitFor(async () =>
      expect((await foodLogFor(db, TODAY))[0]).toMatchObject({ meal: 'lunch', grams: 80 }),
    );
  });

  it('Recent and Favourites tabs list foods without typing', async () => {
    await logFood(db, { date: YESTERDAY, meal: 'lunch', food: await food('Moong dal'), grams: 30 });
    await db.food.update(seedFoodId('Whey protein'), { is_favourite: 1 });
    const u = userEvent.setup();
    renderAt('/food/add?date=2026-12-21&meal=dinner');
    expect(await screen.findByRole('button', { name: /^Moong dal/ })).toHaveTextContent(
      /raw weight/,
    );
    await u.click(screen.getByRole('button', { name: 'Favourites' }));
    expect(screen.getByRole('button', { name: 'Favourites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await screen.findByRole('button', { name: /^Whey protein/ })).toBeInTheDocument();
  });

  it('search results say whether a food is raw or cooked', async () => {
    const u = userEvent.setup();
    renderAt('/food/add?date=2026-12-21&meal=lunch');
    await u.type(await screen.findByRole('searchbox', { name: 'Search foods' }), 'carrot');
    expect(await screen.findByRole('button', { name: /^Carrot, raw/ })).toHaveTextContent(
      /raw weight/,
    );
    expect(screen.getByRole('button', { name: /^Carrot, cooked/ })).toHaveTextContent(/cooked/);
    await u.clear(screen.getByRole('searchbox', { name: 'Search foods' }));
    await u.type(screen.getByRole('searchbox', { name: 'Search foods' }), 'aloo gobi');
    expect(await screen.findByRole('button', { name: /^Aloo gobi/ })).toHaveTextContent(/cooked/);
  });

  it('My meals: one tap adds every item', async () => {
    await saveMealTemplate(db, 'Post-workout', [
      { foodId: seedFoodId('Whey protein'), grams: 30 },
      { foodId: seedFoodId('Banana'), grams: 118 },
    ]);
    const u = userEvent.setup();
    renderAt('/food/meals?date=2026-12-21&meal=snack');
    await u.click(await screen.findByRole('button', { name: 'Add Post-workout to Snack' }));
    await waitFor(async () => expect(await foodLogFor(db, TODAY)).toHaveLength(2));
  });

  it('Quick add logs kcal and macros without a food', async () => {
    const u = userEvent.setup();
    renderAt('/food/quick?date=2026-12-21&meal=snack');
    await u.type(await screen.findByRole('textbox', { name: 'Name' }), 'Chai');
    await u.type(screen.getByRole('textbox', { name: /^Calories/ }), '90');
    await u.type(screen.getByRole('textbox', { name: /^Protein/ }), '3');
    await u.click(screen.getByRole('button', { name: 'Add to Snack' }));
    await waitFor(async () =>
      expect((await foodLogFor(db, TODAY))[0]).toMatchObject({
        name_snapshot: 'Chai',
        kcal: 90,
        food_id: null,
      }),
    );
  });
});

describe('Review fixes', () => {
  it('Back goes back in history, so the next add lands on Food with one entry', async () => {
    const u = userEvent.setup();
    const router = renderAt('/food');
    await u.click(await screen.findByRole('link', { name: 'Add food' }));
    await u.type(await screen.findByRole('searchbox', { name: 'Search foods' }), 'paneer');
    await u.click(await screen.findByRole('button', { name: /^Paneer, full-fat/ }));
    await u.click(await screen.findByRole('button', { name: 'Back' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food/add'));
    expect(router.state.historyAction).toBe('POP');
    await u.clear(await screen.findByRole('searchbox', { name: 'Search foods' }));
    await u.type(screen.getByRole('searchbox', { name: 'Search foods' }), 'roti');
    await u.click(await screen.findByRole('button', { name: /^Chapati/ }));
    await u.click(await screen.findByRole('button', { name: /^Add to Dinner/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/food'));
    expect((await foodLogFor(db, TODAY)).map((r) => r.name_snapshot)).toEqual(['Chapati / roti']);
  });

  it('blocks an entry with more calories than one entry can hold', async () => {
    const u = userEvent.setup();
    renderAt(`/food/portion/${seedFoodId('Ghee')}?date=2026-12-21&meal=dinner`);
    const amount = await screen.findByLabelText(/^Amount/);
    await u.clear(amount);
    await u.type(amount, '2000');
    expect(screen.getByText(/too much for one entry/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Add to Dinner/ })).toBeDisabled();
  });

  it('logged foods whose values are being checked show ≈ and "check value"', async () => {
    await logFood(db, {
      date: TODAY,
      meal: 'lunch',
      food: await food('Paneer, full-fat'),
      grams: 100,
    });
    await logFood(db, {
      date: TODAY,
      meal: 'lunch',
      food: await food('Chicken breast'),
      grams: 100,
    });
    renderAt('/food');
    const lunch = await screen.findByRole('region', { name: 'Lunch' });
    expect(within(lunch).getByRole('button', { name: /Paneer/ })).toHaveTextContent(
      /check value.*≈ 305 kcal/,
    );
    expect(within(lunch).getByRole('button', { name: /Chicken breast/ })).not.toHaveTextContent(
      /≈|check value/,
    );
  });

  it('Create food explains values it cannot save, in plain words', async () => {
    const u = userEvent.setup();
    renderAt('/food/custom?date=2026-12-21&meal=dinner');
    await u.type(await screen.findByRole('textbox', { name: 'Name' }), 'Odd bar');
    await u.type(screen.getByRole('textbox', { name: /^Calories/ }), '400');
    await u.type(screen.getByRole('textbox', { name: /^Protein/ }), '120');
    await u.type(screen.getByRole('textbox', { name: /^Carbs/ }), '10');
    await u.type(screen.getByRole('textbox', { name: /^Fat/ }), '5');
    expect(screen.getByText(/can't be more than 100 g in 100 g/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save food' })).toBeDisabled();
  });

  it('a saved meal can be deleted', async () => {
    await saveMealTemplate(db, 'Post-workout', [{ foodId: seedFoodId('Banana'), grams: 118 }]);
    const u = userEvent.setup();
    renderAt('/food/meals?date=2026-12-21&meal=snack');
    await u.click(await screen.findByRole('button', { name: 'Delete Post-workout' }));
    await u.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );
    await waitFor(async () => expect(await db.meal_template.count()).toBe(0));
  });
});

describe('Create food', () => {
  it('checks 4×protein + 4×carbs + 9×fat against the calories and saves an unverified food', async () => {
    const u = userEvent.setup();
    const router = renderAt('/food/custom?date=2026-12-21&meal=dinner');
    await u.type(await screen.findByRole('textbox', { name: 'Name' }), "Mom's rajma curry");
    await u.click(screen.getByRole('radio', { name: 'Per serving' }));
    await u.type(screen.getByRole('textbox', { name: 'Serving name' }), '1 katori');
    await u.type(screen.getByRole('textbox', { name: /^Serving size/ }), '150');
    await u.type(screen.getByRole('textbox', { name: /^Calories/ }), '210');
    await u.type(screen.getByRole('textbox', { name: /^Protein/ }), '9');
    await u.type(screen.getByRole('textbox', { name: /^Carbs/ }), '28');
    await u.type(screen.getByRole('textbox', { name: /^Fat/ }), '7');
    expect(screen.getByText(/= 211 kcal, close to the 210 you entered/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Save food' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/food\/portion\//));
    const saved = (await db.food.toArray()).find((f) => f.name === "Mom's rajma curry");
    expect(saved).toMatchObject({
      source: 'USER',
      verified: 0,
      basis: 'perServing',
      serving_g: 150,
    });
  });
});
