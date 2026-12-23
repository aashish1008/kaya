import { useState } from 'react';
import { createBackupFiles, markBackedUp } from '../../db/backup/backup';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { shareFiles } from '../../lib/share';

/**
 * Back up now (PWA_EDITION.md): JSON + CSVs + photos zip to the iOS share sheet → Save to
 * Files. "Last backup" is only updated when the sheet was not cancelled.
 */
export function useBackup(screen: string) {
  const db = useDb();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const files = await createBackupFiles(db);
      const outcome = await shareFiles([
        files.json,
        ...files.csv,
        ...(files.photos ? [files.photos] : []),
      ]);
      if (outcome === 'cancelled') {
        setMessage('Backup cancelled.');
      } else {
        await markBackedUp(db);
        setMessage('Backup saved. Check it is in Files → iCloud Drive → Kaya.');
      }
    } catch (e) {
      await logDiagnostic(db, e, { screen });
      setMessage('Could not make the backup. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, message };
}
