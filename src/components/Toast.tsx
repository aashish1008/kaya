import { useEffect, useState } from 'react';
import { useDb } from '../db/DbContext';
import { logDiagnostic } from '../db/repos/meta';
import { UNDO_MS } from '../db/repos/base';
import { useToastStore } from '../stores/toastStore';
import './toast.css';

/** Shows the current toast for 5 s (RELIABILITY: undo window), with Undo when offered. */
export function Toast() {
  const toast = useToastStore((s) => s.toast);
  const clear = useToastStore((s) => s.clear);
  const db = useDb();
  // Paused while touched or focused, so Undo stays reachable (WCAG 2.2.1).
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || held) return;
    const t = setTimeout(() => clear(toast.id), UNDO_MS);
    return () => clearTimeout(t);
  }, [toast, clear, held]);
  return (
    <div className="toast-slot" aria-live="polite">
      {toast ? (
        <div
          className="toast"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <span className="toast__text">{toast.text}</span>
          {toast.undo ? (
            <button
              type="button"
              className="toast__undo"
              onClick={() => {
                const undo = toast.undo;
                clear(toast.id);
                setHeld(false);
                undo?.().catch((e: unknown) => void logDiagnostic(db, e, { screen: 'toast_undo' }));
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
