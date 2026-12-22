import { useEffect } from 'react';
import { UNDO_MS } from '../db/repos/base';
import { useToastStore } from '../stores/toastStore';
import './toast.css';

/** Shows the current toast for 5 s (RELIABILITY: undo window), with Undo when offered. */
export function Toast() {
  const toast = useToastStore((s) => s.toast);
  const clear = useToastStore((s) => s.clear);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clear(toast.id), UNDO_MS);
    return () => clearTimeout(t);
  }, [toast, clear]);
  return (
    <div className="toast-slot" aria-live="polite">
      {toast ? (
        <div className="toast">
          <span className="toast__text">{toast.text}</span>
          {toast.undo ? (
            <button
              type="button"
              className="toast__undo"
              onClick={() => {
                const undo = toast.undo;
                clear(toast.id);
                void undo?.();
              }}
            >
              Undo
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
