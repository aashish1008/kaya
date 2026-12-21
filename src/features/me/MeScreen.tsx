import { Placeholder } from '../../components/Placeholder';
import { ScreenHeader } from '../../components/ScreenHeader';
import { usePwaStore } from '../../stores/pwaStore';

const STORAGE_LABEL = {
  unknown: 'Checking…',
  persisted: 'Persistent (iOS will not clear it automatically)',
  'best-effort': 'Best effort (may be cleared if the phone is low on space)',
  unsupported: 'Not supported by this browser',
} as const;

export function MeScreen() {
  const storage = usePwaStore((s) => s.storagePersistence);
  return (
    <>
      <ScreenHeader title="Goals" />
      <Placeholder>Targets, goals, level and settings will appear here.</Placeholder>
      <p className="me-storage" aria-live="polite">
        Storage: {STORAGE_LABEL[storage]}
      </p>
    </>
  );
}
