import { useId, useState } from 'react';
import { SLOT_TIME, isTrainingTime, slotOf, type TrainingSlot } from '../domain/trainingTime';
import { ChoiceChips } from './ChoiceChips';

type Props = {
  /** "HH:MM", or null when not set yet. */
  value: string | null;
  onChange: (time: string) => void;
};

/** "When do you usually train?": morning / afternoon / evening plus the exact start time. */
export function TrainingTimeField({ value, onChange }: Props) {
  const id = useId();
  // What is typed, kept while half-typed; saved only once it is a whole HH:MM.
  const [text, setText] = useState(value ?? '');
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value ?? '');
  }
  const slot = value && isTrainingTime(value) ? slotOf(value) : null;
  return (
    <>
      {/* Tapping the part of the day already chosen keeps a custom time like 16:30. */}
      <ChoiceChips<TrainingSlot>
        label="When do you usually train?"
        options={[
          { value: 'morning', label: 'Morning' },
          { value: 'afternoon', label: 'Afternoon' },
          { value: 'evening', label: 'Evening' },
        ]}
        value={slot as TrainingSlot}
        onChange={(s) => {
          if (s !== slot) onChange(SLOT_TIME[s]);
        }}
      />
      <div className="field">
        <label className="field__label" htmlFor={id}>
          Usual start time
        </label>
        <input
          id={id}
          className="text-field text-field--date"
          type="time"
          value={text}
          aria-describedby={isTrainingTime(text) ? `${id}-hint` : undefined}
          onBlur={() => {
            // Cleared or half-typed: show the saved time again (nothing was saved).
            if (!isTrainingTime(text)) setText(value ?? '');
          }}
          onChange={(e) => {
            setText(e.target.value);
            if (isTrainingTime(e.target.value)) onChange(e.target.value);
          }}
        />
        {/* The picker follows the phone's 12/24-hour setting; Kaya always says it in 24-hour. */}
        {isTrainingTime(text) ? (
          <span id={`${id}-hint`} className="field__hint">
            Kaya shows this as {text}
          </span>
        ) : null}
      </div>
    </>
  );
}
