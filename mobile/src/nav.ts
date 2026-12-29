import type { NavigationProp } from '@react-navigation/native';

export type Routes = {
  Login: undefined;
  Register: undefined;
  Onboarding: undefined;
  Setup: { as?: string } | undefined;
  Focus: { id: string };
  TraineeExercises: { as: string };
  Tabs: undefined;
  Start: { dayId: string };
  Workout: { id: string };
  PlanEditor: { weekday: number; as?: string };
  Profile: undefined;
};
export type Tabs = { Home: undefined; Plan: undefined; Exercises: undefined; Progress: undefined; Coach: undefined; Trainer: undefined; Admin: undefined };
export type Nav = NavigationProp<Routes>;
