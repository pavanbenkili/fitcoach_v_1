import { Ionicons } from '@expo/vector-icons';
import { Children, createContext, isValidElement, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { tap, useColors } from '../lib/prefs';
import { DelayedLiftLoader, useDelayedBusy } from './ApiLoader';
import { Press, Rise, Swing, useMotionOn } from './motion';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Set when a whole screen is shown inside another one (trainer tabs): no second scroll view. */
export const Embedded = createContext(false);

/** Lets the circular dial stop the page scrolling while a finger drags round the ring. */
export const ScrollLock = createContext<(locked: boolean) => void>(() => {});
export const useScrollLock = () => useContext(ScrollLock);

export function Screen({
  children,
  scroll = true,
  footer,
  onRefresh,
  refreshing = false,
  edges = [],
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  edges?: Edge[];
}) {
  const c = useColors();
  const [locked, setLocked] = useState(false);
  const embedded = useContext(Embedded);
  if (embedded) {
    return (
      <View style={{ gap: 12 }}>
        {children}
        {footer}
      </View>
    );
  }
  return (
    <ScrollLock.Provider value={setLocked}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={edges}>
        <Swing>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {scroll ? (
            <ScrollView
              scrollEnabled={!locked}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 14 }}
              refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} /> : undefined}
            >
              {Children.toArray(children).map((child, i) => (
                <Rise key={isValidElement(child) ? child.key : i} delay={Math.min(i, 3) * 25}>
                  {child}
                </Rise>
              ))}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>{children}</View>
          )}
          {footer ? <View style={{ padding: 16, paddingTop: 8, gap: 8, borderTopWidth: 1, borderColor: c.line }}>{footer}</View> : null}
        </KeyboardAvoidingView>
        </Swing>
      </SafeAreaView>
    </ScrollLock.Provider>
  );
}

export function T({
  children,
  size = 15,
  weight = '400',
  color,
  center,
  style,
  lines,
}: {
  children: ReactNode;
  size?: number;
  weight?: TextStyle['fontWeight'];
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  lines?: number;
}) {
  const c = useColors();
  return (
    <Text numberOfLines={lines} style={[{ fontSize: size, fontWeight: weight, color: color ?? c.ink, textAlign: center ? 'center' : undefined }, style]}>
      {children}
    </Text>
  );
}
export const Muted = (p: Omit<ComponentProps<typeof T>, 'color'>) => {
  const c = useColors();
  return <T size={13} {...p} color={c.muted} />;
};

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const depth = useMotionOn() ? 2 : 1;
  return <View style={[{ backgroundColor: c.surface, borderRadius: 18, padding: 14, borderWidth: 1, borderBottomWidth: depth, borderColor: c.line, gap: 8 }, style]}>{children}</View>;
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>
);

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  busy,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const bg = variant === 'primary' ? c.primary : variant === 'danger' ? c.danger : variant === 'secondary' ? c.soft : 'transparent';
  const fg = variant === 'primary' ? c.onPrimary : variant === 'danger' ? '#fff' : c.ink;
  const raised = useMotionOn() && variant !== 'ghost';
  const [pressed, setPressed] = useState(false);
  const showBusy = useDelayedBusy(!!busy);
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || busy}
      onPress={() => {
        tap();
        onPress();
      }}
      android_ripple={{ color: '#ffffff33' }}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        { borderBottomWidth: raised ? 2 : 0, borderColor: 'rgba(0,0,0,0.28)' },
        { minHeight: 48, borderRadius: 14, paddingHorizontal: 18, backgroundColor: bg, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {showBusy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 15, fontWeight: '700' }}>{title}</Text>
    </Press>
  );
}

export function IconButton({ name, label, onPress, color, active }: { name: IconName; label: string; onPress: () => void; color?: string; active?: boolean }) {
  const c = useColors();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        tap();
        onPress();
      }}
      style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.primary : c.soft }}
    >
      <Ionicons name={name} size={20} color={active ? c.onPrimary : color ?? c.ink} />
    </Press>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={{ minHeight: 40, minWidth: 48, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? c.primary : c.soft }}
    >
      <Text style={{ color: selected ? c.onPrimary : c.ink, fontWeight: '600' }}>{label}</Text>
    </Press>
  );
}
export const Chips = ({ children }: { children: ReactNode }) => <Row style={{ flexWrap: 'wrap', gap: 8 }}>{children}</Row>;

export function Choice({ title, blurb, selected, onPress }: { title: string; blurb: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ selected }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={{ borderRadius: 18, padding: 14, borderWidth: 2, borderColor: selected ? c.primary : c.line, backgroundColor: selected ? c.primarySoft : c.surface }}
    >
      <T size={17} weight="700">{title}</T>
      <Muted>{blurb}</Muted>
    </Press>
  );
}

export function Field({ label, error, style, ...props }: TextInputProps & { label: string; error?: string | null }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="600">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        style={[{ minHeight: 48, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, color: c.ink, backgroundColor: c.soft, borderWidth: 1, borderColor: error ? c.danger : 'transparent' }, style]}
      />
      {error ? <T size={12} color={c.danger}>{error}</T> : null}
    </View>
  );
}

export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  const c = useColors();
  return (
    <View accessibilityRole="alert" style={{ borderRadius: 14, padding: 12, borderWidth: 1, borderColor: tone === 'error' ? c.danger : c.primary }}>
      <T size={14} color={tone === 'error' ? c.danger : c.ink}>{children}</T>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: c.bg }}>
      <DelayedLiftLoader />
    </View>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const c = useColors();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}>
      <View style={{ height: 8, width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color ?? c.primary }} />
    </View>
  );
}

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card style={{ flexGrow: 1, flexBasis: '45%', gap: 2 }}>
      <Muted>{label}</Muted>
      <T size={25} weight="800" style={{ fontVariant: ['tabular-nums'] }}>{value}</T>
    </Card>
  );
}
