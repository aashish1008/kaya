import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDb } from '../db/DbContext';
import { logDiagnostic } from '../db/repos/meta';
import { useBackup } from '../features/me/useBackup';
import '../pwa/pwa.css';
import './screen.css';

type Props = {
  /** What failed, for the message and the diagnostics log (e.g. "Food", "Weigh-in"). */
  area: string;
  /** When this changes (e.g. the route path), the error is cleared and the children retried. */
  resetKey?: string;
  /** For sheets: the fallback shows as a sheet with Close instead of in the page. */
  onClose?: () => void;
  children: ReactNode;
};
type State = { error: Error | null; key: string | undefined };

/**
 * RELIABILITY §4: one failing tab, screen or sheet never takes the whole app down. Shows
 * "Try again" and "Export my data", and records the error in the local diagnostics log.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { key: props.resetKey, error: null } : null;
  }

  override componentDidCatch(_error: Error, info: ErrorInfo): void {
    this.info = info.componentStack ?? null;
  }

  private info: string | null = null;

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <ErrorFallback
        area={this.props.area}
        error={this.state.error}
        stack={this.info}
        onRetry={() => this.setState({ error: null })}
        onClose={this.props.onClose}
      />
    );
  }
}

function ErrorFallback({
  area,
  error,
  stack,
  onRetry,
  onClose,
}: {
  area: string;
  error: Error;
  stack: string | null;
  onRetry: () => void;
  onClose?: (() => void) | undefined;
}) {
  const db = useDb();
  const backup = useBackup('error_export');
  useEffect(() => {
    void logDiagnostic(db, error, { area, componentStack: stack?.slice(0, 2000) ?? null });
  }, [db, error, area, stack]);
  const box = (
    <section className="error-box" role="alert">
      <h2 className="error-box__title">Something went wrong on {area}</h2>
      <p className="error-box__text">
        Your saved data is safe. Try again; if it keeps happening, export your data and send the
        diagnostics from Settings.
      </p>
      <button type="button" className="btn-lg btn-lg--primary" onClick={onRetry}>
        Try again
      </button>
      <button
        type="button"
        className="btn-lg btn-lg--secondary"
        disabled={backup.busy}
        onClick={() => void backup.run()}
      >
        {backup.busy ? 'Making backup…' : 'Export my data'}
      </button>
      {onClose ? (
        <button type="button" className="btn-lg btn-lg--secondary" onClick={onClose}>
          Close
        </button>
      ) : null}
      <p className="error-box__text" aria-live="polite">
        {backup.message ?? ''}
      </p>
    </section>
  );
  if (!onClose) return box;
  return createPortal(
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${area} problem`}>
        {box}
      </div>
    </div>,
    document.body,
  );
}
