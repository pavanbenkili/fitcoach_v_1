import { useState } from 'react';
import { Switch, View } from 'react-native';
import { TrainerLink } from '../components/TrainerLink';
import { Button, Card, Chip, Chips, Field, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { capitalize, goalTitle } from '../lib/format';
import { PALETTES } from '../lib/palettes';
import { usePrefs, type Palette } from '../lib/prefs';
import { validateNewPassword } from '../lib/validate';
import type { Nav } from '../nav';

export function ProfileScreen({ navigation }: { navigation: Nav }) {
  const { me, signOut } = useAuth();
  const { prefs, set, colors: c } = usePrefs();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const p = me?.profile;

  async function changePassword() {
    const bad = current ? validateNewPassword(next, current) : 'Enter your current password.';
    if (bad) return setMsg({ tone: 'error', text: bad });
    setBusy(true);
    try {
      await api('/auth/password', { method: 'PUT', body: { currentPassword: current, newPassword: next } });
      setMsg({ tone: 'info', text: 'Password updated.' });
      setCurrent('');
      setNext('');
    } catch (e) {
      setMsg({ tone: 'error', text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <Screen edges={['bottom']}>
      <T size={24} weight="800">{me?.user.name}</T>
      <Muted>{me?.user.email}</Muted>

      <TrainerLink />

      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <T weight="800">Power saving mode</T>
            <Muted>Black background, no animations, a simple once-a-second timer. The screen may sleep between sets.</Muted>
          </View>
          <Switch accessibilityLabel="Power saving mode" value={prefs.powerSave} onValueChange={(powerSave) => set({ powerSave })} trackColor={{ true: c.primary, false: c.line }} />
        </Row>
      </Card>

      <Card>
        <T weight="800">Appearance</T>
        <Chips>
          {(['system', 'light', 'dark'] as const).map((m) => <Chip key={m} label={capitalize(m)} selected={prefs.mode === m} onPress={() => set({ mode: m })} />)}
        </Chips>
        <Chips>
          {(Object.keys(PALETTES) as Palette[]).map((k) => <Chip key={k} label={capitalize(k)} selected={prefs.palette === k} onPress={() => set({ palette: k })} />)}
        </Chips>
      </Card>

      <Card>
        <T weight="800">Workout picker</T>
        <Muted>Choose the number editor that feels most comfortable.</Muted>
        <Chips>
          {(['right', 'bottom', 'center'] as const).map(mode => <Chip key={mode} label={mode === 'right' ? 'Right arc' : mode === 'bottom' ? 'Bottom sheet' : 'Center popup'} selected={prefs.pickerStyle === mode} onPress={() => set({ pickerStyle: mode })} />)}
        </Chips>
      </Card>

      {p ? (
        <Card>
          <T weight="800">Your setup</T>
          <Muted>{goalTitle(p.goal)} · {capitalize(p.experience)}</Muted>
          <Muted>{p.daysPerWeek} days a week · {p.sessionMinutes} min · {p.location === 'gym' ? 'Gym' : 'Home'}</Muted>
          <Muted>{Math.round(p.heightCm)} cm · {p.weightKg} kg</Muted>
          {me?.trainingNow ? null : <Button title="Edit setup" variant="secondary" onPress={() => navigation.navigate('Setup')} />}
        </Card>
      ) : null}

      <Card>
        <T weight="800">Change password</T>
        <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" />
        <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" />
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <Button title="Update password" busy={busy} onPress={changePassword} />
      </Card>

      <Button title="Sign out" variant="danger" icon="log-out-outline" onPress={() => void signOut()} />
    </Screen>
  );
}
