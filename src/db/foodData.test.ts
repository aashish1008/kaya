import foodsJson from '../../data/foods.json';
import { buildFoodIndex } from '../domain/foodSearch';
import { atwaterCheck } from '../domain/nutrition';
import { buildSeedRows } from './seed';

const foods = buildSeedRows().foods;
const per100 = (f: (typeof foods)[number]) => {
  const k = f.basis === 'per100g' ? 1 : 100 / (f.serving_g ?? 100);
  return {
    kcal: f.kcal * k,
    protein_g: f.protein_g * k,
    carbs_g: f.carbs_g * k,
    fat_g: f.fat_g * k,
  };
};

describe('food data (foods.json v4)', () => {
  it('has 251 foods with unique names', () => {
    expect(foodsJson.version).toBe(4);
    expect(new Set(foods.map((f) => f.name)).size).toBe(251);
  });

  it('every unverified food except the originals says what to check', () => {
    const missing = foods.filter((f) => !f.verified && !f.check_note).map((f) => f.name);
    // The v1 foods without a note were added before notes were required.
    expect(missing.every((n) => foodsJson.foods.findIndex((f) => f.name === n) < 32)).toBe(true);
  });

  it('recipe estimates (INDB, RECIPE) are never marked verified', () => {
    expect(
      foods.filter((f) => (f.source === 'INDB' || f.source === 'RECIPE') && f.verified),
    ).toEqual([]);
  });

  it('v3: every recipe estimate says what it is made of and what to check', () => {
    for (const f of foods.filter((x) => x.source === 'RECIPE')) {
      expect(f.check_note, f.name).toMatch(/^Recipe estimate/);
    }
  });

  it('v3: what people search for finds the food (user test, 25/12/2026)', () => {
    // Same order as the app (allFoods sorts by name in IndexedDB, which is code-unit order).
    const idx = buildFoodIndex(
      [...foods].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
    );
    const first = (q: string) => idx.search(q)[0]?.name;
    expect(first('red bean curry')).toBe('Rajma curry');
    expect(first('banana milkshake')).toBe('Banana milkshake');
    expect(first('oreo')).toBe('Oreo milkshake');
    expect(first('white bean curry')).toBe('Lobia curry');
    expect(first('karamani curry')).toBe('Lobia curry');
    expect(idx.search('karamani').map((f) => f.name)).toEqual(
      expect.arrayContaining([
        'Lobia',
        'Lobia curry',
        'Karamani sundal (white)',
        'Karamani sundal (red)',
      ]),
    );
    expect(first('aloo rajma')).toBe('Aloo rajma');
    expect(first('pattani')).toBe('Matar curry');
    expect(idx.search('sandwich').length).toBeGreaterThanOrEqual(10);
    expect(idx.search('pizza').length).toBeGreaterThanOrEqual(3);
    expect(idx.search('momo').map((f) => f.name)).toEqual(
      expect.arrayContaining(['Chicken momo', 'Veg momo']),
    );
    expect(first('maggi')).toBe('Instant noodles');
    // v4 (user test, 26/12/2026): vegetables, sides and mixed sabzis.
    expect(first('okra fry')).toBe('Bhindi fry');
    expect(first('okra curry')).toBe('Bhindi masala');
    expect(first('aloo bhindi')).toBe('Aloo bhindi fry');
    expect(first('cauliflower potato')).toBe('Aloo gobi');
    expect(first('cucumber raita')).toBe('Cucumber raita');
    expect(first('kachumber')).toBe('Kachumber salad');
    for (const veg of ['carrot', 'potato', 'onion', 'tomato', 'cucumber', 'cabbage', 'cauliflower'])
      expect(first(veg), veg).toMatch(/, (raw|cooked)$/);
    expect(first('bhindi fry')).toBe('Bhindi fry');
    expect(first('red karamani sundal')).toBe('Karamani sundal (red)');
    expect(first('white karamani sundal')).toBe('Karamani sundal (white)');
    expect(idx.search('carrot').map((f) => f.name)).toEqual(
      expect.arrayContaining(['Carrot, raw', 'Carrot, cooked', 'Carrot raita']),
    );
    // Review: common words must not land on the wrong food.
    expect(first('chips')).toBe('Potato chips (crisps)');
    expect(idx.search('egg roll').map((f) => f.name)).not.toContain('Spring roll');
    expect(idx.search('aloo tikki').map((f) => f.name)).not.toContain('Veg burger');
    expect(idx.search('dal bhat').map((f) => f.name)).not.toContain('Rice, cooked');
  });

  it('v4: every plain vegetable says raw or cooked in its name', () => {
    const veg = foods.filter((f) => f.category === 'vegetable');
    expect(veg.filter((f) => !/, (raw|cooked)$|\), raw$/.test(f.name)).map((f) => f.name)).toEqual(
      [],
    );
    expect(veg.every((f) => f.name.endsWith(f.state === 'raw' ? 'raw' : 'cooked'))).toBe(true);
  });

  it('units are metric, named for people, and plausible', () => {
    for (const f of foods) {
      for (const u of f.units) {
        expect(u.name, f.name).not.toMatch(/\boz\b|\d+ in\b|typical|\d\.\d/);
        expect(u.g, `${f.name}: ${u.name}`).toBeGreaterThan(0);
        expect(u.g, `${f.name}: ${u.name}`).toBeLessThanOrEqual(400);
      }
    }
  });

  it('foods off the 4-4-9 check are verified table values or explain themselves', () => {
    const off = foods.filter((f) => !atwaterCheck(per100(f)).ok);
    expect(off.filter((f) => !f.verified && !f.check_note).map((f) => f.name)).toEqual([]);
  });

  it('"cottage cheese" finds paneer first; raw and cooked chicken from different sources do not pair', () => {
    const idx = buildFoodIndex(foods);
    expect(idx.search('cottage cheese')[0]?.name).toBe('Paneer, full-fat');
    expect(foods.find((f) => f.name === 'Chicken breast, raw')).toBeUndefined();
  });
});
