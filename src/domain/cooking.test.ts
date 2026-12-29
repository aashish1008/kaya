import { DEFAULT_OIL_TSP, cookingParts, dishName, partSnapshot } from './cooking';

describe('home-cooked vegetables split into foods and oil', () => {
  it('fry: the vegetable cooked, plus oil for the katoris eaten', () => {
    expect(cookingParts(['Carrot'], 'fry', 150, DEFAULT_OIL_TSP)).toEqual([
      { role: 'veg', veg: 'Carrot', grams: 150 },
      { role: 'oil', grams: 11.3 },
    ]);
  });

  it('curry: vegetables 60 %, tomato 25 %, onion 15 %, then oil', () => {
    expect(cookingParts(['Carrot', 'Beans'], 'curry', 150, 2)).toEqual([
      { role: 'veg', veg: 'Carrot', grams: 45 },
      { role: 'veg', veg: 'Beans', grams: 44 },
      { role: 'tomato', grams: 38 },
      { role: 'onion', grams: 23 },
      { role: 'oil', grams: 9 },
    ]);
  });

  it('raw and boiled share the grams and add no oil', () => {
    const shared = [
      { role: 'veg', veg: 'Cucumber', grams: 50 },
      { role: 'veg', veg: 'Carrot', grams: 50 },
    ];
    expect(cookingParts(['Cucumber', 'Carrot'], 'raw', 100, 2.5)).toEqual(shared);
    expect(cookingParts(['Cucumber', 'Carrot'], 'boiled', 100, 2.5)).toEqual(shared);
  });

  it('oil scales with the amount eaten', () => {
    expect(cookingParts(['Okra'], 'fry', 300, 1).at(-1)).toEqual({ role: 'oil', grams: 9 });
  });

  it('nothing picked or nothing eaten gives no parts', () => {
    expect(cookingParts([], 'fry', 150, 2.5)).toEqual([]);
    expect(cookingParts(['Carrot'], 'fry', 0, 2.5)).toEqual([]);
  });

  it('vegetables, tomato and onion always add up to the dish weight; oil is on top', () => {
    const sum = (ps: ReturnType<typeof cookingParts>) =>
      ps.filter((p) => p.role !== 'oil').reduce((a, p) => a + p.grams, 0);
    expect(sum(cookingParts(['Carrot', 'Beans'], 'curry', 150, 2.5))).toBe(150);
    const seven = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    expect(sum(cookingParts(seven, 'fry', 150, 2.5))).toBe(150);
    expect(cookingParts(['Carrot', 'Beans'], 'curry', 150, 2.5).at(-1)).toEqual({
      role: 'oil',
      grams: 11.3,
    });
  });

  it('½ tsp on half a katori still logs some oil', () => {
    expect(cookingParts(['Okra'], 'fry', 75, 0.5).at(-1)).toEqual({ role: 'oil', grams: 1.1 });
  });

  it('names the dish the way people say it', () => {
    expect(dishName(['Carrot'], 'fry')).toBe('Carrot fry');
    expect(dishName(['Carrot', 'Beans'], 'curry')).toBe('Carrot, beans curry');
    expect(dishName(['Cucumber', 'Carrot'], 'raw')).toBe('Cucumber, carrot salad');
    expect(dishName(['Spinach'], 'boiled')).toBe('Boiled spinach');
  });

  it('the logged name keeps the dish and the food, within 120 characters', () => {
    expect(partSnapshot('Carrot fry', 'Carrot, cooked')).toBe('Carrot fry · Carrot, cooked');
    const long = partSnapshot('x'.repeat(200), 'Carrot, cooked');
    expect(long).toHaveLength(120);
    expect(long.endsWith('… · Carrot, cooked')).toBe(true);
    expect(partSnapshot('Dish', 'y'.repeat(200))).toHaveLength(120);
  });
});
