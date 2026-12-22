/** Accepts "80", "80.5" and "80,5" (also a leading "-"); anything else (e.g. "1e3", "0x10") → null. */
export function parseNumber(text: string): number | null {
  const t = text.trim();
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(',', '.'));
}
