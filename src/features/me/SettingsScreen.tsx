import { isTrainingTime } from '../../domain/trainingTime';
import { TrainingTimeField } from '../../components/TrainingTimeField';
import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChoiceChips } from '../../components/ChoiceChips';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { ListRow, SubScreen } from '../../components/SubScreen';
import { parseImport, restoreBackup, type ParsedImport } from '../../db/backup/exportImport';
import { importPhotosZip } from '../../db/backup/photos';
import { useDb } from '../../db/DbContext';
import { diagnosticsFile } from '../../db/backup/diagnostics';
import { getMeta, listDiagnostics, logDiagnostic } from '../../db/repos/meta';
import {
  getSessionMinutes,
  getUnits,
  SESSION_MINUTES,
  setSessionMinutes,
  setUnits,
} from '../../db/repos/plan';
import { firstSchedule, getProfile, scheduleOn, updateProfile } from '../../db/repos/profile';
import type { Profile } from '../../db/schema';
import { formatDisplayDate, WEEKDAY_KEYS } from '../../domain/localDate';
import { METRIC, type LengthUnit, type WeightUnit } from '../../domain/units';
import { BACKUP_STALE_DAYS, backupLabel, daysSinceBackup } from '../../lib/backupStatus';
import type { WeekPattern } from '../../lib/calendar';
import { localDateOf, nowMs, timeZone } from '../../lib/clock';
import { readPickedFile, shareFiles } from '../../lib/share';
import { usePwaStore } from '../../stores/pwaStore';
import { useToastStore } from '../../stores/toastStore';
import { ResetApp } from './ResetApp';
import { useBackup } from './useBackup';
import './me.css';

const STORAGE_LABEL = {
  unknown: 'Checking…',
  persisted: 'Persistent (iOS will not clear it automatically)',
  'best-effort': 'Best effort (may be cleared if the phone is low on space)',
  unsupported: 'Not supported by this browser',
} as const;
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LEVEL_NAME = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

/** "Mon–Sat", or a list when the training days are not in a row. */
function trainingDays(pattern: WeekPattern | null): string {
  if (!pattern) return '–';
  const order = WEEKDAY_KEYS; // mon … sun
  const on = order.map((k) => pattern.some((e) => e.schedule[k] !== 'rest'));
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (first < 0) return '–';
  const run = on.slice(first, last + 1).every(Boolean);
  return run ? `${names[first]}–${names[last]}` : names.filter((_, i) => on[i]).join(', ');
}

