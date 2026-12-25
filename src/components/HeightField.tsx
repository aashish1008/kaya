import { useId, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDb } from '../db/DbContext';
import { getUnits, setUnits } from '../db/repos/plan';
import {
  cmToFeetInches,
  feetInchesToCm,
  fromCm,
  METRIC,
  toCm,
  validInches,
  type HeightUnit,
} from '../domain/units';
import { parseNumber } from '../lib/number';
import { NumberField } from './NumberField';
import { UNIT_WORDS } from './unitWords';

const ORDER: readonly HeightUnit[] = ['cm', 'ft', 'in'];
const next = (u: HeightUnit) => ORDER[(ORDER.indexOf(u) + 1) % ORDER.length] as HeightUnit;

type Props = {
  /** Always cm. */
  value: number | null;
  onChange: (cm: number | null) => void;
  error?: string | undefined;
};

/**
 * Height typed in cm, feet + inches (5 ft 9 in) or inches; stored in cm (input only, CLAUDE.md).
 * Tapping the unit cycles cm → ft → in; the choice is remembered (meta.units.height).
 */
export function HeightField({ value, onChange, error }: Props) {
  const db = useDb();
  const id = useId();
  const units = useLiveQuery(() => getUnits(db), [db]) ?? METRIC;
  const unit: HeightUnit = units.height ?? 'cm';
  const switchTo = (u: HeightUnit) => void setUnits(db, { ...units, height: u });

  if (unit !== 'ft') {
    return (
      <NumberField
        label="Height"
        unit={unit}
        unitOptions={ORDER}
        onUnitChange={(u) => switchTo(u as HeightUnit)}
        decimals={unit === 'cm' ? 0 : 1}
        value={value == null ? null : fromCm(value, unit)}
        onChange={(v) => onChange(v == null ? null : toCm(v, unit))}
        error={error}
      />
    );
  }
  return (
    <FeetInches
      id={id}
      value={value}
      onChange={onChange}
      error={error}
      onSwitch={() => switchTo(next(unit))}
    />
  );
}

function FeetInches({
  id,
  value,
  onChange,
  error,
  onSwitch,
}: {
  id: string;
  value: number | null;
  onChange: (cm: number | null) => void;
  error?: string | undefined;
  onSwitch: () => void;
}) {
  const start = value == null ? null : cmToFeetInches(value);
  const [ft, setFt] = useState(start ? String(start.feet) : '');
  const [inch, setInch] = useState(start ? String(start.inches) : '');
  const inchesBad = !validInches(parseNumber(inch));
  const commit = (f: string, i: string) => {
    const feet = parseNumber(f);
    const inches = parseNumber(i);
    // 5 ft 14 in is a typo, not 190.5 cm: save nothing until the inches are 0–11.5.
    onChange(feet == null || !validInches(inches) ? null : feetInchesToCm(feet, inches));
  };
  const message = inchesBad ? 'Inches go from 0 to 11.5.' : error;
  return (
    <div className="field">
      <span className="field__label" id={`${id}-l`}>
        Height
      </span>
      <div className={`field__box field__box--pair${message ? ' field__box--error' : ''}`}>
        <input
          className="field__input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Height, feet"
          aria-invalid={error && !inchesBad ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          value={ft}
          onChange={(e) => {
            setFt(e.target.value);
            commit(e.target.value, inch);
          }}
        />
        <span className="field__unit" aria-hidden="true">
          ft
        </span>
        <input
          className="field__input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label="Height, inches"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          value={inch}
          onChange={(e) => {
            setInch(e.target.value);
            commit(ft, e.target.value);
          }}
        />
        <button
          type="button"
          className="field__unit field__unit--switch"
          aria-label={`Units: ${UNIT_WORDS.ft}. Switch to ${UNIT_WORDS.in}`}
          onClick={onSwitch}
        >
          in
          <span aria-hidden="true" className="field__unit-swap">
            ⇄
          </span>
        </button>
      </div>
      {message ? (
        <span id={`${id}-error`} className="field__error" role={inchesBad ? 'alert' : undefined}>
          {message}
        </span>
      ) : null}
    </div>
  );
}
