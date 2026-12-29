import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { Press, Rise, useMotionOn } from '../components/motion';
import { Button, Card, IconButton, Muted, Notice, Row, Screen, Stat, T, Loading } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFetch } from '../lib/hooks';
import { useColors } from '../lib/prefs';
import type { ActivityLogItem, AdminUser } from '../lib/types';

type Tab = 'users' | 'activity';

/** Two-way switch with a pill that slides between the choices. */
function Segmented({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const c = useColors();
  const on = useMotionOn();
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const to = tab === 'users' ? 0 : width / 2;
  useEffect(() => {
    if (!on) return x.setValue(to);
    Animated.spring(x, { toValue: to, speed: 14, bounciness: 8, useNativeDriver: true }).start();
  }, [to, on, x]);
  return (
    <View style={{ flex: 1, borderRadius: 999, backgroundColor: c.soft, padding: 4 }}>
      <View style={{ flexDirection: 'row' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: width / 2, borderRadius: 999, backgroundColor: c.surface, borderBottomWidth: 3, borderColor: c.line, transform: [{ translateX: x }] }} />
        {(['users', 'activity'] as const).map((t) => (
          <Press key={t} accessibilityRole="tab" accessibilityLabel={t === 'users' ? 'Users' : 'Activity'} accessibilityState={{ selected: tab === t }} onPress={() => onChange(t)} style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
            <T weight="700" color={tab === t ? c.ink : c.muted}>{t === 'users' ? 'Users' : 'Activity'}</T>
          </Press>
        ))}
      </View>
    </View>
  );
}

const Badge = ({ label, bg }: { label: string; bg: string }) => (
  <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: bg }}>
    <T size={11} weight="700">{label}</T>
  </View>
);