/** Settings (Settings.dc.html): training, reminders, diet and data, storage, reset. */
export function SettingsScreen() {
  const db = useDb();
  const t = useToday();
  const show = useToastStore((s) => s.show);
  const storage = usePwaStore((s) => s.storagePersistence);
  const backup = useBackup('settings_backup');
  const [picked, setPicked] = useState<ParsedImport | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const [profile, first, schedule, units, minutes, lastBackup] = await Promise.all([
      getProfile(db),
      firstSchedule(db),
      scheduleOn(db, t),
      getUnits(db),
      getSessionMinutes(db),
      getMeta<number>(db, 'last_backup_at'),
    ]);
    const errors = (await listDiagnostics(db)).length;
    const program = schedule ? await db.program.get(schedule.program_id) : undefined;
    return { profile, first, schedule, program, units, minutes, lastBackup, errors };
  }, [db, t]);
  if (!data) return null;
  const {
    profile,
    first,
    schedule,
    program,
    units = METRIC,
    minutes = 60,
    lastBackup,
    errors,
  } = data;
  const sendDiagnostics = async () => {
    try {
      await shareFiles([await diagnosticsFile(db)], 'Kaya diagnostics');
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'diagnostics' });
      show("Couldn't make the file. Try again.");
    }
  };

  const update = async (patch: Partial<Profile>) => {
    try {
      await updateProfile(db, patch);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'settings' });
      show("Couldn't save. Try again.");
    }
  };
  const days = daysSinceBackup(lastBackup, nowMs(), timeZone());
  const stale = days == null || days >= BACKUP_STALE_DAYS;
  const jumps = [...new Set([1, 2, 2.5, profile?.db_increment_kg ?? 2.5])].sort((a, b) => a - b);

  const onPick = async (file: File | undefined) => {
    setImportMsg(null);
    if (!file) return;
    try {
      const read = await readPickedFile(file);
      if ('bytes' in read) {
        const r = await importPhotosZip(db, read.bytes);
        setImportMsg(r.ok ? `Restored ${r.value} photos.` : r.reason);
        return;
      }
      const parsed = parseImport(read.text);
      if (!parsed.ok) setImportMsg(parsed.reason);
      else setPicked(parsed.value);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'import' });
      setImportMsg('Could not read that file.');
    }
  };
  const restore = async () => {
    if (!picked) return;
    try {
      await restoreBackup(db, picked);
      setPicked(null);
      setImportMsg('Backup restored.');
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'import' });
      setPicked(null);
      setImportMsg('Could not restore. Nothing was changed.');
    }
  };

  return (
    <SubScreen title="Settings" eyebrow="Kaya" backTo="/me">
      <section className="list-card" aria-label="Training">
        <span className="list-card__title">Training</span>
        <ListRow
          title="Program start"
          sub="Week 1 began"
          value={first ? formatDisplayDate(first.start_date) : '–'}
        />
        <ListRow
          title="Training days"
          value={trainingDays((schedule?.week_pattern as WeekPattern | undefined) ?? null)}
        />
        <ListRow
          title="Week pattern"
          value={program?.id === 'beginner_alt' ? 'Alternating' : (program?.name ?? '–')}
        />
        <ListRow title="Level" value={profile ? LEVEL_NAME[profile.level] : '–'} />
        <p className="me-section__text">
          These are set when you start; changing them would re-date your logged weeks.
        </p>
      </section>

      {profile ? (
        <section className="me-section" aria-label="Training settings">
          <ChoiceChips
            label="Check-in day"
            options={DAY_SHORT.map((label, value) => ({ value, label }))}
            value={profile.checkin_weekday}
            onChange={(v) => void update({ checkin_weekday: v })}
          />
          <ChoiceChips
            label="Dumbbell jump"
            options={jumps.map((v) => ({ value: v, label: `${v} kg` }))}
            value={profile.db_increment_kg}
            onChange={(v) => void update({ db_increment_kg: v })}
          />
          <ChoiceChips
            label="Workout length"
            options={SESSION_MINUTES.map((m) => ({ value: m, label: `${m} min` }))}
            value={minutes}
            onChange={(v) => void setSessionMinutes(db, v)}
          />
          <p className="me-section__text">
            Includes warm-up and rests. Suggested days are fitted to it; days you edited stay as
            they are.
          </p>
        </section>
      ) : null}

      <section className="list-card" aria-label="Reminders">
        <span className="list-card__title">Reminders</span>
        <p className="me-section__text">
          A home-screen web app can&apos;t send notifications, so set these as alarms or reminders
          in the iPhone Clock or Reminders app:
        </p>
        <ListRow
          title="Workout"
          value={
            isTrainingTime(profile?.training_time)
              ? `${profile.training_time} on training days`
              : 'Set your training time below'
          }
        />
        <ListRow title="Morning weigh-in" value="07:00" />
        <ListRow title="Log meals" value="21:00 · log any missing meals" />
      </section>

      {profile ? (
        <section className="me-section" aria-label="Training time">
          <TrainingTimeField
            value={profile.training_time ?? null}
            onChange={(time) => void update({ training_time: time })}
          />
        </section>
      ) : null}

      {profile ? (
        <section className="me-section" aria-label="Diet and units">
          <ChoiceChips
            label="Diet type"
            options={[
              { value: 'veg', label: 'Vegetarian' },
              { value: 'egg', label: 'Eggetarian' },
              { value: 'nonveg', label: 'Non-veg' },
            ]}
            value={profile.diet_type}
            onChange={(v) => void update({ diet_type: v as Profile['diet_type'] })}
          />
          <p className="me-section__text">
            Type measurements in the unit you like. Kaya always stores and shows them in cm and kg.
          </p>
          <ChoiceChips
            label="Body measurements"
            options={[
              { value: 'cm', label: 'cm' },
              { value: 'in', label: 'inches' },
            ]}
            value={units.length}
            onChange={(v) => void setUnits(db, { ...units, length: v as LengthUnit })}
          />
          <ChoiceChips
            label="Weights"
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lb', label: 'lb' },
            ]}
            value={units.weight}
            onChange={(v) => void setUnits(db, { ...units, weight: v as WeightUnit })}
          />
        </section>
      ) : null}

      <section className="list-card" aria-label="Data">
        <span className="list-card__title">Data</span>
        <p className={stale ? 'me-backup tone-warn' : 'me-backup'}>{backupLabel(days)}</p>
        <p className="me-section__text">
          Back up saves JSON, CSV and a photos zip: choose Save to Files → iCloud Drive → Kaya.
        </p>
        <button
          type="button"
          className="btn-lg btn-lg--secondary"
          disabled={backup.busy}
          onClick={() => void backup.run()}
        >
          {backup.busy ? 'Making backup…' : 'Back up now'}
        </button>
        <label className="btn-lg btn-lg--secondary me-import">
          Import data
          <input
            type="file"
            accept=".json,.zip,application/json,application/zip"
            className="visually-hidden"
            onChange={(e) => {
              void onPick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <p className="me-section__text" role="status" aria-live="polite">
          {importMsg ?? backup.message ?? ''}
        </p>
      </section>

      <section className="list-card" aria-label="Diagnostics">
        <span className="list-card__title">Diagnostics</span>
        <p className="me-section__text">
          {errors === 0
            ? 'No errors logged on this phone.'
            : `${errors} ${errors === 1 ? 'error' : 'errors'} logged on this phone`}
        </p>
        <p className="me-section__text">
          Only error messages, the screen they happened on, and app and browser versions. Nothing is
          sent unless you share the file.
        </p>
        <button
          type="button"
          className="btn-lg btn-lg--secondary"
          onClick={() => void sendDiagnostics()}
        >
          Send diagnostics
        </button>
      </section>

      <section className="me-section" aria-labelledby="reset-heading">
        <h2 id="reset-heading" className="me-section__title">
          Start over
        </h2>
        <ResetApp />
      </section>

      <p className="me-storage">Storage: {STORAGE_LABEL[storage]}</p>
      <p className="me-section__text">
        General fitness information, not medical advice. Check with a doctor if you have a health
        condition.
      </p>
      <p className="me-section__text">Kaya {__APP_VERSION__}</p>

      {picked ? (
        <ConfirmSheet
          title="Restore this backup?"
          message={`This replaces everything on this phone with the backup from ${formatDisplayDate(
            localDateOf(picked.file.exported_at, timeZone()),
          )}. It can't be undone.`}
          confirmLabel="Replace everything"
          destructive
          onConfirm={() => void restore()}
          onCancel={() => setPicked(null)}
        />
      ) : null}
    </SubScreen>
  );
}
