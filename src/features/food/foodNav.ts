import { useSearchParams } from 'react-router';
import { STANDARD_MEALS } from '../../domain/constants';
import { isLocalDate, isoWeekday, type LocalDate } from '../../domain/localDate';
import { mealForHour } from '../../domain/nutrition';
import { formatTime, nowMs, timeZone, today } from '../../lib/clock';

export const MEAL_LABEL: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snack: 'Snack',
  dinner: 'Dinner',
};

export const mealLabel = (meal: string) => MEAL_LABEL[meal] ?? meal;
export const isStandardMeal = (meal: string) =>
  (STANDARD_MEALS as readonly string[]).includes(meal);

/** The meal to add to now: by the hour today, Snack on other days. */
export function defaultMeal(date: LocalDate): string {
  if (date !== today()) return 'snack';
  const hour = Number(formatTime(nowMs(), timeZone()).slice(0, 2));
  return mealForHour(hour);
}

/** `?date=…&meal=…` shared by the food screens (date defaults to today). */
export function useFoodParams(): { date: LocalDate; meal: string; query: string } {
  const [sp] = useSearchParams();
  const raw = sp.get('date') ?? '';
  const date = isLocalDate(raw) ? raw : today();
  const meal = sp.get('meal')?.trim() || defaultMeal(date);
  return { date, meal, query: `date=${date}&meal=${encodeURIComponent(meal)}` };
}

const n0 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
/** 1,545 (grouping as in the mockups). */
export const kcalText = (n: number) => n0.format(Math.round(n));
export const gText = (n: number) => `${Math.round(n * 10) / 10} g`;

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** "Monday" for a local date. */
export const weekdayLong = (d: LocalDate) => WEEKDAYS[isoWeekday(d) - 1] ?? '';
