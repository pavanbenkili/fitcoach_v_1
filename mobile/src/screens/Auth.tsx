import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Muted, Notice, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { validateEmail, validateName, validateNewPassword } from '../lib/validate';
import type { Nav } from '../nav';

export function LoginScreen({ navigation }: { navigation: Nav }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const bad = validateEmail(email) ?? (password ? null : 'Enter your password.');
    if (bad) return setError(bad);
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ token: string }>('/auth/login', { body: { email: email.trim().toLowerCase(), password } });
      await signIn(res.token);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ marginTop: 48, marginBottom: 12 }}>
        <T size={34} weight="800">FitCoach</T>
        <Muted size={16}>Sign in to continue your training.</Muted>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" autoComplete="current-password" onSubmitEditing={submit} />
      <Button title={show ? 'Hide password' : 'Show password'} variant="ghost" onPress={() => setShow(!show)} />
      {error ? <Notice>{error}</Notice> : null}
      <Button title="Sign in" busy={busy} onPress={submit} />
      <Button title="Create an account" variant="secondary" onPress={() => navigation.navigate('Register')} />
    </Screen>
  );
}

export function RegisterScreen({ navigation }: { navigation: Nav }) {
  const { signIn } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const bad =
      validateName(name) ??
      validateEmail(email) ??
      validateNewPassword(password, undefined, { label: 'Password' }) ??
      (password === confirm ? null : 'Passwords do not match.');
    if (bad) return setError(bad);
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ token: string | null; message: string }>('/auth/register', {
        body: { name: name.trim(), email: email.trim().toLowerCase(), password },
      });
      if (res.token) await signIn(res.token);
      else setDone(res.message);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  if (done) {
    return (
      <Screen>
        <Notice tone="info">{done}</Notice>
        <Button title="Back to sign in" onPress={() => navigation.goBack()} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
      <Field label="Confirm password" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" />
      {error ? <Notice>{error}</Notice> : null}
      <Button title="Create account" busy={busy} onPress={submit} />
    </Screen>
  );
}
