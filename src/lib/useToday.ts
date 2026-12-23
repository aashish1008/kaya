import { useEffect, useState } from 'react';
import type { LocalDate } from '../domain/localDate';
import { msUntilNextLocalMidnight, nowMs, timeZone, today } from './clock';

/**
 * Today's local date that stays right while the app is open (RELIABILITY §1): it re-reads the
 * clock when the app comes back to the foreground and on a timer at local midnight. Screens
 * that show "today" use this instead of calling `today()` once.
 */
export function useToday(): LocalDate {
  const [day, setDay] = useState<LocalDate>(() => today());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      setDay(today());
      clearTimeout(timer);
      // One second past midnight, so the new day has certainly begun.
      timer = setTimeout(refresh, msUntilNextLocalMidnight(nowMs(), timeZone()) + 1000);
    };
    const onVisible = () => {
      if (document.visibilityState !== 'hidden') refresh();
    };
    refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, []);
  return day;
}
