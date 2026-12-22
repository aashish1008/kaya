import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, useNavigate } from 'react-router';
import { today as clockToday } from '../../lib/clock';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { completeOnboarding, loadDraft, saveDraft } from '../../db/repos/onboarding';
import { getProfile } from '../../db/repos/profile';
import { COUNTED_STEPS, STEPS, emptyDraft, stepIssues, toResult, type Draft } from './model';
import {
  AboutStep,
  ActivityStep,
  BodyStep,
  EquipmentStep,
  GoalsStep,
  StartStep,
  SummaryStep,
  WelcomeStep,
} from './Steps';
import './onboarding.css';

const TITLES: Record<(typeof STEPS)[number], string> = {
  welcome: 'Welcome',
  start: 'When do you start?',
  about: 'About you',
  body: 'Your body',
  activity: 'Activity and diet',
  equipment: 'Equipment',
  goals: 'Your goals',
  summary: 'Your starting plan',
};

/** First-launch setup (PRD screen 0). Every change is saved as a draft straight away. */
export function OnboardingFlow() {
  const db = useDb();
  const navigate = useNavigate();
  const today = useMemo(() => clockToday(), []);
  const profile = useLiveQuery(async () => (await getProfile(db)) ?? null, [db], 'loading');
  const lifts =
    useLiveQuery(
      async () =>
        (
          await db.exercise
            .where('primary_muscle')
            .anyOf(['chest', 'back', 'quads', 'hamstrings', 'front_delts'])
            .toArray()
        )
          .filter((e) => e.mechanic === 'compound')
          .sort((a, b) => a.name.localeCompare(b.name)),
      [db],
    ) ?? [];

  const [draft, setDraft] = useState<Draft | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    let live = true;
    void loadDraft<Draft>(db)
      .catch(() => undefined)
      .then((saved) => {
        if (live) setDraft(saved ? { ...emptyDraft(today), ...saved } : emptyDraft(today));
      });
    return () => {
      live = false;
    };
  }, [db, today]);

  // Write-through: save the draft whenever it changes (not on the initial load).
  useEffect(() => {
    if (!draft) return;
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
    void saveDraft(db, draft).catch((e) => logDiagnostic(db, e, { step: 'onboarding_draft' }));
  }, [db, draft]);

  const update = (patch: Partial<Draft>) =>
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const stepId = draft ? (STEPS[draft.step] ?? 'welcome') : 'welcome';

  useEffect(() => {
    headingRef.current?.focus();
  }, [stepId]);

  if (profile === 'loading' || draft == null) return null;
  if (profile) return <Navigate to="/" replace />;

  const issues = stepIssues(stepId, draft, today);
  const counted = draft.step >= 1 && draft.step <= COUNTED_STEPS;

  const goTo = (step: number) => {
    setAttempted(false);
    setAnnouncement('');
    update({ step });
    window.scrollTo?.(0, 0);
  };

  const showProblems = () => {
    setAttempted(true);
    setAnnouncement(
      `${issues.length} ${issues.length === 1 ? 'thing needs' : 'things need'} fixing: ${issues.map((i) => i.message).join('. ')}`,
    );
    // After React shows the inline errors, move to the first one.
    requestAnimationFrame(() => {
      const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (first) {
        first.focus();
        first.scrollIntoView?.({ block: 'center' });
      }
    });
  };

  const next = async () => {
    if (issues.length) return showProblems();
    if (stepId !== 'summary') return goTo(draft.step + 1);
    const strengthLabel = draft.strength
      ? (lifts.find((l) => l.id === draft.strength?.exerciseId)?.name ?? null)
      : null;
    const result = toResult(draft, today, strengthLabel);
    if (!result) {
      setSaveError('Some answers are missing. Go back and check each step.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await completeOnboarding(db, result);
      navigate('/', { replace: true });
    } catch (e) {
      await logDiagnostic(db, e, { step: 'complete_onboarding' });
      setSaveError('Could not save. Please try again.');
      setSaving(false);
    }
  };

  const props = { draft, update, today, issues, showErrors: attempted };
  return (
    <div className="onb" style={{ '--onb-steps': COUNTED_STEPS } as CSSProperties}>
      <main className="onb__body" ref={formRef}>
        {counted ? (
          <div className="onb__progress" aria-hidden="true">
            {Array.from({ length: COUNTED_STEPS }, (_, i) => (
              <span key={i} className={i < draft.step ? 'on' : undefined} />
            ))}
          </div>
        ) : null}
        {stepId !== 'welcome' ? (
          <div>
            {counted ? (
              <p className="onb__step">
                Step {draft.step} of {COUNTED_STEPS}
              </p>
            ) : null}
            <h1 className="onb__title" ref={headingRef} tabIndex={-1}>
              {TITLES[stepId]}
            </h1>
          </div>
        ) : null}

        {stepId === 'welcome' && <WelcomeStep {...props} headingRef={headingRef} />}
        {stepId === 'start' && <StartStep {...props} />}
        {stepId === 'about' && <AboutStep {...props} />}
        {stepId === 'body' && <BodyStep {...props} />}
        {stepId === 'activity' && <ActivityStep {...props} />}
        {stepId === 'equipment' && <EquipmentStep {...props} />}
        {stepId === 'goals' && <GoalsStep {...props} lifts={lifts} />}
        {stepId === 'summary' && <SummaryStep {...props} />}

        {saveError ? <p className="onb__errors">{saveError}</p> : null}
        {/* One polite live region, always present, filled only when Continue is tapped. */}
        <div className="visually-hidden" aria-live="polite" role="status">
          {saveError ?? announcement}
        </div>
      </main>

      <div className="onb__actions">
        {draft.step > 0 ? (
          <button
            type="button"
            className="onb__btn onb__btn--back"
            onClick={() => goTo(draft.step - 1)}
          >
            Back
          </button>
        ) : null}
        <button
          type="button"
          className="onb__btn onb__btn--next"
          onClick={() => void next()}
          disabled={saving}
          aria-busy={saving || undefined}
        >
          {stepId === 'welcome'
            ? 'Get started'
            : stepId === 'summary'
              ? saving
                ? 'Saving…'
                : 'Finish setup'
              : 'Continue'}
        </button>
      </div>
    </div>
  );
}
