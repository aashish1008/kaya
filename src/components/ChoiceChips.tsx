import { useId } from 'react';
import './fields.css';

type Option<T extends string | number> = { value: T; label: string; description?: string };

type Props<T extends string | number> = {
  label: string;
  options: readonly Option<T>[];
  /** Single choice: the value. Multi choice: the selected values. */
  value: T | readonly T[];
  onChange: (value: T) => void;
  multiple?: boolean;
  /** Stack options as full-width rows (for options with descriptions). */
  stacked?: boolean;
  /** White fill when selected, like the mockups' chip rows (food screens). */
  solid?: boolean;
};

/** Pill choices (radio or checkbox semantics), ≥ 44 px tall. */
export function ChoiceChips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  multiple = false,
  stacked = false,
  solid = false,
}: Props<T>) {
  const id = useId();
  const selected = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <fieldset className="choices">
      <legend id={id} className="field__label">
        {label}
      </legend>
      <div
        role={multiple ? 'group' : 'radiogroup'}
        aria-labelledby={id}
        className={stacked ? 'choices__list choices__list--stacked' : 'choices__list'}
      >
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={selected(o.value)}
            className={`choice${selected(o.value) ? ' choice--on' : ''}${stacked ? ' choice--row' : ''}${solid ? ' choice--solid' : ''}`}
            onClick={() => onChange(o.value)}
          >
            <span className="choice__label">{o.label}</span>
            {o.description ? <span className="choice__desc">{o.description}</span> : null}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
