import '../components/screen.css';

/**
 * Shown when IndexedDB will not open at all (RELIABILITY §4): nothing can be read or saved, so
 * instead of every screen failing, say what usually causes it and how to recover.
 */
export function StorageError({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="sub__body storage-error">
      <h1 className="sub__title">Kaya can&apos;t open its storage</h1>
      <p className="error-box__text">Nothing was deleted. This usually happens when:</p>
      <ul className="error-box__text">
        <li>Safari is in Private Browsing (Kaya needs normal storage), or</li>
        <li>the iPhone is almost full (free some space in Settings → General → iPhone Storage).</li>
      </ul>
      <p className="error-box__text">
        Close Kaya fully and open it again. If your data is gone after iOS cleared storage, set up
        again and restore your latest backup from Files in Settings → Import data.
      </p>
      <button type="button" className="btn-lg btn-lg--primary" onClick={onRetry}>
        Try again
      </button>
    </main>
  );
}
