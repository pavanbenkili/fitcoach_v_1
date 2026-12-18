'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { applyThemePrefs, getThemePrefs, packThemePrefs } from '@/lib/theme';
import { validateEmail, validateName, validateNewPassword, validatePassword } from '@/lib/validate';
import { PasswordInput } from './PasswordInput';
import { Button, Field, inputClass, Notice, Surface } from './ui';

type RegisterResult = {
  token: string | null;
  pendingApproval: boolean;
  message: string;
};

type FieldErrors = { name?: string; email?: string; password?: string; confirm?: string };

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const { signIn } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<RegisterResult | null>(null);
  const isLogin = mode === 'login';

  function validate(): boolean {
    const next: FieldErrors = {};
    if (!isLogin) {
      const n = validateName(name);
      if (n) next.name = n;
    }
    const e = validateEmail(email);
    if (e) next.email = e;
    if (isLogin) {
      const p = validatePassword(password, { min: 1, label: 'Password' });
      if (p) next.password = p;
    } else {
      const p = validateNewPassword(password, undefined, { label: 'Password' });
      if (p) next.password = p;
      if (!confirm) next.confirm = 'Confirm your password.';
      else if (confirm !== password) next.confirm = 'Passwords do not match.';
    }
    setFields(next);
    return Object.keys(next).length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;
    setBusy(true);
    try {
      if (!isLogin) {
        const res = await api<RegisterResult>('/auth/register', {
          body: {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
          },
        });
        setCreated(res);
        setBusy(false);
        return;
      }

      const res = await api<{ token: string }>('/auth/login', {
        body: { email: email.trim().toLowerCase(), password },
      });
      const me = await signIn(res.token);
      router.replace(me?.profile ? '/dashboard' : '/onboarding');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function continueAfterRegister() {
    if (!created) return;
    setBusy(true);
    try {
      if (created.token) {
        const localPrefs = getThemePrefs();
        const me = await signIn(created.token);
        try {
          await api('/me/theme', {
            method: 'PUT',
            body: {
              theme: localPrefs.mode,
              palette: localPrefs.palette,
              font: localPrefs.font,
              preference: packThemePrefs(localPrefs),
            },
          });
          applyThemePrefs(localPrefs);
        } catch {}
        router.replace(me?.profile ? '/dashboard' : '/onboarding');
        return;
      }
      router.replace('/login');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="animate-rise">
        <h1 className="text-3xl font-semibold sm:text-4xl">Account created</h1>
        <p className="mt-2 text-muted">{created.message}</p>
        <Surface className="mt-6 space-y-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Email</p>
            <p className="font-medium">{email.trim().toLowerCase()}</p>
          </div>
          {created.pendingApproval && (
            <Notice tone="info">
              Your account is inactive until an admin activates it. You can sign in with the password
              you chose after they approve you.
            </Notice>
          )}
          {!created.pendingApproval && (
            <Notice tone="info">You are signed up as admin and can continue now.</Notice>
          )}
        </Surface>
        {error && (
          <div className="mt-4">
            <Notice>{error}</Notice>
          </div>
        )}
        <Button size="lg" className="mt-6 w-full" loading={busy} onClick={continueAfterRegister}>
          {created.token ? 'Continue as admin' : 'Go to sign in'}
        </Button>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <h1 className="text-3xl font-semibold sm:text-4xl">{isLogin ? 'Welcome back' : 'Create your account'}</h1>
      <p className="mt-2 text-muted">
        {isLogin
          ? 'Sign in with the email and password for your account.'
          : 'Choose a password now. An admin must activate your account before you can sign in.'}
      </p>

      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        {!isLogin && (
          <Field label="Your name" htmlFor="name" error={fields.name}>
            <input
              id="name"
              className={inputClass}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fields.name) setFields((f) => ({ ...f, name: undefined }));
              }}
              autoComplete="name"
              maxLength={60}
              aria-invalid={!!fields.name}
            />
          </Field>
        )}
        <Field label="Email" htmlFor="email" error={fields.email}>
          <input
            id="email"
            type="email"
            inputMode="email"
            className={inputClass}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fields.email) setFields((f) => ({ ...f, email: undefined }));
            }}
            autoComplete="email"
            aria-invalid={!!fields.email}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={fields.password}
          hint={!isLogin ? 'At least 8 characters, with letters and a number' : undefined}
        >
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fields.password) setFields((f) => ({ ...f, password: undefined }));
            }}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            aria-invalid={!!fields.password}
          />
        </Field>

        {!isLogin && (
          <Field label="Confirm password" htmlFor="confirm-password" error={fields.confirm}>
            <PasswordInput
              id="confirm-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (fields.confirm) setFields((f) => ({ ...f, confirm: undefined }));
              }}
              autoComplete="new-password"
              aria-invalid={!!fields.confirm}
            />
          </Field>
        )}

        {error && <Notice>{error}</Notice>}

        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {isLogin ? 'Sign in' : 'Create account'}
        </Button>
      </form>

      <p className="mt-6 text-center text-muted">
        {isLogin ? 'New here? ' : 'Already have an account? '}
        <Link href={isLogin ? '/register' : '/login'} className="font-semibold text-primary hover:underline">
          {isLogin ? 'Create an account' : 'Sign in'}
        </Link>
      </p>
    </div>
  );
}
