import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Exercise } from '../../db/schema';
import { muscleLabel } from '../plan/labels';

import type { SwapOption } from './swapOptions';

type Props = {
  current: Exercise;
  options: SwapOption[];
  onCancel: () => void;
  onSwap: (exerciseId: string, always: boolean) => void;
  /** Option to pre-select (the Easier / Harder chip that was tapped). */
  initial?: string | undefined;
};

/** Swap exercise sheet (mockup SwapSheet): pick an option, just for today or always. */
export function SwapSheet({ current, options, onCancel, onSwap, initial }: Props) {
  const [picked, setPicked] = useState(initial ?? current.id);
  const [always, setAlways] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  // Modal for VoiceOver: the workout behind is inert, focus returns on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    title.current?.focus();
    return () => {
      root?.removeAttribute('inert');
      before?.focus?.();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const muscles = [current.primary_muscle, ...current.secondary_muscles.slice(0, 1)]
    .map(muscleLabel)
    .join(' · ');

  return createPortal(
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <section className="swap" role="dialog" aria-modal="true" aria-labelledby="swap-title">
        <div className="swap__grabber" aria-hidden="true" />
        <div>
          <h2 id="swap-title" className="swap__title" ref={title} tabIndex={-1}>
            Swap exercise
          </h2>
          <p className="swap__sub">{muscles}</p>
        </div>
        <div role="radiogroup" aria-label="Exercise" className="swap__list">
          {options.map((o) => (
            <button
              key={o.exercise.id}
              type="button"
              role="radio"
              aria-checked={picked === o.exercise.id}
              className={`swap__option${picked === o.exercise.id ? ' swap__option--on' : ''}`}
              onClick={() => setPicked(o.exercise.id)}
            >
              <span className="list-row__main">
                <span className="swap__name">{o.exercise.name}</span>
                <span className="list-row__sub">{o.note}</span>
              </span>
              <span className="swap__radio" aria-hidden="true">
                <span />
              </span>
            </button>
          ))}
        </div>
        <div className="swap__toggles" role="radiogroup" aria-label="How long">
          {[
            { v: false, label: 'Just for today' },
            { v: true, label: 'Always use this in the plan' },
          ].map(({ v, label }) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={always === v}
              className="swap__toggle-row"
              onClick={() => setAlways(v)}
            >
              <span className="list-row__title">{label}</span>
              <span className={`switch${always === v ? ' switch--on' : ''}`} aria-hidden="true">
                <span />
              </span>
            </button>
          ))}
        </div>
        <div className="bottom-actions__row">
          <button type="button" className="btn-lg btn-lg--secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            disabled={picked === current.id}
            onClick={() => onSwap(picked, always)}
          >
            Swap
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
