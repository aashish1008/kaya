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
      { role: 'veg', veg: 'Beans', grams: 45 },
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
  });
});
