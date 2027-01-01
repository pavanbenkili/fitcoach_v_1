import { useDelayedBusy } from '../components/ApiLoader';
import { Swing } from '../components/motion';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Button, Muted, Notice, Row, T } from '../components/ui';
import { api } from '../lib/api';
import { useFetch } from '../lib/hooks';
import { useColors } from '../lib/prefs';
import type { ChatMessage, Proposal } from '../lib/types';

const SUGGESTIONS = ['How did my week go?', 'Make my workouts shorter', 'Which exercises should I add weight to?', 'I have a sore knee, adjust my plan'];

/** Replies use light markdown; show it as plain readable text. */
const plain = (s: string) => s.replace(/\*\*(.*?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, '• ');

export function CoachScreen() {
  const c = useColors();
  const history = useFetch<ChatMessage[]>('/agent/messages');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const showSending = useDelayedBusy(sending);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (history.data) setMessages(history.data);
  }, [history.data]);

  async function send(content: string) {
    const msg = content.trim();
    if (!msg || sending) return;
    setError(null);
    setText('');
    setSending(true);
    setMessages((m) => [...m, { id: `tmp-${Date.now()}`, role: 'user', content: msg, createdAt: new Date().toISOString(), proposals: [] }]);
    try {
      const res = await api<{ message: ChatMessage }>('/agent/chat', { body: { message: msg } });
      setMessages((m) => [...m, res.message]);
    } catch (e) {
      setError((e as Error).message);
    }
    setSending(false);
  }

  async function decide(p: Proposal, action: 'apply' | 'dismiss') {
    setBusy(p.id);
    setError(null);
    try {
      const updated = await api<Proposal>(`/agent/proposals/${p.id}/${action}`, { method: 'POST' });
      setMessages((all) => all.map((m) => ({ ...m, proposals: m.proposals.map((x) => (x.id === p.id ? updated : x)) })));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  }

  async function clear() {
    try {
      await api('/agent/messages', { method: 'DELETE' });
      setMessages([]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Swing>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 10 }} onContentSizeChange={() => scroll.current?.scrollToEnd()}>
        {history.error ? <Notice>{history.error}</Notice> : null}
        {!messages.length && !history.loading ? (
          <>
            <T size={20} weight="800">Your coach knows your plan and history</T>
            <Muted>Changes to your plan always need your OK.</Muted>
            {SUGGESTIONS.map((s) => <Button key={s} title={s} variant="secondary" onPress={() => void send(s)} />)}
          </>
        ) : (
          <Button title="Clear chat" variant="ghost" icon="trash-outline" onPress={() => void clear()} />
        )}
        {messages.map((m) => (
          <View key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', gap: 8 }}>
            <View style={{ borderRadius: 18, padding: 12, backgroundColor: m.role === 'user' ? c.primary : c.surface }}>
              <T color={m.role === 'user' ? c.onPrimary : c.ink} style={{ lineHeight: 21 }}>{plain(m.content)}</T>
            </View>
            {m.proposals.map((p) => (
              <View key={p.id} style={{ borderRadius: 18, padding: 12, gap: 8, backgroundColor: c.primarySoft }}>
                <T weight="800">{p.summary}</T>
                {p.lines.map((l, i) => <T key={i}>• {l}</T>)}
                {p.status === 'pending' ? (
                  <Row>
                    <Button title="Apply changes" busy={busy === p.id} onPress={() => void decide(p, 'apply')} />
                    <Button title="Not now" variant="secondary" disabled={busy === p.id} onPress={() => void decide(p, 'dismiss')} />
                  </Row>
                ) : (
                  <Muted>{p.status === 'applied' ? 'Applied to your plan' : 'Dismissed'}</Muted>
                )}
              </View>
            ))}
          </View>
        ))}
        {showSending ? <ActivityIndicator color={c.primary} /> : null}
      </ScrollView>
      {error ? <View style={{ paddingHorizontal: 12 }}><Notice>{error}</Notice></View> : null}
      <Row style={{ padding: 12, borderTopWidth: 1, borderColor: c.line }}>
        <TextInput
          accessibilityLabel="Message your coach"
          value={text}
          onChangeText={setText}
          placeholder="Ask your coach"
          placeholderTextColor={c.muted}
          multiline
          maxLength={2000}
          style={{ flex: 1, maxHeight: 110, minHeight: 48, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: c.soft, color: c.ink, fontSize: 16 }}
        />
        <Button title="Send" icon="send" disabled={!text.trim() || sending} onPress={() => void send(text)} />
      </Row>
    </KeyboardAvoidingView>
    </Swing>
    </View>
  );
}
