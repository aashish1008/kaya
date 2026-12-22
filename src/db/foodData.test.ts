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

describe('food data (foods.json v2)', () => {
  it('has 164 foods with unique names', () => {
    expect(foodsJson.version).toBe(2);
    expect(new Set(foods.map((f) => f.name)).size).toBe(164);
  });

  it('every unverified food except the originals says what to check', () => {
    const missing = foods.filter((f) => !f.verified && !f.check_note).map((f) => f.name);
    // The v1 foods without a note were added before notes were required.
    expect(missing.every((n) => foodsJson.foods.findIndex((f) => f.name === n) < 32)).toBe(true);
  });

  it('recipe estimates (INDB) are never marked verified', () => {
    expect(foods.filter((f) => f.source === 'INDB' && f.verified)).toEqual([]);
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
