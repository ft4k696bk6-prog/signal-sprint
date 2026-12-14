const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/engine.js');
test('ready state has no running timer',()=>{let s=S.ready();assert.equal(S.tick(s,900000).phase,'ready')});
test('10,000 random boards have one goal, two traps, no repeated cell, four-hit switches',()=>{
  let s=S.start(0);
  for(let i=1;i<=10000;i++){
    assert.equal(s.tiles.length,9);assert.equal(s.tiles.filter(x=>x===s.target).length,1);
    assert.equal(s.tiles.filter(x=>x===4).length,2);
    const before=s;s=S.tap({...s,start:i*500-500},s.slot,i*500).state;
    assert.notEqual(s.slot,before.slot);assert.equal(s.target===before.target,i%4!==0);
  }
});
test('no accidental double tap or invalid input',()=>{
  const s=S.start(0);
  for(const [i,t] of [[s.slot,60],[-1,200],[10,1000],[1.5,3000]])assert.equal(S.tap(s,i,t).ok,undefined);
});
test('clock wins the tie at the exact deadline',()=>{const s=S.start(4000);let r=S.tap(s,s.slot,29000);assert.equal(r.state.phase,'done');assert.equal(r.state.score,0)});
test('combo & reaction bonus are bounded',()=>{
  let s=S.start(0);
  for(let i=1;i<=20;i++){const res=S.tap(s,s.slot,i*100);s=res.state;assert.equal(res.delta,190+Math.min(i-1,10)*10)}
  assert.equal(s.peak,20)
});
test('wrong shape costs 60 and locks for 320 ms',()=>{
  let s=S.start(0);s=S.tap(s,s.slot,500).state;const k=s.tiles.findIndex(x=>x!==4&&x!==s.target);
  const a=S.tap(s,k,1000);assert.equal(a.delta,-60);assert.equal(a.state.streak,0);assert.equal(S.tap(a.state,a.state.slot,1319).ok,undefined);assert.equal(S.tap(a.state,a.state.slot,1320).ok,true)
});
test('cross penalty is capped at current score',()=>{
  let s=S.start(0);s=S.tap(s,s.slot,2000).state;const a=S.tap(s,s.tiles.indexOf(4),2400);
  assert.equal(a.delta,-100);assert.equal(a.state.score,0);assert.equal(S.summary(a.state).accuracy,50)
});
test('median tap and reset',()=>{
  let s=S.start(0);for(const t of [300,1300,1800,3900])s=S.tap(s,s.slot,t).state;
  assert.equal(S.summary(s).median,750);assert.equal(S.summary(S.start(5000)).median,null)
});
test('top 10 filters other days, invalid records, and sorts ties',()=>{
  const r={id:'P0001',day:'d',score:40,median:300};
  const rows=S.rank([{...r,day:'e'},{...r,id:'Hi'},r,{...r,id:'P0002',median:250},null],'d');
  assert.equal(rows[0].id,'P0002');assert.equal(rows.length,2);
  assert.equal(S.rank(Array(90).fill(r),'d').length,10)
});
test('local midnight separates rankings',()=>assert.notEqual(S.day(new Date(2026,1,1,23,59)),S.day(new Date(2026,1,2,0,0))));
test('the replay includes mistakes but ignores locked taps at the same time',()=>{
  let s=S.start(10000);s=S.tap(s,s.slot,10333).state;
  const first=s.score;
  s=S.tap(s,s.slot,10399).state;
  s=S.tap(s,s.tiles.indexOf(4),10999).state;
  assert.equal(S.validTrace(s),true);
  assert.deepEqual(s.trace,[[333,first],[999,first-120]]);
  for(const [t,n] of [[0,0],[332,0],[333,first],[998,first],[999,first-120],[25000,s.score]])assert.equal(S.paceAt(s.trace,t),n);
  assert.deepEqual(S.start(50000).trace,[]);
});
test('scores from an older app or a malformed replay never activate pace mode',()=>{
  for(const trace of [undefined,[],[[0,99]],[[123,99],[110,99]],[[123,-2]],[[25000,99]],[[200,98]],[[250,99],null]]){
    assert.equal(S.validTrace({score:99,trace}),false);
  }
  assert.equal(S.validTrace({score:99,trace:[[24999,99]]}),true)
});
test('pace agrees with a linear scan for all milliseconds of a full round',()=>{
  let s=S.start(0);
  for(let t=100;t<25000;t+=100)s=S.tap(s,s.slot,t).state;
  assert.equal(S.validTrace(s),true);
  for(let t=0;t<=25000;t++)assert.equal(S.paceAt(s.trace,t),s.trace.filter(x=>x[0]<=t).at(-1)?.[1]??0)
});
