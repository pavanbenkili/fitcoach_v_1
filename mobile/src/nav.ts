import type { NavigationProp } from '@react-navigation/native';

export type Routes = {
  Login: undefined;
  Register: undefined;
  Onboarding: undefined;
  Setup: undefined;
  Tabs: undefined;
  Start: { dayId: string };
  Workout: { id: string };
  PlanEditor: { weekday: number };
  Profile: undefined;
};
export type Tabs = { Home: undefined; Plan: undefined; Exercises: undefined; Progress: undefined; Coach: undefined; Admin: undefined };
export type Nav = NavigationProp<Routes>;
