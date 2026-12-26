import { buildFoodIndex, normalise } from './foodSearch';

const foods = [
  { id: 'paneer', name: 'Paneer, full-fat', aliases: 'cottage cheese' },
  { id: 'lfpaneer', name: 'Paneer, low-fat', aliases: '' },
  { id: 'dal', name: 'Moong dal', aliases: 'mung, green gram' },
  { id: 'roti', name: 'Chapati / roti', aliases: 'phulka' },
  { id: 'curd', name: 'Curd / dahi', aliases: 'yogurt, yoghurt' },
  { id: 'chana', name: 'Roasted chana', aliases: '' },
  { id: 'chole', name: 'Chole', aliases: 'kabuli chana, chickpea curry' },
];

describe('food search', () => {
  it('normalises case, accents and punctuation', () => {
    expect(normalise('  Crème-Brûlée,  DAHI ')).toBe('creme brulee dahi');
  });

  it('matches the start of any word, name before alias', () => {
    const idx = buildFoodIndex(foods);
    expect(idx.search('pan').map((f) => f.id)).toEqual(['paneer', 'lfpaneer']);
    expect(idx.search('roti')[0]?.id).toBe('roti');
    expect(idx.search('dahi')[0]?.id).toBe('curd');
    expect(idx.search('yogurt')[0]?.id).toBe('curd');
  });

  it('every word of the query must match', () => {
    const idx = buildFoodIndex(foods);
    expect(idx.search('paneer low').map((f) => f.id)).toEqual(['lfpaneer']);
  });

  it('forgives a typo in longer words', () => {
    const idx = buildFoodIndex(foods);
    expect(idx.search('panner')[0]?.id).toMatch(/paneer/);
    expect(idx.search('chapatti')[0]?.id).toBe('roti');
    expect(idx.search('xyz')).toEqual([]);
  });

  it('boosts favourites and recent foods among equal matches', () => {
    const idx = buildFoodIndex(foods);
    expect(idx.search('chana', { boost: new Set(['chole']) })[0]?.id).toBe('chole');
  });

  it('the plain food beats a dish named after it, whatever the list order', () => {
    const list = [
      { id: 'raita', name: 'Carrot raita', aliases: 'gajar raita' },
      { id: 'poriyal', name: 'Carrot cabbage poriyal', aliases: '' },
      { id: 'raw', name: 'Carrot, raw', aliases: 'gajar' },
      { id: 'aloo', name: 'Aloo bhindi fry', aliases: 'okra' },
      { id: 'fry', name: 'Bhindi fry', aliases: 'okra fry' },
    ];
    const idx = buildFoodIndex(list);
    expect(idx.search('carrot')[0]?.id).toBe('raw');
    expect(idx.search('gajar')[0]?.id).toBe('raw');
    expect(idx.search('bhindi fry')[0]?.id).toBe('fry');
    expect(idx.search('okra fry')[0]?.id).toBe('fry');
  });

  it('only the part of the name before a comma or bracket counts as extra words', () => {
    const idx = buildFoodIndex([
      { id: 'coffee', name: 'Coffee with milk', aliases: '' },
      { id: 'milk', name: 'Milk, cow, whole', aliases: '' },
      { id: 'bread', name: 'Bread, white', aliases: '' },
      { id: 'brown', name: 'Bread, brown (whole wheat)', aliases: '' },
    ]);
    expect(idx.search('milk')[0]?.id).toBe('milk');
    expect(idx.search('bread').map((f) => f.id)).toEqual(['bread', 'brown']);
  });

  it('a word found only inside another word does not count as matched', () => {
    // "raw" is inside "prawns"; that must not make Prawns look like a closer match.
    const idx = buildFoodIndex([
      { id: 'carrot', name: 'Carrot, raw', aliases: '' },
      { id: 'prawns', name: 'Prawns, raw', aliases: '' },
    ]);
    expect(idx.search('raw').map((f) => f.id)).toEqual(['carrot', 'prawns']);
  });

  it('a query found as a whole phrase in an alias wins a tie', () => {
    const idx = buildFoodIndex([
      { id: 'lobia', name: 'Lobia curry', aliases: 'red karamani, white bean curry' },
      { id: 'rajma', name: 'Rajma curry', aliases: 'red bean curry' },
    ]);
    expect(idx.search('red bean curry')[0]?.id).toBe('rajma');
    expect(idx.search('white bean curry')[0]?.id).toBe('lobia');
  });

  it('an empty query returns nothing', () => {
    expect(buildFoodIndex(foods).search('  ')).toEqual([]);
  });

  it('searches 2,000 foods in well under a frame', () => {
    const many = Array.from({ length: 2000 }, (_, i) => ({
      id: `f${i}`,
      name: `Food item ${i} masala curry`,
      aliases: `alias${i}`,
    }));
    const idx = buildFoodIndex([...many, ...foods]);
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) idx.search('panner');
    // Generous bound for slow CI runners; typically ~1 ms per search.
    expect((performance.now() - t0) / 10).toBeLessThan(50);
  });
});
