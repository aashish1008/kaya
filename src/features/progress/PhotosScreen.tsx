import { useState } from 'react';
import { Check, Plus, User } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { restore } from '../../db/repos/base';
import { deletePhoto, photos, savePhoto } from '../../db/repos/body';
import { logDiagnostic } from '../../db/repos/meta';
import type { Photo } from '../../db/schema';
import { formatDisplayDate, type LocalDate } from '../../domain/localDate';
import { today } from '../../lib/clock';
import { compressPhoto } from '../../lib/image';
import { useToastStore } from '../../stores/toastStore';
import { PhotoImg } from './photoUrl';
import '../../components/screen.css';
import './progress.css';

const POSES = ['front', 'side', 'back'] as const;
const POSE_LABEL = { front: 'Front', side: 'Side', back: 'Back' } as const;

function Slot({ photo, pose }: { photo: Photo | undefined; pose: Photo['pose'] }) {
  return (
    <span className="photo-slot">
      {photo?.bytes ? (
        <PhotoImg bytes={photo.bytes} alt={`${POSE_LABEL[pose]} photo`} />
      ) : (
        <User size={26} aria-hidden="true" className="photo-slot__icon" />
      )}
      <span className="photo-slot__label">{POSE_LABEL[pose]}</span>
    </span>
  );
}

/** Progress photos (Photos.dc.html): sets by date; pick two to compare. Stored only on the phone. */
export function PhotosScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const show = useToastStore((s) => s.show);
  const t = today();
  const [picked, setPicked] = useState<LocalDate[]>([]);
  const [taking, setTaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<LocalDate | null>(null);
  const list = useLiveQuery(() => photos(db), [db]);
  if (!list) return null;
  const dates = [...new Set(list.map((p) => p.date))].sort().reverse() as LocalDate[];
  const first = dates.at(-1);
  const toggle = (d: LocalDate) =>
    setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d].slice(-2)));

  const take = async (pose: Photo['pose'], file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { bytes, width, height } = await compressPhoto(file);
      // One photo per pose per day: a retake replaces the earlier one.
      const old = list.find((p) => p.date === t && p.pose === pose);
      await savePhoto(db, { date: t, pose, flexed: 0, bytes, width, height });
      if (old) await deletePhoto(db, old.id);
      show(`${POSE_LABEL[pose]} photo saved`);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'photos' });
      show("Couldn't save the photo. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeSet = async (d: LocalDate) => {
    const ids = list.filter((p) => p.date === d).map((p) => p.id);
    try {
      for (const id of ids) await deletePhoto(db, id);
      setPicked((p) => p.filter((x) => x !== d));
      show(`Deleted photos of ${formatDisplayDate(d)}`, async () => {
        for (const id of ids) await restore(db, 'photo', id);
      });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'photos' });
      show("Couldn't delete. Try again.");
    }
  };

  const [a, b] = [...picked].sort();
  return (
    <SubScreen
      historyBack
      backTo="/progress"
      title="Photos"
      eyebrow="Every 2 weeks on Sunday · same light, same spot"
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          disabled={picked.length !== 2}
          onClick={() => navigate(`/progress/compare?a=${a}&b=${b}`)}
        >
          Compare 2 dates
        </button>
      }
    >
      <button
        type="button"
        className="food-add photos-take"
        onClick={() => setTaking(true)}
        disabled={busy}
      >
        <Plus size={16} aria-hidden="true" /> Take photos
      </button>
      {dates.length ? (
        dates.map((d) => {
          const on = picked.includes(d);
          const label = `${formatDisplayDate(d)}${d === first && dates.length > 1 ? ' · start' : ''}`;
          return (
            <section key={d} className={`list-card photo-set${on ? ' photo-set--on' : ''}`}>
              <div className="photo-set__head">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className="photo-set__pick"
                  onClick={() => toggle(d)}
                >
                  <span>{label}</span>
                  <span className="photo-set__state" aria-hidden="true">
                    {on ? (
                      <>
                        <Check size={14} aria-hidden="true" /> Selected
                      </>
                    ) : (
                      'Select'
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="text-btn"
                  aria-label={`Delete photos of ${formatDisplayDate(d)}`}
                  onClick={() => setDeleting(d)}
                >
                  Delete
                </button>
              </div>
              <div className="photo-set__slots">
                {POSES.map((pose) => (
                  <Slot
                    key={pose}
                    pose={pose}
                    photo={list.find((p) => p.date === d && p.pose === pose)}
                  />
                ))}
              </div>
            </section>
          );
        })
      ) : (
        <p className="empty">
          No photos yet. Take front, side and back today, then again in 2–4 weeks to compare.
        </p>
      )}
      <p className="muted-note">Photos stay on this iPhone. They are never uploaded.</p>

      {taking ? (
        <ConfirmSheet
          title="Take today's photos"
          message="Same light, same spot, relaxed. Tap a pose to use the camera or pick from your library."
          confirmLabel="Done"
          onConfirm={() => setTaking(false)}
          onCancel={() => setTaking(false)}
          hideCancel
        >
          <div className="photo-take">
            {POSES.map((pose) => {
              const have = list.some((p) => p.date === t && p.pose === pose);
              return (
                <label key={pose} className="chip photo-take__pose">
                  {have
                    ? `Retake ${POSE_LABEL[pose].toLowerCase()} photo`
                    : `${POSE_LABEL[pose]} photo`}
                  <input
                    type="file"
                    accept="image/*"
                    className="visually-hidden"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = ''; // picking the same file again still counts
                      void take(pose, file);
                    }}
                  />
                </label>
              );
            })}
          </div>
        </ConfirmSheet>
      ) : null}
      {deleting ? (
        <ConfirmSheet
          title={`Delete photos of ${formatDisplayDate(deleting)}?`}
          message="All poses from that day go. You can undo for a few seconds."
          confirmLabel="Delete"
          destructive
          onConfirm={() => {
            const d = deleting;
            setDeleting(null);
            void removeSet(d);
          }}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </SubScreen>
  );
}
