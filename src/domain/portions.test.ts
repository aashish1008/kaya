import { gramsFor, rawCookedPartner, unitsFor } from './portions';

const paneer = {
  basis: 'per100g' as const,
  serving_name: null,
  serving_g: null,
  units: [
    { name: 'cube', g: 20 },
    { name: 'katori', g: 100 },
  ],
};

describe('portions', () => {
  it('grams always first, then the food units', () => {
    expect(unitsFor(paneer).map((u) => u.name)).toEqual(['grams', 'cube', 'katori']);
  });

  it('adds the food serving when no unit already has its name', () => {
    const roti = {
      basis: 'perServing' as const,
      serving_name: '1 medium',
      serving_g: 40,
      units: [],
    };
    expect(unitsFor(roti)).toEqual([
      { name: 'grams', g: 1 },
      { name: '1 medium', g: 40 },
    ]);
    const curd = {
      ...roti,
      serving_name: '1 katori',
      serving_g: 100,
      units: [{ name: '1 katori', g: 100 }],
    };
    expect(unitsFor(curd).filter((u) => u.name === '1 katori')).toHaveLength(1);
    // Same weight under another name (e.g. "1 large egg" and "1 egg"): offered once.
    const egg = {
      ...roti,
      serving_name: '1 large egg',
      serving_g: 50,
      units: [{ name: '1 egg', g: 50 }],
    };
    expect(unitsFor(egg).map((u) => u.name)).toEqual(['grams', '1 egg']);
  });

  it('turns a quantity of a unit into grams, rounded to 0.1 g', () => {
    expect(gramsFor({ name: 'cube', g: 20 }, 3)).toBe(60);
    expect(gramsFor({ name: 'grams', g: 1 }, 150)).toBe(150);
    expect(gramsFor({ name: 'tsp', g: 5 }, 1.5)).toBe(7.5);
    expect(gramsFor({ name: 'x', g: 33.33 }, 1)).toBe(33.3);
  });

  it('finds the raw or cooked version of the same food', () => {
    const foods = [
      { id: 'r', name: 'Rice', state: 'raw' as const },
      { id: 'rc', name: 'Rice, cooked', state: 'cooked' as const },
      { id: 'm', name: 'Moong dal', state: 'raw' as const },
      { id: 'b', name: 'Basmati rice, cooked', state: 'cooked' as const },
    ];
    expect(rawCookedPartner(foods[0]!, foods)?.id).toBe('rc');
    expect(rawCookedPartner(foods[1]!, foods)?.id).toBe('r');
    expect(rawCookedPartner(foods[2]!, foods)).toBeNull();
  });
});
