import { Navigate, type RouteObject } from 'react-router';
import { AppLayout } from './AppLayout';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ProfileGate } from './ProfileGate';
import { TodayScreen } from '../features/today/TodayScreen';
import { PlanScreen } from '../features/plan/PlanScreen';
import { ProgramScreen } from '../features/plan/ProgramScreen';
import { SwapDayScreen } from '../features/plan/SwapDayScreen';
import { AddExerciseScreen } from '../features/plan/AddExerciseScreen';
import { DayDetailScreen } from '../features/plan/DayDetailScreen';
import { ExerciseDetailScreen } from '../features/plan/ExerciseDetailScreen';
import { ReplaceScreen } from '../features/plan/ReplaceScreen';
import { WorkoutScreen } from '../features/workout/WorkoutScreen';
import { SummaryScreen } from '../features/workout/SummaryScreen';
import { NextReadyScreen } from '../features/workout/NextReadyScreen';
import { FoodScreen } from '../features/food/FoodScreen';
import { AddFoodScreen } from '../features/food/AddFoodScreen';
import { PortionScreen } from '../features/food/PortionScreen';
import { SavedMealsScreen } from '../features/food/SavedMealsScreen';
import { CustomFoodScreen } from '../features/food/CustomFoodScreen';
import { QuickAddScreen } from '../features/food/QuickAddScreen';
import { PlateScreen } from '../features/food/PlateScreen';
import { CookGuideScreen } from '../features/food/CookGuideScreen';
import { ProgressScreen } from '../features/progress/ProgressScreen';
import { AddMeasurementScreen } from '../features/progress/AddMeasurementScreen';
import { MeasurementSavedScreen } from '../features/progress/MeasurementSavedScreen';
import { PhotosScreen } from '../features/progress/PhotosScreen';
import { CompareScreen } from '../features/progress/CompareScreen';
import { MeScreen } from '../features/me/MeScreen';
import { SettingsScreen } from '../features/me/SettingsScreen';
import { CheckinHistoryScreen } from '../features/me/CheckinHistoryScreen';
import { CheckInScreen } from '../features/checkin/CheckInScreen';
import { NewTargetsScreen } from '../features/checkin/NewTargetsScreen';
import { OnboardingFlow } from '../features/onboarding/OnboardingFlow';

export const routes: RouteObject[] = [
  {
    path: 'onboarding',
    element: (
      <ErrorBoundary area="setup">
        <OnboardingFlow />
      </ErrorBoundary>
    ),
  },
  {
    // Full-screen pages without the tab bar (app-flow.png).
    element: <ProfileGate />,
    children: [
      { path: 'plan/day/:date', element: <DayDetailScreen /> },
      { path: 'plan/day/:date/add', element: <AddExerciseScreen /> },
      { path: 'plan/day/:date/swap', element: <SwapDayScreen /> },
      { path: 'exercise/:id', element: <ExerciseDetailScreen /> },
      { path: 'exercise/:id/replace', element: <ReplaceScreen /> },
      { path: 'workout', element: <WorkoutScreen /> },
      { path: 'workout/summary', element: <SummaryScreen /> },
      { path: 'workout/next/:sessionId', element: <NextReadyScreen /> },
      { path: 'food/add', element: <AddFoodScreen /> },
      { path: 'food/portion/:id', element: <PortionScreen /> },
      { path: 'food/custom', element: <CustomFoodScreen /> },
      { path: 'food/quick', element: <QuickAddScreen /> },
      { path: 'food/plate', element: <PlateScreen /> },
      { path: 'food/cook', element: <CookGuideScreen /> },
      { path: 'food/meals', element: <SavedMealsScreen /> },
      { path: 'progress/measure', element: <AddMeasurementScreen /> },
      { path: 'progress/saved/:id', element: <MeasurementSavedScreen /> },
      { path: 'progress/photos', element: <PhotosScreen /> },
      { path: 'progress/compare', element: <CompareScreen /> },
      { path: 'checkin/:date', element: <CheckInScreen /> },
      { path: 'me/settings', element: <SettingsScreen /> },
      { path: 'me/checkins', element: <CheckinHistoryScreen /> },
      { path: 'checkin/:date/targets', element: <NewTargetsScreen /> },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'plan', element: <PlanScreen /> },
      { path: 'plan/workouts', element: <ProgramScreen /> },
      { path: 'food', element: <FoodScreen /> },
      { path: 'progress', element: <ProgressScreen /> },
      { path: 'me', element: <MeScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
