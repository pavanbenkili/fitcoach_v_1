export type PlannedSet = { reps: number; weight: number | null; repsOverride?: boolean; weightOverride?: boolean };
export type DayTargets = Record<string, PlannedSet[]>;

export function makeTargets(count: number, reps: number, existing: PlannedSet[] = []): PlannedSet[] {
  return Array.from({ length: count }, (_, i) => existing[i] ?? { reps: existing[0]?.reps ?? reps, weight: existing[0]?.weight ?? null });
}

export function editTarget<K extends 'reps' | 'weight'>(rows: PlannedSet[], index: number, field: K, value: PlannedSet[K]): PlannedSet[] {
  const flag = field === 'reps' ? 'repsOverride' : 'weightOverride';
  return rows.map((row, i) => {
    if (i === index) return { ...row, [field]: value, [flag]: i > 0 };
    if (index === 0 && i > 0 && !row[flag]) return { ...row, [field]: value };
    return row;
  });
}

export type ActualDraft = { reps: number | null; weight: number | null; repsOverride?: boolean; weightOverride?: boolean };
type Row = { id: string; setNumber: number; completed: boolean };

/** Copy only a first-set edit, only to editable rows, and only for that field. */
export function actualEdits<T extends ActualDraft>(rows: Row[], source: Row, read: (row: Row) => T, field: 'reps' | 'weight', value: number | null): Record<string, T> {
  const result: Record<string, T> = {};
  if (source.completed) return result;
  const flag = field === 'reps' ? 'repsOverride' : 'weightOverride';
  for (const row of rows) {
    if (row.completed) continue;
    const direct = row.id === source.id;
    const old = read(row);
    if (!direct && !(source.setNumber === 1 && row.setNumber > 1 && !old[flag])) continue;
    result[row.id] = { ...old, [field]: value, ...(direct ? { [flag]: source.setNumber !== 1 } : {}) };
  }
  return result;
}
