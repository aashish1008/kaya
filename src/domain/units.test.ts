import {
  cmToFeetInches,
  feetInchesToCm,
  fromCm,
  fromKg,
  toCm,
  toKg,
  toLoadKg,
  validInches,
} from './units';

describe('units (input only; storage stays metric)', () => {
  it('inches ↔ cm', () => {
    expect(toCm(36.2, 'in')).toBe(91.9);
    expect(toCm(92, 'cm')).toBe(92);
    expect(fromCm(92, 'in')).toBe(36.2);
    expect(toCm(69, 'in')).toBe(175.3);
  });

  it('pounds ↔ kg', () => {
    expect(toKg(176.4, 'lb')).toBe(80);
    expect(fromKg(80, 'lb')).toBe(176.4);
    expect(toKg(80, 'kg')).toBe(80);
    expect(toLoadKg(45, 'lb')).toBe(20.41);
  });
});

describe('height in feet and inches (input only)', () => {
  it('5 ft 9 in → 175.3 cm, and back', () => {
    expect(feetInchesToCm(5, 9)).toBe(175.3);
    expect(cmToFeetInches(175.3)).toEqual({ feet: 5, inches: 9 });
  });
  it('rounds inches to 0.5 and carries 12 in into a foot', () => {
    expect(cmToFeetInches(182.88)).toEqual({ feet: 6, inches: 0 });
    expect(cmToFeetInches(152.4 + 2.54 * 11.9)).toEqual({ feet: 6, inches: 0 });
    expect(cmToFeetInches(160)).toEqual({ feet: 5, inches: 3 });
  });
  it('missing inches count as 0', () => {
    expect(feetInchesToCm(6, null)).toBe(182.9);
  });
});

describe('height inches are checked', () => {
  it('accepts 0 to under 12 inches; rejects 12 or more and negatives', () => {
    expect(validInches(0)).toBe(true);
    expect(validInches(11.5)).toBe(true);
    expect(validInches(null)).toBe(true);
    expect(validInches(12)).toBe(false);
    expect(validInches(14)).toBe(false);
    expect(validInches(-1)).toBe(false);
  });
});
