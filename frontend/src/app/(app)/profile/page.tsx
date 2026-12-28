'use client';

import { TrainerLink } from '@/components/TrainerLink';
import { KeyRound, PenLine, Pencil, Shield } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AppearancePanel } from '@/components/AppearancePanel';
import { PasswordInput } from '@/components/PasswordInput';
import { Button, Field, Notice, PageTitle, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { capitalize, goalTitle } from '@/lib/format';
import { validateNewPassword, validatePassword } from '@/lib/validate';

export default function ProfilePage() {
  const { me } = useAuth();
  const router = useRouter();
  const p = me?.profile;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErr, setFieldErr] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  if (!me || !p) return null;

  const rows: [string, string][] = [
    ['Goal', goalTitle(p.goal)],
    ['Level', capitalize(p.experience)],
    ['Schedule', `${p.daysPerWeek} days a week, ${p.sessionMinutes} min`],
    ['Training at', p.location === 'gym' ? 'The gym' : 'Home'],
    ['Equipment', `${me.equipment.length} types`],
    ['Height', `${Math.round(p.heightCm)} cm`],
    ['Weight', `${Math.round(p.weightKg * 10) / 10} kg`],
    ['Avoiding', p.injuries.length ? p.injuries.map(capitalize).join(', ') : 'Nothing'],
  ];

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    const nextErr: { current?: string; next?: string; confirm?: string } = {};
    const cur = validatePassword(currentPassword, { label: 'Current password' });
    if (cur) nextErr.current = cur;
    const neu = validateNewPassword(newPassword, currentPassword);
    if (neu) nextErr.next = neu;
    if (!confirmPassword) nextErr.confirm = 'Confirm your new password.';
    else if (confirmPassword !== newPassword) nextErr.confirm = 'Passwords do not match.';
    setFieldErr(nextErr);
    if (Object.keys(nextErr).length) return;

    setPwBusy(true);
    try {
      await api('/auth/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFieldErr({});
      setPwMsg('Password updated.');
    } catch (err) {
      setPwErr((err as Error).message);
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageTitle
        title={me.user.name}
        subtitle={`${me.user.email}${me.user.isAdmin ? ' · Admin' : ''}`}
      />

      {me.user.isAdmin && (
        <Link
          href="/admin"
          className="flex items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3 ring-1 ring-primary/30"
        >
          <Shield className="h-5 w-5 text-primary" aria-hidden />
          <div>
            <p className="font-semibold">Admin panel</p>
            <p className="text-xs text-muted">Users, activation, and activity logs</p>
          </div>
        </Link>
      )}

      <TrainerLink />

      <Surface>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Your setup</h2>
          {!me.trainingNow && (
            <Link href="/onboarding" className="inline-flex h-9 items-center gap-2 rounded-full bg-soft px-4 text-sm font-semibold hover:bg-line/70">
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </Link>
          )}
        </div>
        <dl className="divide-y divide-line/60">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {!me.trainingNow && (
          <Button variant="secondary" className="mt-3" onClick={() => router.push('/plan?design=1')} icon={<PenLine className="h-4 w-4" aria-hidden />}>
            Design my plan
          </Button>
        )}
      </Surface>

      <Surface>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <KeyRound className="h-4 w-4" aria-hidden /> Change password
        </h2>
        <p className="mt-1 text-sm text-muted">Use this after signing in with a temporary password.</p>
        <form onSubmit={changePassword} className="mt-4 space-y-3" noValidate>
          <Field label="Current password" htmlFor="current-password" error={fieldErr.current}>
            <PasswordInput
              id="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (fieldErr.current) setFieldErr((f) => ({ ...f, current: undefined }));
              }}
              autoComplete="current-password"
              aria-invalid={!!fieldErr.current}
            />
          </Field>
          <Field
            label="New password"
            htmlFor="new-password"
            hint="At least 8 characters, with letters and a number"
            error={fieldErr.next}
          >
            <PasswordInput
              id="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErr.next) setFieldErr((f) => ({ ...f, next: undefined }));
              }}
              autoComplete="new-password"
              aria-invalid={!!fieldErr.next}
            />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm-password" error={fieldErr.confirm}>
            <PasswordInput
              id="confirm-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErr.confirm) setFieldErr((f) => ({ ...f, confirm: undefined }));
              }}
              autoComplete="new-password"
              aria-invalid={!!fieldErr.confirm}
            />
          </Field>
          {pwErr && <Notice>{pwErr}</Notice>}
          {pwMsg && <Notice tone="info">{pwMsg}</Notice>}
          <Button type="submit" loading={pwBusy}>Update password</Button>
        </form>
      </Surface>

      <Surface>
        <AppearancePanel />
      </Surface>
    </div>
  );
}
