import { usePlateStore } from './plateStore';

const s = () => usePlateStore.getState();

describe('plate store (UI only)', () => {
  beforeEach(() => s().clear());

  it('adds foods; the same food again adds one more instead of a second row', () => {
    s().add({ foodId: 'banana', unitName: '1 medium', qty: 1 });
    s().add({ foodId: 'carrot', unitName: 'grams', qty: 60 });
    s().add({ foodId: 'banana', unitName: '1 medium', qty: 1 });
    expect(s().items.map((i) => [i.foodId, i.qty])).toEqual([
      ['banana', 2],
      ['carrot', 60],
    ]);
    expect(s().has('carrot')).toBe(true);
    expect(s().has('apple')).toBe(false);
  });

  it('dish parts stay separate rows with their dish name', () => {
    s().add({ foodId: 'carrot_cooked', unitName: 'grams', qty: 50 });
    s().addMany([
      { foodId: 'carrot_cooked', unitName: 'grams', qty: 150, dish: 'Carrot fry' },
      { foodId: 'oil', unitName: 'grams', qty: 11.3, dish: 'Carrot fry' },
    ]);
    expect(s().items.map((i) => [i.foodId, i.qty, i.dish])).toEqual([
      ['carrot_cooked', 50, undefined],
      ['carrot_cooked', 150, 'Carrot fry'],
      ['oil', 11.3, 'Carrot fry'],
    ]);
  });

  it('belongs to one day and meal: starting another clears it', () => {
    s().start('2026-12-21|lunch');
    s().add({ foodId: 'banana', unitName: '1 medium', qty: 1 });
    s().start('2026-12-21|lunch');
    expect(s().items).toHaveLength(1);
    s().start('2026-12-22|dinner');
    expect(s().items).toEqual([]);
  });

  it('has() ignores cooking-guide parts', () => {
    s().addMany([{ foodId: 'carrot_cooked', unitName: 'grams', qty: 150, dish: 'Carrot fry' }]);
    expect(s().has('carrot_cooked')).toBe(false);
    expect(s().count('carrot_cooked')).toBe(0);
    s().add({ foodId: 'carrot_cooked', unitName: 'grams', qty: 100 });
    expect(s().count('carrot_cooked')).toBe(1);
  });

  it('changes amount and unit, removes one, and clears', () => {
    s().add({ foodId: 'banana', unitName: '1 medium', qty: 1 });
    const key = s().items[0]!.key;
    s().setQty(key, 3);
    expect(s().items[0]?.qty).toBe(3);
    s().setUnit(key, 'grams', 100);
    expect(s().items[0]).toMatchObject({ unitName: 'grams', qty: 100 });
    s().add({ foodId: 'apple', unitName: 'grams', qty: 100 });
    s().remove(key);
    expect(s().items.map((i) => i.foodId)).toEqual(['apple']);
    s().clear();
    expect(s().items).toEqual([]);
  });
});
