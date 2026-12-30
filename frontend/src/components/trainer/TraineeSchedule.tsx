'use client';

import { ChevronDown, PenLine, Plus } from 'lucide-react';
import { useState } from 'react';
import { CustomPlanBuilder } from '@/components/CustomPlanBuilder';
import { Button, Notice, Spinner, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { localWeekday, prescription, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { Plan } from '@/lib/types';

/** The user's week: open a day to see its exercises, edit it, or add another. */
export function TraineeSchedule({ traineeId, onSaved }: { traineeId: string; onSaved: () => void }) {
  const { data: plan, loading, error, setData } = useFetch<Plan | null>('/plans/active', traineeId);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (loading && !plan) {
    return (
      <div className="grid place-items-center py-10">
        <Spinner />
      </div>
    );
  }

  const free = WEEKDAYS_LONG.map((_, i) => i).filter((i) => !plan?.days.some((d) => d.weekday === i));

  async function generate() {
    setBusy(true);
    setErr(null);
    try {
      setData(await api<Plan>('/plans/generate', { method: 'POST', as: traineeId }));
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      {(error || err) && <Notice>{error ?? err}</Notice>}

      {plan?.days.map((d) => {
        const open = openDay === d.id;
        return (
          <Surface key={d.id} className="!p-0">
            <div className="flex items-center gap-2 pr-2">
              <button type="button" aria-expanded={open} onClick={() => setOpenDay(open ? null : d.id)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left">
                <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xs font-semibold', d.weekday === localWeekday() ? 'btn-3d-primary text-on-primary' : 'tile-3d')}>
                  {WEEKDAYS_SHORT[d.weekday]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display font-semibold">{d.name}</span>
                  <span className="block text-xs text-muted">
                    {d.exercises.length} exercises · ~{d.estMinutes} min
                  </span>
                </span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
              </button>
              <button type="button" aria-label={`Edit ${d.name}`} onClick={() => setEditing(d.weekday)} className="pressable grid h-10 w-10 shrink-0 place-items-center rounded-full bg-soft">
                <PenLine className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {open && (
              <ul className="divide-y divide-line/50 border-t border-line/50 px-3">
                {d.exercises.map((pe) => (
                  <li key={pe.id} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate font-medium">{pe.exercise.name}</span>
                    <span className="num shrink-0 text-muted">
                      {prescription(pe, pe.exercise)} · {pe.restSeconds}s rest
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        );
      })}

      {!plan && (
        <Surface className="space-y-3 text-center">
          <p className="text-muted">No schedule yet. Make a starter one, or pick a day below.</p>
          <Button loading={busy} onClick={generate}>
            Make starter schedule
          </Button>
        </Surface>
      )}

      {free.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Add a day</p>
          <div className="flex flex-wrap gap-2">
            {free.map((i) => (
              <button key={i} type="button" onClick={() => setEditing(i)} className="pressable inline-flex items-center gap-1 rounded-full bg-soft px-3 py-2 text-xs font-semibold">
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {WEEKDAYS_SHORT[i]}
              </button>
            ))}
          </div>
        </div>
      )}

      <CustomPlanBuilder
        as={traineeId}
        open={editing != null}
        existing={plan}
        focusWeekday={editing}
        onClose={() => setEditing(null)}
        onCreated={(p) => {
          setData(p);
          onSaved();
        }}
      />
    </div>
  );
}
