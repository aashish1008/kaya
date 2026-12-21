export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * Send files out of the app through the iOS share sheet (Save to Files → iCloud Drive).
 * Falls back to plain downloads where sharing files isn't supported. Must be called from
 * a user tap (iOS requires a gesture).
 */
export async function shareFiles(files: File[], title = 'Kaya backup'): Promise<ShareOutcome> {
  const nav = globalThis.navigator as Navigator | undefined;
  if (nav?.canShare?.({ files }) && nav.share) {
    try {
      await nav.share({ files, title });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Some browsers refuse multiple files: fall through to downloads.
    }
  }
  for (const file of files) download(file);
  return 'downloaded';
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Read a file the user picked (Files app) as text or bytes. */
export async function readPickedFile(
  file: File,
): Promise<{ text: string } | { bytes: Uint8Array }> {
  if (file.name.toLowerCase().endsWith('.zip') || file.type === 'application/zip') {
    return { bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  return { text: await file.text() };
}
