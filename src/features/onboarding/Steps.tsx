import { TrainingTimeField } from '../../components/TrainingTimeField';
import { SESSION_MINUTES } from '../../db/repos/plan';
import type { Ref } from 'react';
import { Check } from 'lucide-react';
import { ChoiceChips } from '../../components/ChoiceChips';
import { HeightField } from '../../components/HeightField';
import { MeasureField } from '../../components/MeasureField';
import { NumberField } from '../../components/NumberField';
import { BODY_FAT_LABEL } from '../../domain/bodyfat';
import { PROTEIN_G_PER_KG, PROTEIN_G_PER_KG_RANGE } from '../../domain/constants';
import { STARTING_ESTIMATE_LABEL } from '../../domain/energy';
import {
  addDays,
  ageOn,
  formatDisplayDate,
  formatShortDate,
  type LocalDate,
} from '../../domain/localDate';
import type { Exercise } from '../../db/schema';
import {
  ACTIVITY_LEVELS,
  EQUIPMENT_OPTIONS,
  STARTING_STEPS_TARGET,
  estimate,
  fieldError,
  kcalFmt,
  startDateOptions,
  startWeekHint,
  weightEta,
  type Draft,
  type FieldKey,
  type Issue,
} from './model';

export type StepProps = {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  today: LocalDate;
  /** Issues for this step; shown only after Continue was tapped. */
  issues: readonly Issue[];
  showErrors: boolean;
};

const errorFor = (p: StepProps, field: FieldKey) =>
  p.showErrors ? fieldError(p.issues, field) : undefined;

function InlineError({ message, id }: { message: string | undefined; id: string }) {
  return message ? (
    <span id={id} className="field__error">
      {message}
    </span>
  ) : null;
}

export function WelcomeStep({
  headingRef,
  ...p
}: StepProps & { headingRef: Ref<HTMLHeadingElement> }) {
  const { draft, update } = p;
  const error = errorFor(p, 'disclaimer');
  return (
    <>
      <img className="onb__brand" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
      <h1 className="onb__title" ref={headingRef} tabIndex={-1}>
        Welcome to Kaya
      </h1>
      <p className="onb__lead">
        A training plan that tells you what to do each day, a food log built for Indian meals, and
        honest progress. Everything stays on this phone.
      </p>
      <section className="onb__card" aria-labelledby="onb-before">
        <span id="onb-before" className="onb__card-title">
          Before you start
        </span>
        <p className="onb__lead onb__lead--strong">
          Kaya is for personal tracking and is not medical advice. If you have a health condition,
          an injury or take regular medication, check the calorie and training targets with a doctor
          first.
        </p>
        <button
          type="button"
          role="checkbox"
          aria-checked={draft.disclaimerAccepted}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'onb-disclaimer-error' : undefined}
          className="onb__check"
          onClick={() => update({ disclaimerAccepted: !draft.disclaimerAccepted })}
        >
          <span className="onb__checkbox" aria-hidden="true">
            {draft.disclaimerAccepted ? <Check size={16} strokeWidth={3} /> : null}
          </span>
          I understand
        </button>
        <InlineError id="onb-disclaimer-error" message={error} />
      </section>
    </>
  );
}

export function StartStep(p: StepProps) {
  const { draft, update, today } = p;
  return (
    <>
      <p className="onb__lead">
        Your plan runs Monday to Saturday, with Sunday for rest and weigh-ins. Pick the Monday of
        your first week.
      </p>
      <ChoiceChips
        label="Program start"
        stacked
        options={startDateOptions(today).map((d) => ({
          value: d,
          label: formatDisplayDate(d),
          description: startWeekHint(d, today),
        }))}
        value={draft.startDate ?? ''}
        onChange={(v) => update({ startDate: v as LocalDate })}
      />
      <InlineError id="onb-start-error" message={errorFor(p, 'startDate')} />
    </>
  );
}

