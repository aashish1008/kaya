import { fromCm, fromKg, toCm, toKg, toLoadKg } from './units';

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
