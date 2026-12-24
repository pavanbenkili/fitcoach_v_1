import React,{useEffect,useMemo,useState} from 'react';
import { Alert, AppState, Pressable, View } from 'react-native';
import { api } from './api';
import { Button, Card, Empty, ErrorBox, Field, Header, Icon, IconButton, Loading, Meter, Row, Screen, Txt, cap, confirm, fmt, message, time, useLoad, useTheme } from './ui';

function SetRow({set,exercise,onUpdate,busy,readOnly}) {
 const c=useTheme(),[reps,setReps]=useState(String(set.actualReps??set.targetReps??'')),[weight,setWeight]=useState(String(set.actualWeightKg??set.targetWeightKg??''));
 useEffect(()=>{setReps(String(set.actualReps??set.targetReps??''));setWeight(String(set.actualWeightKg??set.targetWeightKg??''))},[set.actualReps,set.actualWeightKg,set.targetReps,set.targetWeightKg,set.completed]);
 function submit(){
   const r=Number(reps),w=weight.trim()===''?null:Number(weight);
   if(!Number.isInteger(r)||r<1||r>7200||(exercise.weighted&&(w!==null&&(!Number.isFinite(w)||w<0||w>1000)))) {Alert.alert('Check your values','Enter a valid '+(exercise.metric==='time'?'duration':'rep count')+' and weight.');return}
   onUpdate(set.id,{actualReps:r,actualWeightKg:exercise.weighted?w:null,completed:true});
 }
 return <Card style={{padding:12,gap:10,backgroundColor:set.completed?c.soft:c.surface}}>
   <Row><Txt kind="h3" style={{flex:1}}>Set {set.setNumber}</Txt>{set.completed?<Icon name="checkmark-circle" color={c.primary}/>:<Txt color={c.muted} kind="small">Target: {set.targetReps}{exercise.metric==='time'?'s':' reps'}</Txt>}</Row>
   <Row><Field label={exercise.metric==='time'?'Seconds':'Reps'} value={reps} onChangeText={setReps} keyboardType="number-pad" editable={!readOnly&&!set.completed&&!busy} style={{flex:1}}/>{exercise.weighted&&<Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" editable={!readOnly&&!set.completed&&!busy} style={{flex:1}}/>}</Row>
   {!!set.completed&&set.restSeconds!=null&&<Txt kind="small">Rest recorded: {set.restSeconds}s</Txt>}
   {!readOnly&&(set.completed?<Button label="Undo set" icon="arrow-undo" variant="secondary" disabled={busy} onPress={()=>onUpdate(set.id,{completed:false})}/>:<Button label="Complete set" icon="checkmark" disabled={busy} onPress={submit}/>)}
 </Card>
}
function currentRest(session){
 const completed=session.exercises.flatMap(ex=>ex.sets.filter(s=>s.completed&&s.completedAt).map(s=>({at:Date.parse(s.completedAt),secs:ex.restSeconds}))).sort((a,b)=>b.at-a.at)[0];
 return completed?completed.at+completed.secs*1000:0;
}
export function WorkoutScreen({session:initial,id,onClose,onFinished,onPreview}) {
 const c=useTheme(),r=useLoad(()=>initial?Promise.resolve(initial):api('/workouts/'+id),[id]),[restUntil,setRestUntil]=useState(0),[now,setNow]=useState(Date.now()),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(null),[all,setAll]=useState(false);
 const session=r.data;
 useEffect(()=>{if(session?.status==='in_progress')setRestUntil(currentRest(session));},[session?.id]);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const t=setInterval(tick,1000),sub=AppState.addEventListener('change',tick);return()=>{clearInterval(t);sub.remove()}},[]);
 const remaining=Math.max(0,Math.ceil((restUntil-now)/1000));
 async function perform(fn,after){if(busy)return;setBusy(true);setError(null);try{const result=await fn();if(after)after(result);else r.setData(result)}catch(e){setError(message(e))}finally{setBusy(false)}}
 function update(ex,id,body){perform(()=>api('/workouts/'+session.id+'/sets/'+id,{method:'PATCH',body}),next=>{r.setData(next);setNow(Date.now());setRestUntil(body.completed?currentRest(next):0)})}
 if(!session)return <Screen><Header title="Workout" onBack={onClose}/>{r.error?<ErrorBox error={r.error} retry={r.reload}/>:<Loading/>}</Screen>;
 const readOnly=session.status==='completed',flat=session.exercises.flatMap(ex=>ex.sets.map(s=>({ex,s}))),next=flat.find(x=>!x.s.completed),guided=session.mode==='auto'&&!all&&!readOnly,elapsed=readOnly?(session.durationSec??(session.durationMin||0)*60):Math.max(0,Math.floor((now-Date.parse(session.startedAt))/1000));
 return <Screen><Header title={session.name} subtitle={readOnly?'Completed workout':cap(session.mode)+' mode'} onBack={onClose}/>
   <Card style={{backgroundColor:c.soft,borderColor:c.primary}}><Row><View style={{flex:1}}><Txt kind="label">SESSION TIME</Txt><Txt kind="metric">{time(elapsed)}</Txt></View><View style={{alignItems:'flex-end'}}><Txt kind="label">SETS DONE</Txt><Txt kind="metric">{session.totals.setsDone}/{session.totals.setsTotal}</Txt></View></Row><Meter value={session.totals.setsDone} max={session.totals.setsTotal}/><Txt kind="small">Volume · {fmt(session.totals.volume)} kg</Txt></Card>
   {!readOnly&&remaining>0&&<Card style={{borderColor:c.primary,alignItems:'center'}}><Icon name="timer-outline" color={c.primary} size={28}/><Txt kind="label" color={c.primary}>REST TIMER</Txt><Txt kind="title" style={{fontSize:48,lineHeight:54}}>{time(remaining)}</Txt><Row><Button style={{flex:1}} label="+15 sec" variant="secondary" onPress={()=>setRestUntil(v=>v+15000)}/><Button style={{flex:1}} label="Skip rest" onPress={()=>setRestUntil(0)}/></Row></Card>}
   <ErrorBox error={error||r.error} retry={r.error?r.reload:undefined}/>
   {!readOnly&&session.mode==='auto'&&<Button label={all?'Return to guided mode':'View all sets'} variant="secondary" icon={all?'flash-outline':'list-outline'} onPress={()=>setAll(v=>!v)}/>}
   {guided?(next?<Card><Row><View style={{flex:1}}><Txt kind="label" color={c.primary}>UP NEXT</Txt><Txt kind="h2">{next.ex.exercise.name}</Txt><Txt kind="small">{cap(next.ex.exercise.muscle)}</Txt></View><IconButton name="information-circle-outline" label="Exercise instructions" onPress={()=>onPreview(next.ex.exercise)}/></Row><SetRow key={next.s.id} set={next.s} exercise={next.ex.exercise} busy={busy} onUpdate={(id,b)=>update(next.ex,id,b)}/></Card>:<Empty title="All sets complete!" detail="Finish the workout to save your progress." icon="trophy-outline"/>):session.exercises.map((ex,index)=><Card key={ex.exercise.id+'-'+index}><Row><View style={{flex:1}}><Txt kind="h2">{ex.exercise.name}</Txt><Txt kind="small">{cap(ex.exercise.muscle)} · {ex.restSeconds}s rest</Txt></View><IconButton name="information-circle-outline" label="Movement instructions" onPress={()=>onPreview(ex.exercise)}/></Row>{ex.sets.map(set=><SetRow key={set.id} set={set} exercise={ex.exercise} readOnly={readOnly} busy={busy} onUpdate={(id,b)=>update(ex,id,b)}/>)}{!readOnly&&<Button label="Add set" icon="add" variant="secondary" disabled={busy||ex.sets.length>=10} onPress={()=>perform(()=>api('/workouts/'+session.id+'/exercises/'+ex.exercise.id+'/sets',{method:'POST'}))}/>}</Card>)}
   {readOnly?<Card><Txt kind="h2">Notes</Txt><Txt>{session.notes||'No notes added.'}</Txt></Card>:<>
   <Field label="Session notes (optional)" placeholder="How did training go?" value={notes} onChangeText={setNotes} maxLength={1000} multiline/>
   <Button label="Finish workout" icon="checkmark-done" busy={busy} disabled={!session.totals.setsDone} onPress={()=>{const finish=()=>perform(()=>api('/workouts/'+session.id+'/finish',{method:'POST',body:{notes}}),onFinished);if(session.totals.setsDone<session.totals.setsTotal)confirm('Finish early?','Some sets are incomplete. Completed sets will be saved.',finish);else finish()}}/>
   <Button label="Pause and return" variant="secondary" disabled={busy} onPress={onClose}/>
   <Button label="Discard workout" variant="danger" disabled={busy} onPress={()=>confirm('Discard this workout?','This removes the in-progress session and its recorded sets.',()=>perform(()=>api('/workouts/'+session.id,{method:'DELETE'}),()=>onFinished(null)))}/>
   </>}
 </Screen>
}
