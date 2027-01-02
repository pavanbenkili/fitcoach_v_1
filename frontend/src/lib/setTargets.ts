import type { DayTargets, PlannedSet } from './setRules';
export { editTarget, makeTargets, type PlannedSet } from './setRules';
const key = (dayId:string,exerciseId:string) => `fitcoach_target_${dayId}_${exerciseId}`;
export function readDayTargets(dayId:string, exerciseIds:string[]):DayTargets {
  const out:DayTargets={};
  if(typeof window==='undefined') return out;
  for(const id of exerciseIds) {
    try { const value=JSON.parse(localStorage.getItem(key(dayId,id))??'null'); if(Array.isArray(value))out[id]=value as PlannedSet[]; } catch {}
  }
  return out;
}
export function writeDayTargets(dayId:string,targets:DayTargets) {
  for(const [id,rows] of Object.entries(targets)) localStorage.setItem(key(dayId,id),JSON.stringify(rows));
}