export function AboutStep(p: StepProps) {
  const { draft, update, today } = p;
  const age = draft.birthDate ? ageOn(draft.birthDate, today) : null;
  const nameError = errorFor(p, 'name');
  const dobError = errorFor(p, 'birthDate');
  // Adults only: the picker stops at 18 years ago today (the check also enforces it).
  const latestBirthDate = addDays(today, -Math.ceil(18 * 365.25));
  return (
    <>
      <div className="field">
        <label className="field__label" htmlFor="onb-name">
          Name
        </label>
        <input
          id="onb-name"
          className="text-field"
          type="text"
          autoComplete="given-name"
          maxLength={80}
          value={draft.name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? 'onb-name-error' : undefined}
          onChange={(e) => update({ name: e.target.value })}
        />
        <InlineError id="onb-name-error" message={nameError} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor="onb-dob">
          Date of birth
        </label>
        <input
          id="onb-dob"
          className="text-field text-field--date"
          type="date"
          max={latestBirthDate}
          value={draft.birthDate ?? ''}
          aria-invalid={dobError ? true : undefined}
          aria-describedby={dobError ? 'onb-dob-error' : 'onb-dob-hint'}
          onChange={(e) => update({ birthDate: (e.target.value || null) as LocalDate | null })}
        />
        {draft.birthDate && age != null ? (
          <span id="onb-dob-hint" className="field__hint">
            {formatShortDate(draft.birthDate)} · {age} years
          </span>
        ) : null}
        <InlineError id="onb-dob-error" message={dobError} />
      </div>
    </>
  );
}

function EstimateCard({ draft, today }: { draft: Draft; today: LocalDate }) {
  const est = estimate(draft, today);
  if (!est.ok) return null;
  const { tdee, target } = est.value;
  return (
    <section className="onb__card" aria-labelledby="onb-estimate-title">
      <span id="onb-estimate-title" className="onb__card-title">
        Starting estimate
      </span>
      <div className="onb__row">
        <div className="onb__row-main">
          <span className="onb__row-label">Maintenance</span>
          <span className="onb__row-sub">Mifflin-St Jeor × activity</span>
        </div>
        <span className="onb__row-value">≈ {kcalFmt(tdee)} kcal</span>
      </div>
      <div className="onb__row">
        <div className="onb__row-main">
          <span className="onb__row-label">Target</span>
          <span className="onb__row-sub">≈ {kcalFmt(target.deficit)} kcal below</span>
        </div>
        <span className="onb__row-value onb__row-value--accent">{kcalFmt(target.kcal)} kcal</span>
      </div>
      <span className="onb__note">
        The app corrects this from your weigh-ins and food logs after 2–3 weeks.
      </span>
    </section>
  );
}

export function BodyStep(p: StepProps) {
  const { draft, update, today } = p;
  return (
    <>
      <div className="onb__grid2">
        <HeightField
          value={draft.heightCm}
          onChange={(v) => update({ heightCm: v })}
          error={errorFor(p, 'heightCm')}
        />
        <MeasureField
          kind="weight"
          label="Weight"
          value={draft.weightKg}
          onChange={(v) => update({ weightKg: v })}
          error={errorFor(p, 'weightKg')}
        />
      </div>
      <MeasureField
        kind="length"
        label="Waist at belly button"
        value={draft.waistCm}
        onChange={(v) => update({ waistCm: v })}
        hint="Relaxed, tape flat on skin, after breathing out"
        error={errorFor(p, 'waistCm')}
      />
      <MeasureField
        kind="length"
        label="Neck"
        value={draft.neckCm}
        onChange={(v) => update({ neckCm: v })}
        hint="Just below the Adam's apple"
        error={errorFor(p, 'neckCm')}
      />
      <EstimateCard draft={draft} today={today} />
    </>
  );
}

export function ActivityStep(p: StepProps) {
  const { draft, update } = p;
  return (
    <>
      <ChoiceChips
        label="How active are you outside the gym?"
        stacked
        options={ACTIVITY_LEVELS.map((a) => ({
          value: a.level,
          label: a.label,
          description: a.description,
        }))}
        value={draft.activityLevel}
        onChange={(v) => update({ activityLevel: v })}
      />
      <ChoiceChips
        label="Diet"
        options={[
          { value: 'veg', label: 'Vegetarian' },
          { value: 'egg', label: 'Eggetarian' },
          { value: 'nonveg', label: 'Non-veg' },
        ]}
        value={draft.dietType}
        onChange={(v) => update({ dietType: v })}
      />
      <ChoiceChips
        label="Training days per week"
        options={[3, 4, 5, 6].map((n) => ({
          value: n,
          label: n === 6 ? '6 (Mon–Sat)' : String(n),
        }))}
        value={draft.trainingDays}
        onChange={(v) => update({ trainingDays: v })}
      />
      <TrainingTimeField
        value={draft.trainingTime ?? '19:00'}
        onChange={(t) => update({ trainingTime: t })}
      />
    </>
  );
}

