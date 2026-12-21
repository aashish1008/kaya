import { Placeholder } from '../../components/Placeholder';
import { ScreenHeader } from '../../components/ScreenHeader';

export function TodayScreen() {
  return (
    <>
      <ScreenHeader title="Today" />
      <Placeholder>
        Today's workout, calories left, macros and weight trend will appear here.
      </Placeholder>
    </>
  );
}
