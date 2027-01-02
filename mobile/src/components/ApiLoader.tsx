import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Modal, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { activity, LOADER_DELAY_MS } from '../lib/activity';
import { usePrefs } from '../lib/prefs';

export function LiftLoader({ label = 'Loading…' }: { label?: string }) {
  const { colors: c, prefs } = usePrefs();
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    phase.setValue(0);
    if (prefs.powerSave) return;
    const animation = Animated.loop(Animated.timing(phase, { toValue: 1, duration: 1450, easing: Easing.linear, useNativeDriver: true }));
    animation.start();
    return () => animation.stop();
  }, [phase, prefs.powerSave]);
  const rotate = phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const translateY = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [5, -6, 5] });
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ alignItems: 'center', gap: 15 }}>
    <View style={{ width: 90, height: 90, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', transform: [{ rotate }] }}>
        <Svg width={90} height={90}>
          <Circle cx={45} cy={45} r={35} stroke={c.line} strokeWidth={5} fill="none"/>
          <Path d="M 10 45 A 35 35 0 0 1 80 45" stroke={c.primary} strokeWidth={5} strokeLinecap="round" fill="none"/>
          <Circle cx={80} cy={45} r={3} fill={c.primary}/>
        </Svg>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateY }] }}><Ionicons name="barbell" color={c.primary} size={34}/></Animated.View>
    </View>
    <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{label}</Text>
  </View>;
}

// For non-API loading states (e.g. a silent report fetch or device hydration).
export function useDelayedBusy(busy: boolean) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setVisible(false);
    if (!busy) return;
    const timer = setTimeout(() => setVisible(true), LOADER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [busy]);
  return busy && visible;
}

export function DelayedLiftLoader({ label }: { label?: string }) {
  const visible = useDelayedBusy(true);
  const popupLabel = useSyncExternalStore(activity.subscribe, activity.getSnapshot);
  // Avoid stacking an inline barbell loader behind the global popup.
  return visible && !popupLabel ? <LiftLoader label={label}/> : null;
}

export function ApiLoader() {
  const label = useSyncExternalStore(activity.subscribe, activity.getSnapshot);
  const { colors: c } = usePrefs();
  // The activity store only exposes a request after its own two-second timer.
  if (!label) return null;
  return <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
    <View style={{ flex: 1, backgroundColor: '#00000099', alignItems: 'center', justifyContent: 'center' }}>
      <View accessibilityViewIsModal style={{ minWidth: 206, maxWidth: '85%', padding: 24, borderRadius: 24, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, elevation: 12 }}>
        <LiftLoader label={label}/>
        <Text style={{ color: c.muted, fontSize: 12, textAlign:'center', marginTop: 7 }}>Please wait…</Text>
      </View>
    </View>
  </Modal>;
}
