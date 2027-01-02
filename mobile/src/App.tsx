import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Button, IconButton, Loading, Notice, type IconName } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { PrefsProvider, usePrefs } from './lib/prefs';
import type { Nav, Routes, Tabs } from './nav';
import { ApiLoader } from './components/ApiLoader';
import { AdminScreen } from './screens/Admin';
import { CoachScreen } from './screens/Coach';
import { FocusScreen } from './screens/Focus';
import { TrainerScreen } from './screens/Trainer';
import { ExercisesScreen } from './screens/Exercises';
import { HomeScreen } from './screens/Home';
import { LoginScreen, RegisterScreen } from './screens/Auth';
import { OnboardingScreen } from './screens/Onboarding';
import { PlanEditorScreen } from './screens/PlanEditor';
import { PlanScreen } from './screens/Plan';
import { ProfileScreen } from './screens/Profile';
import { ProgressScreen } from './screens/Progress';
import { StartScreen } from './screens/Start';
import { WorkoutScreen } from './screens/Workout';

const Stack = createNativeStackNavigator<Routes>();
const Tab = createBottomTabNavigator<Tabs>();

const ICONS: Record<keyof Tabs, IconName> = { Home: 'home', Plan: 'calendar', Exercises: 'barbell', Progress: 'stats-chart', Coach: 'chatbubbles', Admin: 'shield-checkmark', Trainer: 'people' };

function MainTabs({ navigation }: { navigation: Nav }) {
  const { colors: c } = usePrefs();
  const { me } = useAuth();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        animation: 'none',
        headerStyle: { backgroundColor: c.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '800', fontSize: 20 },
        headerRight: () => (
          <View style={{ marginRight: 12 }}>
            <IconButton name="person" label="Profile" onPress={() => navigation.navigate('Profile')} />
          </View>
        ),
        tabBarIcon: ({ color, size, focused }) => (
          <View style={{ backgroundColor: focused ? c.primarySoft : 'transparent', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Ionicons name={ICONS[route.name]} size={focused ? size + 1 : size} color={color} />
          </View>
        ),
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
        tabBarHideOnKeyboard: true,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home', headerTitle: 'FitCoach' }} />
      <Tab.Screen name="Plan" component={PlanScreen} />
      <Tab.Screen name="Exercises" component={ExercisesScreen} options={{ title: 'Library' }} />
      <Tab.Screen name="Progress" component={ProgressScreen} />
      <Tab.Screen name="Coach" component={CoachScreen} />
      {me?.user.isTrainer ? <Tab.Screen name="Trainer" component={TrainerScreen} /> : null}
      {me?.user.isAdmin ? <Tab.Screen name="Admin" component={AdminScreen} /> : null}
    </Tab.Navigator>
  );
}

function Root() {
  const { me, loading, error, refresh, signOut } = useAuth();
  const { colors: c, dark, prefs } = usePrefs();
  const base = dark ? DarkTheme : DefaultTheme;

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  if (loading) return <Loading />;
  if (!me && error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: c.bg }}>
        <Notice>{error}</Notice>
        <Button title="Try again" onPress={() => void refresh()} />
        <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
      </View>
    );
  }
  return (
    <NavigationContainer theme={{ ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.ink, primary: c.primary, border: c.line } }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack.Navigator screenOptions={{ animation: prefs.powerSave ? 'none' : 'fade', headerShadowVisible: false }}>
        {!me ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Create account' }} />
          </>
        ) : !me.profile ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ title: 'Set up FitCoach' }} />
        ) : (
          <>
            <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="Start" component={StartScreen} options={{ title: 'Start workout' }} />
            <Stack.Screen name="Workout" component={WorkoutScreen} options={{ title: 'Workout' }} />
            <Stack.Screen name="PlanEditor" component={PlanEditorScreen} options={{ title: 'Edit day' }} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="Setup" component={OnboardingScreen} options={{ title: 'Your setup' }} />
            <Stack.Screen name="Focus" component={FocusScreen} options={{ title: 'Live workout' }} />
            <Stack.Screen name="TraineeExercises" component={ExercisesScreen} options={{ title: 'Their exercises' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <AuthProvider>
          <Root />
          <ApiLoader />
        </AuthProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
