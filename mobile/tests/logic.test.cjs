const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeTargets, editTarget, actualEdits } = require('../node_modules/.cache/fitcoach-tests/setRules.js');
const { exerciseReports, monthPeriod, monthVisits } = require('../node_modules/.cache/fitcoach-tests/report.js');
const { activity } = require('../node_modules/.cache/fitcoach-tests/activity.js');

test('first plan set copies per-field to untouched sets, clear respects overrides', () => {
  let rows = makeTargets(4, 10);
  rows = editTarget(rows, 0, 'weight', 40);
  assert.deepEqual(rows.map(r => r.weight), [40,40,40,40]);
  rows = editTarget(rows, 2, 'weight', 45);
  rows = editTarget(rows, 0, 'weight', 42);
  rows = editTarget(rows, 0, 'reps', 12);
  assert.deepEqual(rows.map(r => r.weight), [42,42,45,42]);
  assert.deepEqual(rows.map(r => r.reps), [12,12,12,12]);
  rows = editTarget(rows, 0, 'weight', null);
  assert.deepEqual(rows.map(r => r.weight), [null,null,45,null]);
  assert.equal(makeTargets(5, 10, rows)[4].reps, 12);
});

test('actual edits preserve completed sets and independent overrides', () => {
  const rows = [1,2,3,4].map(n => ({id: String(n),setNumber:n,completed:n===4}));
  let drafts = Object.fromEntries(rows.map(r => [r.id,{reps:null,weight:null}]));
  const edit = (n,field,value) => { drafts = {...drafts,...actualEdits(rows,rows[n-1],r=>drafts[r.id],field,value)}; };
  edit(1,'reps',10); edit(2,'reps',8); edit(1,'weight',30); edit(1,'reps',12);
  assert.deepEqual(rows.map(r=>drafts[r.id].reps),[12,8,12,null]);
  assert.deepEqual(rows.map(r=>drafts[r.id].weight),[30,30,30,null]);
  edit(1,'reps',null);
  assert.deepEqual(rows.map(r=>drafts[r.id].reps),[null,8,null,null]);
});

test('monthly comparison uses completed sets, weighted averages, and real data only', () => {
  const exercise = {id:'bench',name:'Bench press',weighted:true,type:'strength',metric:'reps'};
  const make = (id, at, sets, status='completed') => ({id,completedAt:at,startedAt:at,status,exercises:[{exercise,sets}]});
  const set = (id, reps, weight, completed=true) => ({id,setNumber:Number(id.slice(-1)),actualReps:reps,actualWeightKg:weight,targetReps:10,completed});
  const records = [
    make('a','2026-12-12T12:00:00',[set('a1',10,20),set('a2',8,30)]),
    make('b','2027-01-05T12:00:00',[set('b1',12,30),set('b2',10,40),set('b3',10,50,false),set('b4',8,null)]),
    make('c','2027-01-06T12:00:00',[set('c1',10,100)],'in_progress'),
  ];
  const [report] = exerciseReports(records);
  const comparison = monthVisits(report,monthPeriod(0,new Date(2027,0,15)));
  assert.equal(comparison.before.avgWeight,25);
  assert.equal(comparison.now.avgWeight,35);
  assert.equal(comparison.now.avgResult,10);
  assert.equal(comparison.now.sets,3);
  assert.equal(comparison.now.volume,760);
  assert.equal(report.visits.length,2);
});

test('loader stays active until last concurrent foreground request ends', () => {
  const a=activity.begin('Loading plan…'),b=activity.begin('Loading workout…');
  assert.equal(activity.getSnapshot(),'Loading workout…');
  b();
  assert.equal(activity.getSnapshot(),'Loading plan…');
  a();
  assert.equal(activity.getSnapshot(),'');
});
