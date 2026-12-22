import { parseNumber } from './number';

describe('parseNumber', () => {
  it.each([
    ['80', 80],
    ['80.5', 80.5],
    ['80,5', 80.5],
    [' 92 ', 92],
    ['', null],
    ['80.', null],
    ['1e3', null],
    ['0x10', null],
    ['abc', null],
  ])('%j → %j', (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });
});
