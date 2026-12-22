import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Placeholder } from '../../components/Placeholder';
import { ScreenHeader } from '../../components/ScreenHeader';
import { formatDisplayDate } from '../../domain/localDate';
import { today } from '../../lib/clock';
import { WeighInSheet } from '../progress/WeighInSheet';
import { TodayWorkoutCard } from './TodayWorkoutCard';

export function TodayScreen() {
  const [weighing, setWeighing] = useState(false);
  return (
    <>
      <ScreenHeader title="Today" eyebrow={formatDisplayDate(today())} />
      <TodayWorkoutCard />
      <button
        type="button"
        className="btn-lg btn-lg--secondary today-weigh"
        aria-label="Weigh in"
        onClick={() => setWeighing(true)}
      >
        <Plus size={18} aria-hidden="true" /> Weigh in
      </button>
      {weighing ? <WeighInSheet onClose={() => setWeighing(false)} /> : null}
      <Placeholder>Calories left, macros and weight trend will appear here.</Placeholder>
    </>
  );
}
