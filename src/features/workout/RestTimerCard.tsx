import { useEffect, useRef, useState } from 'react';
import { nowMs } from '../../lib/clock';
import { beep } from '../../lib/device';
import { adjustRest, formatMinSec, secondsLeft, type RestTimer } from '../../lib/restTimer';

type Props = {
  timer: RestTimer | undefined;
  /** Rest for the current exercise, shown before the first set. */
  defaultSec: number;
  onChange: (timer: RestTimer | null) => void;
};

/** Rest timer from a stored end time: correct after locking the phone; ±15 s; beeps at 0. */
export function RestTimerCard({ timer, defaultSec, onChange }: Props) {
  const [now, setNow] = useState(() => nowMs());
  const beeped = useRef<number | null>(null);

  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setNow(nowMs()), 250);
    return () => clearInterval(id);
  }, [timer]);

  const left = timer ? secondsLeft(timer, now) : defaultSec;
  useEffect(() => {
    if (timer && left === 0 && beeped.current !== timer.endsAt) {
      beeped.current = timer.endsAt;
      beep();
    }
  }, [timer, left]);

  return (
    <section className="rest" aria-label="Rest timer">
      <div>
        <p className="rest__label">
          {timer ? (left === 0 ? 'Rest over' : 'Rest timer') : 'Rest timer'}
        </p>
        <p className="rest__time" role="timer">
          {formatMinSec(left)}
        </p>
        <p className="visually-hidden" role="status">
          {timer && left === 0 ? 'Rest over. Start your next set.' : ''}
        </p>
        {!timer ? <p className="rest__note">Starts when you tick a set</p> : null}
      </div>
      {timer ? (
        <div className="rest__buttons">
          <button
            type="button"
            className="btn-sm rest__btn"
            aria-label="15 seconds less"
            onClick={() => onChange(adjustRest(timer, -15, nowMs()))}
          >
            −15s
          </button>
          <button
            type="button"
            className="btn-sm rest__btn"
            aria-label="15 seconds more"
            onClick={() => onChange(adjustRest(timer, 15, nowMs()))}
          >
            +15s
          </button>
        </div>
      ) : null}
    </section>
  );
}
