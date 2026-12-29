import { localDate as d } from '../../domain/localDate';
import { rangeWords, summaryText } from './progressText';

const today = d('2026-12-29');

describe('range words', () => {
  it('a preset range that the data fills uses the range name', () => {
    expect(
      rangeWords({
        period: '3m',
        from: d('2026-09-30'),
        to: today,
        today,
        first: d('2026-10-01'),
        last: today,
      }),
    ).toBe('in the last 3 months');
  });

  it('data that starts later says since the first reading, with the year when it differs', () => {
    expect(
      rangeWords({
        period: '1y',
        from: d('2025-12-30'),
        to: today,
        today,
        first: d('2026-09-28'),
        last: today,
      }),
    ).toBe('since 28/09');
    expect(
      rangeWords({
        period: 'all',
        from: null,
        to: today,
        today,
        first: d('2025-11-03'),
        last: today,
      }),
    ).toBe('since 03/11/2025');
  });

  it('a range that ends before today names both ends of the readings', () => {
    expect(
      rangeWords({
        period: 'custom',
        from: d('2026-06-01'),
        to: d('2026-08-31'),
        today,
        first: d('2026-06-15'),
        last: d('2026-08-30'),
      }),
    ).toBe('between 15/06 and 30/08');
  });
});

describe('summary text', () => {
  it('weight: change and a weekly rate, but never "0.0 kg a week"', () => {
    expect(
      summaryText({ metric: 'weight', a: 110, b: 108, perWeek: -0.25, words: 'since 28/09' }),
    ).toEqual({
      text: 'Down 2.0 kg since 28/09 · about 0.3 kg a week',
      good: true,
    });
    expect(
      summaryText({ metric: 'weight', a: 110, b: 109.4, perWeek: -0.04, words: 'in the last year' })
        .text,
    ).toBe('Down 0.6 kg in the last year · under 0.1 kg a week');
    expect(
      summaryText({
        metric: 'weight',
        a: 110,
        b: 110.02,
        perWeek: 0.01,
        words: 'in the last month',
      }),
    ).toEqual({ text: 'No change in the last month', good: false });
  });

  it('body fat: whole percentage points from the rounded values, always an estimate', () => {
    expect(
      summaryText({ metric: 'bodyfat', a: 24.4, b: 23.6, perWeek: null, words: 'since 14/12' })
        .text,
    ).toBe('No change since 14/12 (estimate)');
    expect(
      summaryText({ metric: 'bodyfat', a: 25.6, b: 23.4, perWeek: null, words: 'since 14/12' })
        .text,
    ).toBe('Down 3 percentage points since 14/12 (estimate)');
  });

  it('strength: whole kg, first workout against the latest', () => {
    expect(
      summaryText({ metric: 'strength', a: 60.2, b: 64.9, perWeek: 0.5, words: 'since 01/12' }),
    ).toEqual({
      text: 'Up 5 kg since 01/12 (estimated 1-rep max, first vs latest workout)',
      good: true,
    });
  });

  it('waist: change only', () => {
    expect(
      summaryText({ metric: 'waist', a: 104, b: 102, perWeek: -0.2, words: 'since 26/10' }).text,
    ).toBe('Down 2.0 cm since 26/10');
  });
});
