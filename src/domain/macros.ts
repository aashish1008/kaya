import {
  DEFICIT_MAX_KCAL,
  DEFICIT_MIN_KCAL,
  DEFICIT_PCT_DEFAULT,
  DEFICIT_PCT_HIGH_BF,
  DEFICIT_PCT_LOW_BF,
  FAT_KCAL_SHARE,
  FAT_MIN_G_PER_KG,
  FIBRE_G_AIM,
  HIGH_BF_PCT,
  KCAL_FLOOR_MALE,
  KCAL_PER_G,
  LEAN_BF_PCT,
  MEAL_PROTEIN_MIN_G,
  PROTEIN_G_PER_KG,
  PROTEIN_G_PER_KG_RANGE,
  PROTEIN_USE_GOAL_WEIGHT_BMI,
} from './constants';
import { clamp, round10, round5 } from './rounding';
import { bmi } from './bodyfat';

/** §2: deficit share by estimated body fat (unknown BF → default). */
export function deficitPct(estBfPct: number | null): number {
  if (estBfPct == null) return DEFICIT_PCT_DEFAULT;
  if (estBfPct > HIGH_BF_PCT) return DEFICIT_PCT_HIGH_BF;
  if (estBfPct < LEAN_BF_PCT) return DEFICIT_PCT_LOW_BF;
  return DEFICIT_PCT_DEFAULT;
}

export type CalorieTarget = {
  kcal: number;
  /** Actual deficit vs TDEE after floors (never above 500). */
  deficit: number;
  /** Set when a floor raised the target (RELIABILITY.md §3): BMR, 1,500 kcal, or the 500 kcal deficit cap. */
  floor: 'bmr' | 'minimum' | 'max_deficit' | null;
};

/**
 * §2 + RELIABILITY §3: deficit = clamp(round(tdee × pct), 300, 500), target = round10(tdee − deficit),
 * never below BMR or 1,500 kcal.
 */
export function calorieTarget(input: {
  tdee: number;
  bmr: number;
  estBfPct: number | null;
}): CalorieTarget {
  const deficit = clamp(
    Math.round(input.tdee * deficitPct(input.estBfPct)),
    DEFICIT_MIN_KCAL,
    DEFICIT_MAX_KCAL,
  );
  const target = applyFloors(round10(input.tdee - deficit), input.tdee, input.bmr);
  // The deficit here is already ≤ 500; a cap raise can only come from round10, so it isn't a reason to show.
  return target.floor === 'max_deficit' ? { ...target, floor: null } : target;
}

/** Raise a kcal target to the floors and report the resulting deficit. */
export function applyFloors(kcal: number, tdee: number, bmr: number): CalorieTarget {
  const bmrFloor = round10(Math.ceil(bmr / 10) * 10);
  let floor: CalorieTarget['floor'] = null;
  let value = kcal;
  if (value < KCAL_FLOOR_MALE) {
    value = KCAL_FLOOR_MALE;
    floor = 'minimum';
  }
  if (value < bmrFloor) {
    value = bmrFloor;
    floor = 'bmr';
  }
  const tdeeFloor = Math.round(tdee) - DEFICIT_MAX_KCAL;
  if (value < tdeeFloor) {
    value = round10(Math.ceil(tdeeFloor / 10) * 10);
    floor = 'max_deficit';
  }
  return { kcal: value, deficit: Math.max(0, Math.round(tdee) - value), floor };
}

export type Macros = { proteinG: number; fatG: number; carbsG: number; fibreG: number };

/**
 * §3: protein 2.0 g/kg (goal weight if BMI ≥ 30), fat max(25 % kcal, 0.6 g/kg),
 * carbs = the rest, fibre aim 30 g.
 */
export function macroTargets(input: {
  kcal: number;
  weightKg: number;
  heightCm: number;
  goalWeightKg?: number | null;
  proteinGPerKg?: number;
}): Macros {
  const useGoal =
    input.goalWeightKg != null &&
    bmi(input.weightKg, input.heightCm) >= PROTEIN_USE_GOAL_WEIGHT_BMI;
  const proteinBasis = useGoal ? (input.goalWeightKg as number) : input.weightKg;
  const perKg = clamp(input.proteinGPerKg ?? PROTEIN_G_PER_KG, ...PROTEIN_G_PER_KG_RANGE);
  const proteinG = round5(perKg * proteinBasis);
  const fatG = Math.max(
    round5((FAT_KCAL_SHARE * input.kcal) / KCAL_PER_G.fat),
    fatFloorG(input.weightKg),
  );
  const carbsG = Math.max(
    0,
    round5((input.kcal - KCAL_PER_G.protein * proteinG - KCAL_PER_G.fat * fatG) / KCAL_PER_G.carbs),
  );
  return { proteinG, fatG, carbsG, fibreG: FIBRE_G_AIM };
}

export function fatFloorG(weightKg: number): number {
  return round5(FAT_MIN_G_PER_KG * weightKg);
}

/**
 * §6 kcal change (±150): protein stays; the change is split between carbs and fat by
 * their current kcal share; fat never drops below 0.6 g/kg (the rest comes from carbs).
 */
export function adjustMacros(current: Macros, deltaKcal: number, weightKg: number): Macros {
  const carbKcal = current.carbsG * KCAL_PER_G.carbs;
  const fatKcal = current.fatG * KCAL_PER_G.fat;
  const total = carbKcal + fatKcal;
  const fatShare = total > 0 ? fatKcal / total : 0.5;
  let fatG = round5(current.fatG + (deltaKcal * fatShare) / KCAL_PER_G.fat);
  fatG = Math.max(fatG, fatFloorG(weightKg));
  const fatChangeKcal = (fatG - current.fatG) * KCAL_PER_G.fat;
  const carbsG = Math.max(
    0,
    round5(current.carbsG + (deltaKcal - fatChangeKcal) / KCAL_PER_G.carbs),
  );
  return { ...current, fatG, carbsG };
}

export function kcalFromMacros(m: Pick<Macros, 'proteinG' | 'carbsG' | 'fatG'>): number {
  return KCAL_PER_G.protein * m.proteinG + KCAL_PER_G.carbs * m.carbsG + KCAL_PER_G.fat * m.fatG;
}

/** Meals under 20 g protein get a gentle hint. */
export function isLowProteinMeal(proteinG: number): boolean {
  return proteinG < MEAL_PROTEIN_MIN_G;
}
