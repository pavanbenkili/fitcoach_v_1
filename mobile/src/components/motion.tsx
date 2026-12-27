import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { usePrefs } from '../lib/prefs';

/** 3D motion is off in power saving mode and when the phone asks for reduced motion. */
export function useMotionOn() {
  const { prefs } = usePrefs();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return !prefs.powerSave && !reduce;
}

const spring = (v: Animated.Value, toValue: number, delay = 0) => Animated.spring(v, { toValue, delay, speed: 12, bounciness: 7, useNativeDriver: true });

/** A block that tips up into place, like a card being stood on the table. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const on = useMotionOn();
  const v = useRef(new Animated.Value(on ? 0 : 1)).current;
  useEffect(() => {
    if (!on) return v.setValue(1);
    const a = spring(v, 1, delay);
    a.start();
    return () => a.stop();
  }, [on, delay, v]);
  return (
    <Animated.View
      style={[
        style,
        on && {
          opacity: v.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [
            { perspective: 900 },
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
            { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['-42deg', '0deg'] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Screen transition: the page swings in like a turning panel each time it comes into view. */
export function Swing({ children }: { children: ReactNode }) {
  const on = useMotionOn();
  const v = useRef(new Animated.Value(1)).current;
  useFocusEffect(
    useCallback(() => {
      if (!on) return v.setValue(1);
      v.setValue(0);
      const a = Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true });
      a.start();
      return () => {
        a.stop();
        v.setValue(1);
      };
    }, [on, v]),
  );
  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }),
        transform: [
          { perspective: 1200 },
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [70, 0] }) },
          { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: ['-24deg', '0deg'] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** Flips round whenever `on` or `flipKey` changes (timer phase, tab selected). */
export function Flip({ children, flipKey }: { children: ReactNode; flipKey: string }) {
  const on = useMotionOn();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) return v.setValue(1);
    v.setValue(0);
    const a = spring(v, 1);
    a.start();
    return () => a.stop();
  }, [flipKey, on, v]);
  return (
    <Animated.View style={{ transform: [{ perspective: 900 }, { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '0deg'] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Slow 3D rocking while something is running. */
export function Float({ children, active }: { children: ReactNode; active: boolean }) {
  const on = useMotionOn() && active;
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return v.setValue(0);
    const to = (toValue: number) => Animated.timing(v, { toValue, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const a = Animated.loop(Animated.sequence([to(1), to(-1), to(0)]));
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [on, v]);
  return (
    <Animated.View
      style={{
        transform: [
          { perspective: 800 },
          { rotateX: v.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) },
          { rotateY: v.interpolate({ inputRange: [-1, 1], outputRange: ['7deg', '-7deg'] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** Spins a few turns and lands: the finish medal. */
export function Spin({ children }: { children: ReactNode }) {
  const on = useMotionOn();
  const v = useRef(new Animated.Value(on ? 0 : 1)).current;
  useEffect(() => {
    if (!on) return v.setValue(1);
    const a = Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [on, v]);
  return (
    <Animated.View
      style={{
        transform: [
          { perspective: 700 },
          { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '1080deg'] }) },
          { scale: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.2, 1.2, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

const APressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that tilts back and sinks under the finger. */
export function Press({ style, onPressIn, onPressOut, ...props }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const on = useMotionOn();
  const v = useRef(new Animated.Value(0)).current;
  return (
    <APressable
      {...props}
      onPressIn={(e) => {
        if (on) spring(v, 1).start();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        spring(v, 0).start();
        onPressOut?.(e);
      }}
      style={[
        style,
        {
          transform: [
            { perspective: 700 },
            { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '16deg'] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) },
          ],
        },
      ]}
    />
  );
}
