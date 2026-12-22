import { useLiveQuery } from 'dexie-react-hooks';
import { useDb } from '../db/DbContext';
import { getUnits, setUnits } from '../db/repos/plan';
import {
  fromCm,
  fromKg,
  METRIC,
  toCm,
  toKg,
  type LengthUnit,
  type WeightUnit,
} from '../domain/units';
import { NumberField } from './NumberField';

type Props = {
  kind: 'length' | 'weight';
  label: string;
  /** Always metric (cm or kg). */
  value: number | null;
  onChange: (metric: number | null) => void;
  hint?: string | undefined;
  error?: string | undefined;
  decimals?: number;
};

/**
 * A body measurement entered in cm or inches (or kg or pounds), converted as you type.
 * The choice is remembered (meta.units); the value given back is always metric.
 */
export function MeasureField({ kind, label, value, onChange, hint, error, decimals = 1 }: Props) {
  const db = useDb();
  const units = useLiveQuery(() => getUnits(db), [db]) ?? METRIC;
  const unit = kind === 'length' ? units.length : units.weight;
  const options = kind === 'length' ? (['cm', 'in'] as const) : (['kg', 'lb'] as const);
  const shown =
    value == null
      ? null
      : kind === 'length'
        ? fromCm(value, unit as LengthUnit)
        : fromKg(value, unit as WeightUnit);
  return (
    <NumberField
      label={label}
      unit={unit}
      unitOptions={options}
      onUnitChange={(u) =>
        void setUnits(
          db,
          kind === 'length'
            ? { ...units, length: u as LengthUnit }
            : { ...units, weight: u as WeightUnit },
        )
      }
      decimals={unit === 'cm' && kind === 'length' && decimals === 0 ? 0 : 1}
      value={shown}
      onChange={(v) =>
        onChange(
          v == null
            ? null
            : kind === 'length'
              ? toCm(v, unit as LengthUnit)
              : toKg(v, unit as WeightUnit),
        )
      }
      hint={hint}
      error={error}
    />
  );
}
