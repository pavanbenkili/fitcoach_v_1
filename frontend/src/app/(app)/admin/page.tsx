'use client';

import {
  Activity,
  Dumbbell,
  KeyRound,
  RefreshCw,
  Shield,
  ShieldOff,
  Users,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ContentFade } from '@/components/PageFade';
import { AdminSkeleton } from '@/components/Skeleton';
import { Button, Notice, PageTitle, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import type { ActivityLogItem, AdminUser } from '@/lib/types';

function IconAction({
  label,
  busy,
  onClick,
  children,
  tone = 'default',
}: {
  label: string;
  busy?: boolean;
  onClick: () => void;
  children: ReactNode;
  tone?: 'default' | 'danger' | 'primary';
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={busy}
      onClick={onClick}
      className={cn(
        'grid h-9 w-9 place-items-center rounded-full ring-1 transition active:scale-95 disabled:opacity-50',
        tone === 'primary' && 'bg-primary-soft text-ink ring-primary/30 hover:bg-primary hover:text-on-primary',
        tone === 'danger' && 'bg-soft text-danger ring-line/60 hover:bg-danger-soft',
        tone === 'default' && 'bg-soft text-muted ring-line/60 hover:bg-line/50 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function actionLabel(action: string) {
  return action.replace(/_/g, ' ');
}

type AdminTab = 'users' | 'activity';

export default function AdminPage() {
  const { me } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tempPw, setTempPw] = useState<{ email: string; password: string } | null>(null);
  const [tab, setTab] = useState<AdminTab>('users');

  const load = useCallback(async () => {
    setErr(null);
    setLoading(true);
    try {
      const [u, l] = await Promise.all([
        api<AdminUser[]>('/admin/users'),
        api<ActivityLogItem[]>('/admin/logs?limit=80'),
      ]);
      setUsers(u);
      setLogs(l);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (me?.user.isAdmin) void load();
  }, [me, load]);

  if (!me?.user.isAdmin) {
    return (
      <div className="max-w-xl">
        <Notice>Admin access required.</Notice>
      </div>
    );
  }

  async function patchUser(id: string, body: { isActive?: boolean; isAdmin?: boolean; isTrainer?: boolean }) {
    setBusyId(id);
    setErr(null);
    try {
      const next = await api<AdminUser>(`/admin/users/${id}`, { method: 'PATCH', body });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...next } : u)));
      const l = await api<ActivityLogItem[]>('/admin/logs?limit=80');
      setLogs(l);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(id: string) {
    setBusyId(id);
    setErr(null);
    try {
      const res = await api<{ email: string; temporaryPassword: string }>(`/admin/users/${id}/reset-password`, {
        method: 'POST',
      });
      setTempPw({ email: res.email, password: res.temporaryPassword });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const l = await api<ActivityLogItem[]>('/admin/logs?limit=80');
      setLogs(l);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const nameOf = (id: string | null) => {
    if (!id) return 'System';
    return users.find((u) => u.id === id)?.email ?? id.slice(0, 8);
  };

  if (loading && !users.length) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <PageTitle title="Admin" subtitle="Activate users and manage roles" />
        <AdminSkeleton />
      </div>
    );
  }

  return (
    <ContentFade className="space-y-4 sm:space-y-6">
      <PageTitle title="Admin" subtitle="Activate users and manage roles" />

      {err && <Notice>{err}</Notice>}
      {tempPw && (
        <Surface className="bg-primary-soft ring-1 ring-primary/30">
          <p className="text-sm font-semibold">Temporary password for {tempPw.email}</p>
          <p className="num mt-2 break-all text-lg font-semibold">{tempPw.password}</p>
          <p className="mt-1 text-xs text-muted">Shown once — share it securely, then dismiss.</p>
          <Button size="sm" className="mt-3" variant="secondary" onClick={() => setTempPw(null)}>
            Dismiss
          </Button>
        </Surface>
      )}

      {/* Switch Users / Activity — only one table visible at a time */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 rounded-full bg-soft p-1">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition',
              tab === 'users' ? 'btn-3d-secondary text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <Users className="h-4 w-4" aria-hidden />
            Users
          </button>
          <button
            type="button"
            onClick={() => setTab('activity')}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition',
              tab === 'activity' ? 'btn-3d-secondary text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <Activity className="h-4 w-4" aria-hidden />
            Activity
          </button>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-soft text-muted"
          aria-label="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {tab === 'users' ? (
        <>
          <p className="text-sm text-muted">{users.length} accounts</p>
          <ul className="space-y-3">
            {users.map((u) => {
              const busy = busyId === u.id;
              return (
                <li key={u.id}>
                  <Surface className="flex items-center gap-3 p-3 sm:p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-semibold">{u.name}</p>
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                            u.isActive ? 'bg-primary-soft text-ink' : 'bg-soft text-muted',
                          )}
                        >
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                        {u.isTrainer && (
                          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-black">
                            Trainer
                          </span>
                        )}
                        {u.isAdmin && (
                          <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold text-muted">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-muted">{u.email}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <IconAction
                        label={u.isActive ? 'Deactivate user' : 'Activate user'}
                        busy={busy}
                        tone={u.isActive ? 'danger' : 'primary'}
                        onClick={() => void patchUser(u.id, { isActive: !u.isActive })}
                      >
                        {u.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                      </IconAction>
                      <IconAction
                        label={u.isAdmin ? 'Remove admin' : 'Make admin'}
                        busy={busy}
                        onClick={() => void patchUser(u.id, { isAdmin: !u.isAdmin })}
                      >
                        {u.isAdmin ? <ShieldOff className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                      </IconAction>
                      <IconAction
                        label={u.isTrainer ? 'Remove trainer access' : 'Give trainer access'}
                        busy={busy}
                        tone={u.isTrainer ? 'primary' : 'default'}
                        onClick={() => void patchUser(u.id, { isTrainer: !u.isTrainer })}
                      >
                        <Dumbbell className="h-4 w-4" />
                      </IconAction>
                      <IconAction
                        label="Reset password"
                        busy={busy}
                        onClick={() => void resetPassword(u.id)}
                      >
                        <KeyRound className="h-4 w-4" />
                      </IconAction>
                    </div>
                  </Surface>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">Login, password, and admin actions</p>
          <ul className="space-y-2">
            {logs.length === 0 ? (
              <Surface>
                <p className="text-center text-sm text-muted">No logs yet.</p>
              </Surface>
            ) : (
              logs.map((log) => (
                <Surface key={log.id} className="space-y-1 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium capitalize">{actionLabel(log.action)}</p>
                    <p className="num text-[11px] text-muted">{new Date(log.createdAt).toLocaleString()}</p>
                  </div>
                  <p className="text-xs text-muted">
                    {nameOf(log.actorUserId)}
                    {log.targetUserId && log.targetUserId !== log.actorUserId
                      ? ` → ${nameOf(log.targetUserId)}`
                      : ''}
                  </p>
                  {log.detail ? <p className="text-sm text-muted">{log.detail}</p> : null}
                </Surface>
              ))
            )}
          </ul>
        </>
      )}
    </ContentFade>
  );
}
