import { useEffect } from 'react';

type WakeLockSentinelLike = { release: () => Promise<void>; released?: boolean };
type NavigatorWithWakeLock = Navigator & {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
};

/**
 * Keep the screen on while a workout is open (Screen Wake Lock API), re-requested when the
 * app comes back to the foreground. Silently does nothing where unsupported.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const wakeLock = (globalThis.navigator as NavigatorWithWakeLock | undefined)?.wakeLock;
    if (!wakeLock) return;
    let lock: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        if (document.visibilityState !== 'visible') return;
        lock = await wakeLock.request('screen');
        if (cancelled) void lock.release();
      } catch {
        // Denied (low battery, not visible): the timer still works from its end time.
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && (lock == null || lock.released)) void request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}

let audio: AudioContext | null = null;

/** Call from a tap so iOS allows sound later (audio must be unlocked by a user gesture). */
export function unlockAudio(): void {
  try {
    const Ctx =
      globalThis.AudioContext ??
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

/** A short two-tone beep when rest is over (iOS has no vibration for web apps). */
export function beep(): void {
  const ctx = audio;
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.3, t + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.18);
      osc.stop(t + i * 0.18 + 0.17);
    });
  } catch {
    // Sound is a nicety; the timer still shows 0:00.
  }
}
