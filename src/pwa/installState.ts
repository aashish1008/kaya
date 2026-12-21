type NavigatorWithStandalone = Navigator & { standalone?: boolean };

/** True when running as an installed Home Screen app (iOS or display-mode standalone). */
export function isStandalone(win: Window = window): boolean {
  const nav = win.navigator as NavigatorWithStandalone;
  if (nav.standalone === true) return true;
  return (
    typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches
  );
}

const DISMISSED_KEY = 'kaya.installGuideDismissed';

/**
 * The guide is shown once. This is a UI preference only, so localStorage is
 * fine here (user data never goes in localStorage — PWA_EDITION.md).
 */
export function isInstallGuideDismissed(
  storage: Storage | undefined = safeLocalStorage(),
): boolean {
  return storage?.getItem(DISMISSED_KEY) === '1';
}

export function dismissInstallGuide(storage: Storage | undefined = safeLocalStorage()): void {
  storage?.setItem(DISMISSED_KEY, '1');
}

function safeLocalStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
