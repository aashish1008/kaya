/** Rest timer computed from a stored end time, never a running counter (PWA_EDITION.md). */
export type RestTimer = { sessionId: string; exerciseId: string; endsAt: number; totalSec: number };

export function startRest(
  sessionId: string,
  exerciseId: string,
  totalSec: number,
  nowMs: number,
): RestTimer {
  return { sessionId, exerciseId, endsAt: nowMs + totalSec * 1000, totalSec };
}

/** Whole seconds left (0 when finished); correct after the app was backgrounded. */
export function secondsLeft(timer: RestTimer, nowMs: number): number {
  return Math.max(0, Math.ceil((timer.endsAt - nowMs) / 1000));
}

/** ±15 s; never below "now" and never above 10 minutes from now. */
export function adjustRest(timer: RestTimer, deltaSec: number, nowMs: number): RestTimer {
  const endsAt = Math.min(nowMs + 600_000, Math.max(nowMs, timer.endsAt + deltaSec * 1000));
  return { ...timer, endsAt, totalSec: Math.max(0, timer.totalSec + deltaSec) };
}

/** 84 → "1:24" */
export function formatMinSec(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Elapsed workout time "18:42" or "1:02:05". */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
