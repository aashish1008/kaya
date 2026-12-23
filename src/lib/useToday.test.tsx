import { act, renderHook } from '@testing-library/react';
import { fixedClock, resetClock, setClock } from './clock';
import { useToday } from './useToday';

afterEach(() => {
  resetClock();
  vi.useRealTimers();
});

describe('useToday (RELIABILITY §1 midnight rollover)', () => {
  it('updates when the app comes back to the foreground on a new day', () => {
    setClock(fixedClock('2026-12-21T23:50', 'Asia/Kolkata'));
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe('2026-12-21');
    setClock(fixedClock('2026-12-22T07:00', 'Asia/Kolkata'));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe('2026-12-22');
  });

  it('updates at local midnight while the app stays open', () => {
    vi.useFakeTimers();
    setClock(fixedClock('2026-12-31T23:59:30', 'Asia/Kolkata'));
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe('2026-12-31');
    setClock(fixedClock('2027-01-01T00:00:01', 'Asia/Kolkata'));
    act(() => {
      vi.advanceTimersByTime(32_000);
    });
    expect(result.current).toBe('2027-01-01');
  });
});
