import { useState } from 'react';
import { useNavigate } from 'react-router';
import { createBackupFiles, markBackedUp } from '../../db/backup/backup';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { RESET_CONFIRM_WORD, resetApp } from '../../db/reset';
import { shareFiles } from '../../lib/share';
import '../../components/screen.css';

/**
 * Reset app: deletes everything on this phone and starts setup again. Offers a backup
 * first and needs the word RESET typed, because it cannot be undone without a backup.
 */
export function ResetApp() {
  const db = useDb();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState<'backup' | 'reset' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const backup = async () => {
    setBusy('backup');
    setMessage(null);
    try {
      const files = await createBackupFiles(db);
      const outcome = await shareFiles([
        files.json,
        ...files.csv,
        ...(files.photos ? [files.photos] : []),
      ]);
      if (outcome !== 'cancelled') {
        await markBackedUp(db);
        setMessage('Backup saved. Check it is in Files before you reset.');
      } else {
        setMessage('Backup cancelled.');
      }
    } catch (e) {
      await logDiagnostic(db, e, { screen: 'reset_backup' });
      setMessage('Could not make the backup. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    setBusy('reset');
    try {
      await resetApp(db);
      navigate('/onboarding', { replace: true });
    } catch (e) {
      await logDiagnostic(db, e, { screen: 'reset' });
      setMessage('Could not reset. Close the app and try again.');
      setBusy(null);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="btn-lg btn-lg--secondary reset-open"
        onClick={() => setOpen(true)}
      >
        Reset app
      </button>
    );
  }

  return (
    <section className="list-card reset" aria-labelledby="reset-title">
      <h2 id="reset-title" className="reset__title">
        Reset app
      </h2>
      <p className="reset__text">
        This deletes everything on this phone: your profile, targets, goals, workouts, food log,
        weigh-ins, measurements and photos. Setup starts again from the beginning. It can&apos;t be
        undone unless you have a backup.
      </p>
      <button
        type="button"
        className="btn-lg btn-lg--secondary"
        disabled={busy != null}
        onClick={() => void backup()}
      >
        {busy === 'backup' ? 'Making backup…' : 'Back up first'}
      </button>
      <div className="field">
        <label className="field__label" htmlFor="reset-word">
          Type {RESET_CONFIRM_WORD} to confirm
        </label>
        <input
          id="reset-word"
          className="text-field"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={word}
          onChange={(e) => setWord(e.target.value)}
        />
      </div>
      <div className="bottom-actions__row">
        <button
          type="button"
          className="btn-lg btn-lg--secondary"
          disabled={busy != null}
          onClick={() => {
            setOpen(false);
            setWord('');
            setMessage(null);
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn-lg btn-lg--danger"
          disabled={word.trim() !== RESET_CONFIRM_WORD || busy != null}
          aria-busy={busy === 'reset' || undefined}
          onClick={() => void reset()}
        >
          {busy === 'reset' ? 'Deleting…' : 'Delete everything'}
        </button>
      </div>
      <p className="reset__text" role="status" aria-live="polite">
        {message ?? ''}
      </p>
    </section>
  );
}
