import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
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

const ICONS: Record<keyof Tabs, IconName> = { Home: 'home-outline', Plan: 'calendar-outline', Exercises: 'barbell-outline', Progress: 'stats-chart-outline', Coach: 'chatbubble-outline', Admin: 'shield-checkmark-outline', Trainer: 'people-outline' };
const LABELS: Record<keyof Tabs, string> = { Home:'Home', Plan:'Plan', Exercises:'Library', Progress:'Progress', Coach:'Coach', Admin:'Admin', Trainer:'Trainer' };

/** Explicit icon slots avoid the default tab bar clipping larger glyphs. */
function ForgeTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors:c } = usePrefs();
  const { bottom } = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  if (keyboard) return null;
  const overflow = state.routes.length * 66 > width - 24;
  const tabs = state.routes.map((route,index) => {
    const selected = state.index === index;
    const name = route.name as keyof Tabs;
    const label = LABELS[name] ?? route.name;
    return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={descriptors[route.key].options.tabBarAccessibilityLabel ?? label}
      onPress={() => { const event = navigation.emit({type:'tabPress',target:route.key,canPreventDefault:true}); if (!selected && !event.defaultPrevented) navigation.navigate(route.name,route.params); }}
      onLongPress={() => navigation.emit({type:'tabLongPress',target:route.key})}
      style={{flex:overflow?undefined:1,width:overflow?72:undefined,minHeight:62,alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:2}}>
      <View style={{height:36,width:48,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:selected?c.primarySoft:'transparent'}}>
        <Ionicons name={ICONS[name]} size={24} color={selected?c.primary:c.muted} style={{width:30,height:32,lineHeight:30,textAlign:'center'}}/>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={{fontSize:11,fontWeight:selected?'800':'500',color:selected?c.primary:c.muted,textAlign:'center'}}>{label}</Text>
      <View style={{height:3,width:18,borderRadius:3,backgroundColor:selected?c.primary:'transparent'}}/>
    </Pressable>;
  });
  return <View style={{backgroundColor:c.bg,paddingHorizontal:10,paddingTop:6,paddingBottom:Math.max(bottom,8)}}>
    <View style={{backgroundColor:c.surface,borderWidth:1,borderColor:c.line,borderRadius:20,paddingHorizontal:4,paddingVertical:4,elevation:4}}>
      {overflow?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{alignItems:'center'}}>{tabs}</ScrollView>:<View style={{flexDirection:'row',alignItems:'center'}}>{tabs}</View>}
    </View>
  </View>;
}

function MainTabs({ navigation }: { navigation: Nav }) {
  const { colors: c } = usePrefs();
  const { me } = useAuth();
  return (
    <Tab.Navigator
      tabBar={props => <ForgeTabBar {...props}/>}
      screenOptions={{
        animation: 'none',
        headerStyle: { backgroundColor: c.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '800', fontSize: 20 },
        headerRight: () => (
          <View style={{ marginRight: 12 }}>
            <IconButton name="person" label="Profile" onPress={() => navigation.navigate('Profile')} />
          </View>
        ),
      }}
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
