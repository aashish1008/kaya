import { Placeholder } from '../../components/Placeholder';
import { ScreenHeader } from '../../components/ScreenHeader';
import { formatDisplayDate } from '../../domain/localDate';
import { today } from '../../lib/clock';
import { TodayWorkoutCard } from './TodayWorkoutCard';

export function TodayScreen() {
  return (
    <>
      <ScreenHeader title="Today" eyebrow={formatDisplayDate(today())} />
      <TodayWorkoutCard />
      <Placeholder>Calories left, macros and weight trend will appear here.</Placeholder>
    </>
  );
}
