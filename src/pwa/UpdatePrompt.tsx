import { useRegisterSW } from 'virtual:pwa-register/react';
import './pwa.css';

/**
 * registerType 'prompt': a new version waits until the user taps Reload,
 * so the app never reloads by itself (e.g. mid-workout).
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="update-banner" role="status">
      <span>New version ready</span>
      <div className="update-banner__actions">
        <button type="button" className="button-text" onClick={() => setNeedRefresh(false)}>
          Later
        </button>
        <button
          type="button"
          className="button-small"
          onClick={() => void updateServiceWorker(true)}
        >
          Reload
        </button>
      </div>
    </div>
  );
}
