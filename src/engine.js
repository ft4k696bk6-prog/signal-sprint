/* One station owns the clock. State changes only on a press or a clock tick. */
const Sprint = (() => {
  const ms = 25000;
  const symbols = ['spark','ring','arrows','triangle','cross'];
  function other(previous, length, random) {
    if (previous < 0) return Math.floor(random()*length);
    const n = Math.floor(random()*(length-1));
    return n >= previous ? n+1 : n;
  }
  function nextBoard(s, random, switchGoal) {
    const target = switchGoal ? other(s.target,4,random) : s.target;
    const slot = other(s.slot,9,random);
    // Two of each distractor and two crosses. The target is always unique.
    const options = [0,1,2,3,4].filter(i => i !== target);
    let tiles = [...options,...options];
    for (let k=tiles.length-1;k>0;--k) {
      const j = Math.floor(random()*(k+1));
      [tiles[k],tiles[j]]=[tiles[j],tiles[k]];
    }
    tiles.splice(slot,0,target);
    return {target,slot,tiles};
  }
  function ready() {
    return {phase:'ready', score:0, hits:0, misses:0, streak:0, peak:0,
      target:0, slot:4, tiles:[1,3,2,4,0,1,2,3,4], times:[], trace:[], left:ms};
  }
  function start(now, random=Math.random) {
    const s=ready();
    return {...s, phase:'play', start:now, changed:now, lock:now+100,
      ...nextBoard({...s,slot:-1},random,false)};
  }
  function tick(s,now) {
    if (s.phase!=='play') return s;
    const left=Math.max(0,ms-(now-s.start));
    return {...s,left,phase:left>0?'play':'done'};
  }
  // Only accepted inputs change the pace line. Penalties must replay as well.
  function record(s,now,score){
    return [...s.trace,[Math.floor(now-s.start),score]];
  }
  function validTrace(r){
    const t=r?.trace;
    return Array.isArray(t) && t.length>0 && t.length<=250 && t.every((point,i)=>
      Array.isArray(point) && point.length===2 && Number.isInteger(point[0]) &&
      point[0]>=100 && point[0]<ms && (!i||point[0]>t[i-1][0]) &&
      Number.isSafeInteger(point[1]) && point[1]>=0 && point[1]<=72500)
      && t[t.length-1][1]===r.score;
  }
  function paceAt(trace,elapsed){
    let low=0,high=trace.length;
    while(low<high){
      const mid=(low+high)>>>1;
      if(trace[mid][0]<=elapsed)low=mid+1;else high=mid;
    }
    return low ? trace[low-1][1] : 0;
  }
  function tap(s,slot,now,random=Math.random) {
    s=tick(s,now);
    if (s.phase!=='play'||now<s.lock||!Number.isInteger(slot)||slot<0||slot>=9) return {state:s};
    if (slot!==s.slot) {
      const loss=Math.min(s.score,s.tiles[slot]===4?120:60);
      return {delta:-loss,ok:false,state:{...s,score:s.score-loss,trace:record(s,now,s.score-loss),streak:0,misses:s.misses+1,lock:now+320}};
    }
    const reaction=Math.round(now-s.changed);
    const streak=s.streak+1;
    const hits=s.hits+1;
    const gain=100+Math.max(0,Math.round((1000-reaction)/10))+Math.min(streak-1,10)*10;
    return {ok:true,delta:gain,state:{...s,score:s.score+gain,trace:record(s,now,s.score+gain),hits,streak,
      peak:Math.max(s.peak,streak),times:[...s.times,reaction],changed:now,lock:now+100,
      ...nextBoard(s,random,hits%4===0)}};
  }
  function summary(s) {
    const a=s.times.slice().sort((a,b)=>a-b), mid=Math.floor(a.length/2);
    return {score:s.score,peak:s.peak,hits:s.hits,
      accuracy:Math.round(100*s.hits/Math.max(1,s.hits+s.misses)),
      median:a.length ? Math.round((a[mid]+a[Math.floor((a.length-1)/2)])/2) : null};
  }
  function day(date=new Date()) {
    return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
  }
  function rank(records,today) {
    if(!Array.isArray(records))return [];
    return records.filter(r=>r && r.day===today && /^P[0-9]{4,9}$/.test(r.id)
      && Number.isSafeInteger(r.score) && r.score>0 && Number.isInteger(r.median) && r.median>0)
      .sort((a,b)=>b.score-a.score || a.median-b.median).slice(0,10);
  }
  return {ms,paceAt,validTrace,symbols,ready,start,tick,tap,summary,day,rank};
})();
if(typeof module!=='undefined') module.exports=Sprint;
