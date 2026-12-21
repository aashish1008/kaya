export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Round to the nearest multiple of `step` (half away from zero), free of float noise. */
export function roundTo(value: number, step: number): number {
  if (step <= 0) return value;
  const n = Math.round(Math.abs(value) / step) * step * Math.sign(value);
  return Number(n.toFixed(6));
}

export const round5 = (value: number): number => roundTo(value, 5);
export const round10 = (value: number): number => roundTo(value, 10);

/** Round a load to the nearest available plate/stack increment. */
export function roundToIncrement(weightKg: number, incrementKg: number): number {
  return roundTo(weightKg, incrementKg);
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