export function AdminScreen() {
  const c = useColors();
  const { me, refresh } = useAuth();
  const users = useFetch<AdminUser[]>('/admin/users');
  const logs = useFetch<ActivityLogItem[]>('/admin/logs?limit=80');
  const [tab, setTab] = useState<Tab>('users');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [temp, setTemp] = useState<{ email: string; temporaryPassword: string } | null>(null);
  const [asking, setAsking] = useState<{ id: string; text: string; run: () => Promise<unknown> } | null>(null);

  const list = users.data ?? [];
  const reload = () => {
    void users.reload();
    void logs.reload();
  };

  async function run(id: string, action: () => Promise<unknown>) {
    setAsking(null);
    setBusyId(id);
    setError(null);
    try {
      await action();
      reload();
      // Changing your own role must update the tabs straight away.
      if (id === me?.user.id) await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusyId(null);
  }

  const patch = (id: string, body: { isActive?: boolean; isAdmin?: boolean; isTrainer?: boolean }) => () => api(`/admin/users/${id}`, { method: 'PATCH', body });
  const nameOf = (id: string | null) => (id ? list.find((u) => u.id === id)?.email ?? id.slice(0, 8) : 'System');

  if (!users.data && users.loading) return <Loading />;

  return (
    <Screen onRefresh={reload}>
      {users.error || error ? <Notice>{error ?? users.error}</Notice> : null}

      {temp ? (
        <Card style={{ borderColor: c.primary }}>
          <T weight="700">Temporary password for {temp.email}</T>
          <Text selectable style={{ fontSize: 22, fontWeight: '800', color: c.ink }}>{temp.temporaryPassword}</Text>
          <Muted>Shown once. Press and hold to copy it, share it safely, then close.</Muted>
          <Button title="Close" variant="secondary" onPress={() => setTemp(null)} />
        </Card>
      ) : null}

      <Row style={{ gap: 10 }}>
        <Stat label="Accounts" value={list.length} />
        <Stat label="Active" value={list.filter((u) => u.isActive).length} />
      </Row>

      <Row>
        <Segmented tab={tab} onChange={setTab} />
        <IconButton name="refresh" label="Refresh" onPress={reload} />
      </Row>

      {tab === 'users'
        ? list.map((u, i) => (
            <Rise key={u.id} delay={Math.min(i, 8) * 60}>
              <Card>
                <Row>
                  <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary }}>
                    <T size={18} weight="800" color={c.onPrimary}>{u.name.slice(0, 1).toUpperCase()}</T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T weight="700" lines={1}>{u.name}</T>
                    <Muted lines={1}>{u.email}</Muted>
                    <Row style={{ gap: 6 }}>
                      <Badge label={u.isActive ? 'Active' : 'Inactive'} bg={u.isActive ? c.primarySoft : c.soft} />
                      {u.isAdmin ? <Badge label="Admin" bg={c.soft} /> : null}
                      {u.isTrainer ? <Badge label="Trainer" bg={c.primarySoft} /> : null}
                    </Row>
                  </View>
                </Row>
                {asking?.id === u.id ? (
                  <>
                    <T weight="700">{asking.text}</T>
                    <Row>
                      <Button title="Yes" style={{ flex: 1 }} onPress={() => void run(u.id, asking.run)} />
                      <Button title="No" variant="secondary" style={{ flex: 1 }} onPress={() => setAsking(null)} />
                    </Row>
                  </>
                ) : (
                  <Row style={{ justifyContent: 'flex-end' }}>
                    {busyId === u.id ? <Muted>Saving…</Muted> : null}
                    <IconButton
                      name={u.isActive ? 'person-remove' : 'person-add'}
                      label={`${u.isActive ? 'Deactivate' : 'Activate'} ${u.email}`}
                      color={u.isActive ? c.danger : c.primary}
                      onPress={() =>
                        u.isActive
                          ? setAsking({ id: u.id, text: 'Deactivate this user?', run: patch(u.id, { isActive: false }) })
                          : void run(u.id, patch(u.id, { isActive: true }))
                      }
                    />
                    <IconButton
                      name={u.isAdmin ? 'shield' : 'shield-outline'}
                      label={`${u.isAdmin ? 'Remove admin from' : 'Make admin'} ${u.email}`}
                      onPress={() => setAsking({ id: u.id, text: u.isAdmin ? 'Remove admin rights?' : 'Make this user an admin?', run: patch(u.id, { isAdmin: !u.isAdmin }) })}
                    />
                    <IconButton
                      name={u.isTrainer ? 'barbell' : 'barbell-outline'}
                      label={`${u.isTrainer ? 'Remove trainer access from' : 'Give trainer access to'} ${u.email}`}
                      onPress={() => setAsking({ id: u.id, text: u.isTrainer ? 'Remove trainer access?' : 'Make this user a trainer?', run: patch(u.id, { isTrainer: !u.isTrainer }) })}
                    />
                    <IconButton
                      name="key"
                      label={`Reset password of ${u.email}`}
                      onPress={() =>
                        setAsking({
                          id: u.id,
                          text: 'Reset this password?',
                          run: async () => setTemp(await api(`/admin/users/${u.id}/reset-password`, { method: 'POST' })),
                        })
                      }
                    />
                  </Row>
                )}
              </Card>
            </Rise>
          ))
        : (logs.data ?? []).map((log, i) => (
            <Rise key={log.id} delay={Math.min(i, 8) * 60}>
              <Card style={{ gap: 2 }}>
                <T weight="700">{log.action.replace(/_/g, ' ')}</T>
                <Muted>
                  {nameOf(log.actorUserId)}
                  {log.targetUserId && log.targetUserId !== log.actorUserId ? ` → ${nameOf(log.targetUserId)}` : ''}
                </Muted>
                {log.detail ? <Muted>{log.detail}</Muted> : null}
                <Muted size={11}>{new Date(log.createdAt).toLocaleString()}</Muted>
              </Card>
            </Rise>
          ))}
      {tab === 'activity' && logs.data?.length === 0 ? <Muted center>No logs yet.</Muted> : null}
    </Screen>
  );
}