type JumpKey = 'dbIncrementKg' | 'machineIncrementKg' | 'bbUpperIncrementKg' | 'bbLowerIncrementKg';

export function EquipmentStep(p: StepProps) {
  const { draft, update } = p;
  const toggle = (v: Draft['equipment'][number]) =>
    update({
      equipment: draft.equipment.includes(v)
        ? draft.equipment.filter((e) => e !== v)
        : [...draft.equipment, v],
    });
  // A cleared field keeps its previous jump rather than becoming 0.
  const jump = (key: JumpKey) => (v: number | null) => update({ [key]: v ?? draft[key] });
  const incError = errorFor(p, 'increments');
  const field = (label: string, key: JumpKey) => (
    <NumberField
      label={label}
      unit="kg"
      decimals={1}
      value={draft[key]}
      onChange={jump(key)}
      error={incError}
    />
  );
  return (
    <>
      <ChoiceChips
        label="What does your gym have?"
        multiple
        options={EQUIPMENT_OPTIONS}
        value={draft.equipment}
        onChange={toggle}
      />
      <InlineError id="onb-equipment-error" message={errorFor(p, 'equipment')} />
      <ChoiceChips
        label="How long is one workout?"
        options={SESSION_MINUTES.map((m) => ({ value: m, label: `${m} min` }))}
        value={draft.sessionMinutes ?? 60}
        onChange={(v) => update({ sessionMinutes: v })}
      />
      <p className="onb__note">Includes warm-up and rests. We fit your sets to it.</p>
      <p className="field__label onb__group">Weight jumps</p>
      <p className="onb__note">
        The smallest weight jump for each, used to suggest your next weight.
      </p>
      <div className="onb__grid2">
        {field('Dumbbells', 'dbIncrementKg')}
        {field('Machines', 'machineIncrementKg')}
        {draft.equipment.includes('barbell') ? (
          <>
            {field('Barbell, upper body', 'bbUpperIncrementKg')}
            {field('Barbell, legs', 'bbLowerIncrementKg')}
          </>
        ) : null}
      </div>
    </>
  );
}

