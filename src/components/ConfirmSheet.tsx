import { useEffect, useRef } from 'react';
import '../pwa/pwa.css';
import './screen.css';

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** A small bottom sheet asking to confirm one action (Cancel / confirm). */
export function ConfirmSheet({ title, message, confirmLabel, onConfirm, onCancel }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 id="confirm-title" className="sheet__title" ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <p className="confirm__text">{message}</p>
        <div className="bottom-actions__row">
          <button type="button" className="btn-lg btn-lg--secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-lg btn-lg--primary" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
