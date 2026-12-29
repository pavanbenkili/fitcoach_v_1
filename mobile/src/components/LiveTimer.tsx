import { View } from 'react-native';
import { clock, unitFor } from '../lib/format';
import { currentSet, livePhase, useNowTick } from '../lib/trainer';
import type { Session } from '../lib/types';
import { PHASE_COLOR } from './Ring';
import { Muted, ProgressBar, Row, T } from './ui';

/** Compact live state of a workout. */
export function LiveTimer({ session, receivedAt }: { session: Session; receivedAt: number }) {
  const now = useNowTick();
  const { phase, label, left, fill, total } = livePhase(session, receivedAt, now);
  const hit = currentSet(session);
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <T size={12} weight="800" color={PHASE_COLOR[phase]}>{label}</T>
          <T size={40} weight="800">{clock(session.timer ? left : total)}</T>
        </View>
        <Muted style={{ textAlign: 'right' }}>
          Workout {clock(total)}{'\n'}
          {session.totals.setsDone}/{session.totals.setsTotal} sets
        </Muted>
      </Row>
      {session.mode === 'auto' ? <ProgressBar value={fill} color={PHASE_COLOR[phase]} /> : null}
      <T weight="600">
        {hit ? `${phase === 'rest' ? 'Next: ' : ''}${hit.ex.exercise.name} · set ${hit.set.setNumber} of ${hit.ex.sets.length} · ${Math.round(hit.set.targetReps / unitFor(hit.ex.exercise).factor)} ${unitFor(hit.ex.exercise).unit}` : 'All sets done'}
      </T>
    </View>
  );
}
