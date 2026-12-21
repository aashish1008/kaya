import { nowMs, today } from '../../lib/clock';
import type { KayaDB } from '../db';
import { setMeta } from '../repos/meta';
import { exportCsvs } from './csv';
import { exportAll, exportToJson } from './exportImport';
import { exportPhotosZip } from './photos';

export type BackupFiles = { json: File; csv: File[]; photos: File | null };

/** Build the backup files (PWA_EDITION.md naming): kaya-YYYY-MM-DD.json, CSVs, photos zip. */
export async function createBackupFiles(db: KayaDB): Promise<BackupFiles> {
  const day = today();
  const [data, csv, zip] = await Promise.all([exportAll(db), exportCsvs(db), exportPhotosZip(db)]);
  const csvFile = (name: string, text: string) =>
    new File([text], `kaya-${name}-${day}.csv`, { type: 'text/csv' });
  return {
    json: new File([exportToJson(data)], `kaya-${day}.json`, { type: 'application/json' }),
    csv: [
      csvFile('weight', csv.weight),
      csvFile('measurements', csv.measurements),
      csvFile('sets', csv.sets),
      csvFile('food', csv.food),
    ],
    photos: zip
      ? new File([zip as Uint8Array<ArrayBuffer>], `kaya-photos-${day}.zip`, {
          type: 'application/zip',
        })
      : null,
  };
}

/** Call after the share sheet completes, so Settings can show "Last backup: …". */
export async function markBackedUp(db: KayaDB): Promise<void> {
  await setMeta(db, 'last_backup_at', nowMs());
}
