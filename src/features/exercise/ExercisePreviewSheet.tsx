import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { Exercise } from '../../db/schema';
import { muscleLabel } from '../plan/labels';
import { ExerciseHowToView, ExerciseTags } from './ExerciseHowToView';
import '../../pwa/pwa.css';
import '../../components/screen.css';
import './animation.css';

type Props = {
  exercise: Exercise;
  /** "Pick this exercise" or "Remove from picks". */
  actionLabel: string;
  onAction: () => void;
  onClose: () => void;
};

/**
 * Preview an exercise before picking it (v1.2.0): the moving figure and the how-to in a sheet
 * over the list, so the picks already made stay. Modal like ConfirmSheet.
 */
export function ExercisePreviewSheet({ exercise: ex, actionLabel, onAction, onClose }: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    heading.current?.focus();
    return () => {
      root?.removeAttribute('inert');
      before?.focus?.();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const muscles = [ex.primary_muscle, ...ex.secondary_muscles].map(muscleLabel).join(' · ');
  return createPortal(
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section
        className="sheet preview-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}t`}
      >
        <div className="preview-sheet__head">
          <div>
            <p className="sub__eyebrow">{muscles}</p>
            <h2 id={`${id}t`} className="sheet__title" ref={heading} tabIndex={-1}>
              {ex.name}
            </h2>
          </div>
          <button
            type="button"
            className="preview-sheet__close"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="preview-sheet__body">
          <ExerciseTags exercise={ex} />
          <ErrorBoundary area="exercise preview">
            <ExerciseHowToView exercise={ex} />
          </ErrorBoundary>
        </div>
        <div className="bottom-actions__row">
          <button type="button" className="btn-lg btn-lg--primary" onClick={onAction}>
            {actionLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
