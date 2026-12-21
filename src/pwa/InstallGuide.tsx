import { useState } from 'react';
import { Share, SquarePlus, X } from 'lucide-react';
import { dismissInstallGuide, isInstallGuideDismissed, isStandalone } from './installState';
import './pwa.css';

/** One-time "Add to Home Screen" guide, shown only in a plain browser tab. */
export function InstallGuide() {
  const [open, setOpen] = useState(() => !isStandalone() && !isInstallGuideDismissed());
  if (!open) return null;

  const close = () => {
    dismissInstallGuide();
    setOpen(false);
  };

  return (
    <div className="sheet-backdrop">
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
      >
        <div className="sheet__head">
          <h2 id="install-guide-title" className="sheet__title">
            Install Kaya on your iPhone
          </h2>
          <button type="button" className="icon-button" onClick={close} aria-label="Close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <ol className="install-steps">
          <li>
            <Share size={20} aria-hidden="true" />
            <span>
              In Safari, tap <strong>Share</strong> in the toolbar.
            </span>
          </li>
          <li>
            <SquarePlus size={20} aria-hidden="true" />
            <span>
              Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
            </span>
          </li>
          <li>
            <span className="install-steps__num" aria-hidden="true">
              3
            </span>
            <span>Open Kaya from the Home Screen icon. It runs full screen and offline.</span>
          </li>
        </ol>
        <p className="sheet__note">
          Data kept in a normal Safari tab is more likely to be cleared. The installed app keeps its
          own storage.
        </p>
        <button type="button" className="button-primary" onClick={close}>
          Got it
        </button>
      </section>
    </div>
  );
}
