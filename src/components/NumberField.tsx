import { useId, useState } from 'react';
import { parseNumber } from '../lib/number';
import './fields.css';

type Props = {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  hint?: string | undefined;
  /** Decimal places shown when not editing (e.g. 1 → "80.0"). */
  decimals?: number;
  /** Whole numbers only (numeric keypad instead of decimal). */
  integer?: boolean;
  error?: string | undefined;
  placeholder?: string | undefined;
  /** Report the value only when the field loses focus (no reaction to half-typed numbers). */
  commitOnBlur?: boolean;
  /** Makes the unit a button that switches between these (e.g. ['cm', 'in']). */
  unitOptions?: readonly string[];
  onUnitChange?: (unit: string) => void;
};

const UNIT_WORDS: Record<string, string> = {
  cm: 'centimetres',
  in: 'inches',
  kg: 'kilograms',
  lb: 'pounds',
};

const nextUnit = (options: readonly string[], unit: string) =>
  options[(options.indexOf(unit) + 1) % options.length] ?? unit;

const format = (v: number | null, decimals: number) => (v == null ? '' : v.toFixed(decimals));

/**
 * Metric number input: decimal keypad, 16 px text (no iOS zoom), unit suffix, 48 px tall.
 * The unit is part of the accessible name ("Height, cm"). Errors are linked with
 * aria-describedby and aria-invalid; the form announces them once.
 */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  hint,
  decimals = 0,
  integer = false,
  error,
  placeholder,
  commitOnBlur = false,
  unitOptions,
  onUnitChange,
}: Props) {
  const id = useId();
  // While typing, show exactly what was typed; otherwise show the formatted value.
  const [editingText, setEditingText] = useState<string | null>(null);
  const text = editingText ?? format(value, decimals);

  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {unit ? <span className="visually-hidden">, {unit}</span> : null}
      </label>
      <div className={`field__box${error ? ' field__box--error' : ''}`}>
        <input
          id={id}
          className="field__input"
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          autoComplete="off"
          enterKeyHint="next"
          value={text}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onFocus={() => setEditingText(format(value, decimals))}
          onChange={(e) => {
            setEditingText(e.target.value);
            if (!commitOnBlur) onChange(parseNumber(e.target.value));
          }}
          onBlur={() => {
            if (commitOnBlur && editingText != null) onChange(parseNumber(editingText));
            setEditingText(null);
          }}
        />
        {unit && unitOptions && onUnitChange ? (
          <button
            type="button"
            className="field__unit field__unit--switch"
            aria-label={`Units: ${UNIT_WORDS[unit] ?? unit}. Switch to ${UNIT_WORDS[nextUnit(unitOptions, unit)] ?? nextUnit(unitOptions, unit)}`}
            onClick={() => {
              setEditingText(null);
              onUnitChange(nextUnit(unitOptions, unit));
            }}
          >
            {unit}
            <span aria-hidden="true" className="field__unit-swap">
              ⇄
            </span>
          </button>
        ) : unit ? (
          <span className="field__unit" aria-hidden="true">
            {unit}
          </span>
        ) : null}
      </div>
      {hint ? (
        <span id={`${id}-hint`} className="field__hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className="field__error">
          {error}
        </span>
      ) : null}
    </div>
  );
}
