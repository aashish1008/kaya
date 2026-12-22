import { Navigate, type RouteObject } from 'react-router';
import { AppLayout } from './AppLayout';
import { TodayScreen } from '../features/today/TodayScreen';
import { PlanScreen } from '../features/plan/PlanScreen';
import { FoodScreen } from '../features/food/FoodScreen';
import { ProgressScreen } from '../features/progress/ProgressScreen';
import { MeScreen } from '../features/me/MeScreen';
import { OnboardingFlow } from '../features/onboarding/OnboardingFlow';

export const routes: RouteObject[] = [
  { path: 'onboarding', element: <OnboardingFlow /> },
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'plan', element: <PlanScreen /> },
      { path: 'food', element: <FoodScreen /> },
      { path: 'progress', element: <ProgressScreen /> },
      { path: 'me', element: <MeScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
