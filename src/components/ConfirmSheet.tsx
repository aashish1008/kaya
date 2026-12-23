import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ErrorBoundary } from './ErrorBoundary';
import '../pwa/pwa.css';
import './screen.css';

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  /** Destructive actions use the quiet style, so Cancel stays the safe default. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Extra content between the message and the buttons (e.g. a name field). */
  children?: ReactNode;
  confirmDisabled?: boolean;
  /** For sheets whose choices save on their own (one button: the confirm label). */
  hideCancel?: boolean;
};

/** A small modal bottom sheet asking to confirm one action (Cancel / confirm). */
function ConfirmSheetBody({
  title,
  message,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
  children,
  confirmDisabled = false,
  hideCancel = false,
}: Props) {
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
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return createPortal(
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}t`}
        aria-describedby={`${id}d`}
      >
        <h2 id={`${id}t`} className="sheet__title" ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <p id={`${id}d`} className="confirm__text">
          {message}
        </p>
        {children}
        <div className="bottom-actions__row">
          {hideCancel ? null : (
            <button type="button" className="btn-lg btn-lg--secondary" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className={`btn-lg ${destructive ? 'btn-lg--secondary btn-lg--danger' : 'btn-lg--primary'}`}
            onClick={onConfirm}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

/** A small modal bottom sheet asking to confirm one action; a crash inside stays in the sheet. */
export function ConfirmSheet(props: Props) {
  return (
    <ErrorBoundary area={props.title} onClose={props.onCancel}>
      <ConfirmSheetBody {...props} />
    </ErrorBoundary>
  );
}
