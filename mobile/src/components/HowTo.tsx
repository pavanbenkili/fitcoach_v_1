import { useEffect, useState } from 'react';
import { Image, Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { capitalize } from '../lib/format';
import { usePrefs } from '../lib/prefs';
import type { Exercise } from '../lib/types';
import { IconButton, Muted, Row, T } from './ui';

export function HowTo({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const { colors: c, prefs } = usePrefs();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [exercise?.id]);
  if (!exercise) return null;
  const steps = exercise.howTo?.length ? exercise.howTo : ['Set up carefully, brace your core, and move with control through a full range.'];
  return (
    <Modal visible animationType={prefs.powerSave ? 'none' : 'slide'} onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Row style={{ padding: 16 }}>
          <View style={{ flex: 1 }}>
            <T size={20} weight="800">{exercise.name}</T>
            <Muted>{capitalize(exercise.muscle)} · {exercise.equipment.map((k) => k.replace(/_/g, ' ')).join(', ')}</Muted>
          </View>
          <IconButton name="close" label="Close" onPress={onClose} />
        </Row>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
          {/* Animated demos cost battery and data, so power saving leaves them out. */}
          {exercise.gifUrl && !failed && !prefs.powerSave ? (
            <Image source={{ uri: exercise.gifUrl }} onError={() => setFailed(true)} resizeMode="contain" style={{ height: 240, borderRadius: 16, backgroundColor: '#fff' }} />
          ) : null}
          {steps.map((step, i) => (
            <Row key={i} style={{ alignItems: 'flex-start' }}>
              <T weight="800" color={c.primary}>{i + 1}</T>
              <T style={{ flex: 1, lineHeight: 22 }}>{step.replace(/^Step:\s*\d+\s*/i, '')}</T>
            </Row>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