export function GoalsStep(p: StepProps & { lifts: Exercise[] }) {
  const { draft, update, today, lifts } = p;
  const eta = weightEta(draft, today);
  const strength = draft.strength;
  const strengthError = errorFor(p, 'strength');
  return (
    <>
      <p className="onb__lead">All optional. You can change them any time on the Me tab.</p>
      <MeasureField
        kind="weight"
        label="Target weight"
        value={draft.targetWeightKg}
        onChange={(v) => update({ targetWeightKg: v })}
        error={errorFor(p, 'targetWeightKg')}
        hint={
          eta
            ? `Around ${formatShortDate(eta.from)} – ${formatShortDate(eta.to)} (${eta.minWeeks}–${eta.maxWeeks} weeks)`
            : undefined
        }
      />
      <MeasureField
        kind="length"
        label="Target waist at belly button"
        value={draft.targetWaistCm}
        onChange={(v) => update({ targetWaistCm: v })}
        error={errorFor(p, 'targetWaistCm')}
        hint="A common guide is a waist under half your height"
      />
      <ChoiceChips
        label="Strength goal"
        options={[
          { value: 'no', label: 'Not now' },
          { value: 'yes', label: 'Add one' },
        ]}
        value={strength ? 'yes' : 'no'}
        onChange={(v) =>
          update({
            strength: v === 'yes' ? { exerciseId: lifts[0]?.id ?? '', kg: null, reps: null } : null,
          })
        }
      />
      {strength ? (
        <fieldset className="choices">
          <legend className="visually-hidden">Strength goal</legend>
          {lifts.length === 0 ? (
            <p className="onb__note">Loading exercises…</p>
          ) : (
            <div className="field">
              <label className="field__label" htmlFor="onb-lift">
                Exercise
              </label>
              <select
                id="onb-lift"
                className="onb__select"
                value={strength.exerciseId || (lifts[0]?.id ?? '')}
                onChange={(e) => update({ strength: { ...strength, exerciseId: e.target.value } })}
              >
                {lifts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="onb__grid2">
            <NumberField
              label="Goal weight"
              unit="kg"
              decimals={1}
              value={strength.kg}
              onChange={(v) => update({ strength: { ...strength, kg: v } })}
              error={strengthError && strength.kg == null ? strengthError : undefined}
            />
            <NumberField
              label="Reps"
              integer
              value={strength.reps}
              onChange={(v) => update({ strength: { ...strength, reps: v } })}
              error={strengthError && strength.reps == null ? strengthError : undefined}
            />
          </div>
        </fieldset>
      ) : null}
    </>
  );
}

export function SummaryStep(p: StepProps) {
  const { draft, update, today } = p;
  const est = estimate(draft, today);
  if (!est.ok) return <p className="onb__lead">{est.reason}</p>;
  const { bmr, tdee, target, macros, bodyFatPct, suggestedKcal } = est.value;
  const row = (label: string, value: string, sub?: string, accent = false) => (
    <div className="onb__row">
      <div className="onb__row-main">
        <span className="onb__row-label">{label}</span>
        {sub ? <span className="onb__row-sub">{sub}</span> : null}
      </div>
      <span className={`onb__row-value${accent ? ' onb__row-value--accent' : ''}`}>{value}</span>
    </div>
  );
  return (
    <>
      <p className="onb__lead">{STARTING_ESTIMATE_LABEL}</p>
      <section className="onb__card" aria-labelledby="onb-energy-title">
        <span id="onb-energy-title" className="onb__card-title">
          Starting estimate
        </span>
        {row('BMR', `${kcalFmt(bmr)} kcal`, 'Calories at complete rest')}
        {row('Maintenance', `${kcalFmt(tdee)} kcal`, 'BMR × activity')}
        {row(
          'Daily target',
          `${kcalFmt(target.kcal)} kcal`,
          `${kcalFmt(target.deficit)} kcal below maintenance`,
          true,
        )}
        {bodyFatPct != null ? row('Body fat', `≈ ${bodyFatPct} %`, BODY_FAT_LABEL) : null}
      </section>
      <section className="onb__card" aria-labelledby="onb-macros-title">
        <span id="onb-macros-title" className="onb__card-title">
          Each day
        </span>
        {row('Protein', `${macros.proteinG} g`, `${draft.proteinGPerKg.toFixed(1)} g per kg`)}
        {row('Fat', `${macros.fatG} g`)}
        {row('Carbs', `${macros.carbsG} g`)}
        {row('Fibre', `${macros.fibreG} g`, 'Aim')}
        {row(
          'Steps',
          kcalFmt(STARTING_STEPS_TARGET),
          'Aim; adjusts to your own baseline after a week',
        )}
      </section>
      <div className="onb__grid2">
        <NumberField
          label="Daily target"
          unit="kcal"
          integer
          commitOnBlur
          value={draft.kcalOverride ?? target.kcal}
          onChange={(v) => update({ kcalOverride: v })}
        />
        <NumberField
          label="Protein"
          unit="g/kg"
          decimals={1}
          commitOnBlur
          value={draft.proteinGPerKg}
          onChange={(v) => update({ proteinGPerKg: v ?? PROTEIN_G_PER_KG })}
          hint={`${PROTEIN_G_PER_KG_RANGE[0]}–${PROTEIN_G_PER_KG_RANGE[1]} g/kg`}
        />
      </div>
      {target.floor ? (
        <p className="onb__hint-card">
          {target.floor === 'bmr'
            ? 'Raised to your BMR: Kaya never sets a target below the calories you burn at rest.'
            : target.floor === 'max_deficit'
              ? 'Raised: Kaya keeps you at most 500 kcal below maintenance to protect muscle.'
              : 'Raised to 1,500 kcal: Kaya never sets a target lower than this.'}
        </p>
      ) : null}
      {draft.kcalOverride != null && draft.kcalOverride !== suggestedKcal ? (
        <button type="button" className="onb__link" onClick={() => update({ kcalOverride: null })}>
          Use the suggested {kcalFmt(suggestedKcal)} kcal
        </button>
      ) : null}
    </>
  );
}
