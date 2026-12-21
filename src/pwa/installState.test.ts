import { dismissInstallGuide, isInstallGuideDismissed, isStandalone } from './installState';

function fakeWindow(opts: { standalone?: boolean; displayModeStandalone?: boolean }): Window {
  return {
    navigator: { standalone: opts.standalone },
    matchMedia: (q: string) => ({
      matches: q.includes('standalone') && !!opts.displayModeStandalone,
    }),
  } as unknown as Window;
}

describe('isStandalone', () => {
  it('is true for iOS Home Screen apps (navigator.standalone)', () => {
    expect(isStandalone(fakeWindow({ standalone: true }))).toBe(true);
  });

  it('is true for display-mode standalone', () => {
    expect(isStandalone(fakeWindow({ displayModeStandalone: true }))).toBe(true);
  });

  it('is false in a normal Safari tab', () => {
    expect(isStandalone(fakeWindow({ standalone: false }))).toBe(false);
  });
});

describe('install guide dismissal', () => {
  it('is remembered', () => {
    expect(isInstallGuideDismissed()).toBe(false);
    dismissInstallGuide();
    expect(isInstallGuideDismissed()).toBe(true);
  });
});
