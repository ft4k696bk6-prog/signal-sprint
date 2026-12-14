'use strict';
const $=id=>document.getElementById(id);
const showBoard=new URLSearchParams(location.search).get('board')==='1';
const key='signal.sprint.1', reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pretty=n=>n.toLocaleString('en-US');
const icon=i=>'<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><use href="#s'+i+'"/></svg>';
let ram=[], guest=0, storage=true, feed;
try { feed=new BroadcastChannel(key+'.live') } catch { /* Local scores still work. */ }
if(showBoard && feed){
  let expiry;
  feed.onmessage=({data})=>{
    clearTimeout(expiry);
    $('live').hidden=!data;
    if(!data)return;
    $('livePoints').textContent=pretty(data.score);
    $('liveTime').textContent='Live  /  '+data.time+' left';
    $('liveDetail').textContent=data.detail;
    expiry=setTimeout(()=>{$('live').hidden=true},2000);
  };
}
function read(){
  if(!storage)return ram;
  try {ram=JSON.parse(localStorage.getItem(key)||'[]');return ram}catch {storage=false;return ram}
}
function records(){return Sprint.rank(read(),Sprint.day())}
function storeScore(stats){
  const day=Sprint.day(),entries=records();
  try{guest=Math.max(guest,Number(localStorage.getItem(key+'.counter'))||0)}catch{storage=false}
  const id='P'+String(++guest).padStart(4,'0');
  ram=Sprint.rank([...entries,{...stats,id,day}],day);
  try{
    localStorage.setItem(key+'.counter',String(guest));
    localStorage.setItem(key,JSON.stringify(ram));
  }catch{storage=false}
  return {id,index:ram.findIndex(r=>r.id===id)};
}
function updateBoard(){
  const rows=records();
  if(!showBoard){
    $('best').textContent=rows.length?pretty(rows[0].score)+' pts · '+rows[0].id:'Set the first score';
    return;
  }
  $('scores').replaceChildren();
  $('boardDay').textContent=new Date().toLocaleDateString('en-GB',{month:'long',day:'numeric'})+' / Top ten';
  rows.forEach((s,i)=>{
    const row=document.createElement('div');row.className='row';
    for (const text of [String(i+1).padStart(2,'0'),s.id,s.median+' ms',pretty(s.score)]) {
      const col=document.createElement('span');col.textContent=text;row.append(col);
    }
    $('scores').append(row);
  });
  $('empty').hidden=rows.length>0;
  $('status').textContent=storage?'Local ranking · ties go to the faster median tap':'Storage unavailable · use the same local server on both screens';
}
if(showBoard) {
  $('station').hidden=true;$('sound').hidden=true;$('board').hidden=false;
  $('boardLink').textContent='Play game';$('boardLink').href=location.pathname;$('boardLink').target='_self';
} else {setupGame()}
updateBoard();window.addEventListener('storage', updateBoard);setInterval(updateBoard,15000);

function setupGame(){
  let rival=null, lastLive=-Infinity, lastDiff=null;
  function showPace(){
    if(s.phase!=='play')return;
    const elapsed=Sprint.ms-s.left;
    if(rival){
      const diff=s.score-Sprint.paceAt(rival.trace,elapsed);
      if(diff!==lastDiff){
        lastDiff=diff;
        $('gap').textContent=diff===0?'Level':pretty(Math.abs(diff))+(diff>0?' ahead':' behind');
        $('gap').classList.toggle('behind',diff<0);
      }
    }
    if(feed && elapsed-lastLive>=200){
      lastLive=elapsed;
      const detail=rival ? $('gap').textContent+' vs '+rival.id : s.hits+' hits  ·  ×'+s.streak+' streak';
      feed.postMessage({score:s.score,time:$('time').textContent,detail});
    }
  }
  let s=Sprint.ready(), context, enabled=false, raf, resetAt=0, interval, resultAt=0;
  function sound(freq,len=.085){
    if(!enabled || !context)return;
    if(context.state==='suspended')context.resume().catch(()=>{});
    const osc=context.createOscillator(),gain=context.createGain();
    osc.connect(gain);gain.connect(context.destination);
    const now=context.currentTime;
    osc.frequency.value=freq;osc.type='sine';gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.1,now+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,now+len);
    osc.start(now);osc.stop(now+len+.01);
  }
  $('sound').onclick=()=>{
    try{context ||= new (window.AudioContext||window.webkitAudioContext)()}catch{$('audioText').textContent='Unavailable';return}
    enabled=!enabled;
    $('sound').setAttribute('aria-pressed',String(enabled));$('audioText').textContent=enabled?'Sound on':'Sound off';
    $('wave').setAttribute('d',enabled?'M16 8Q20 12 16 16M19 5Q26 12 19 19':'M16 9L22 15M22 9L16 15');
    sound(700);
  };
  const pads=Array.from({length:9},(_,i)=>{
    const b=document.createElement('button');b.className='tile';
    b.addEventListener('pointerdown',e=>{if(e.isPrimary && e.button===0){e.preventDefault();press(i)}});
    b.addEventListener('click',e=>{if(e.detail===0)press(i)});
    $('tiles').append(b);return b;
  });
  function screen(){
    document.body.className=s.phase;
    $('intro').hidden=s.phase!=='ready';$('running').hidden=s.phase!=='play';$('result').hidden=s.phase!=='done';
    $('boardLink').hidden=s.phase==='play';
    $('race').hidden=!rival || s.phase!=='play';
    if(rival)$('rival').textContent='Pace vs '+rival.id;
    $('charge').hidden=s.phase!=='play';
    $('hint').textContent=s.phase==='done'?'Round complete':s.phase==='ready'?'Tap Start or the highlighted tile':'Wrong −60  ·  Cross −120  ·  Match +100 or more';
  }
  function board(){
    const goal=$('goal');
    const hits=s.hits%4;
    const hot=s.phase==='play' && hits===3;
    $('label').textContent=hot?'Last':s.phase==='done'?'Final':'Match';
    $('cue').classList.toggle('hot',hot);
    $('charge').setAttribute('aria-label',(4-hits)+' hits until target changes');
    Array.from($('charge').children).forEach((el,i)=>el.classList.toggle('lit',i<hits));
    if(goal.dataset.s!==String(s.target)){
      goal.dataset.s=s.target;goal.innerHTML=icon(s.target)+' '+['Spark','Ring','Arrows','Triangle'][s.target];
      goal.classList.remove('swap');void goal.offsetWidth;goal.classList.add('swap');
    }
    pads.forEach((pad,i)=>{
      const symbol=s.tiles[i];
      pad.dataset.s=symbol;pad.disabled=s.phase==='done'||(s.phase==='ready'&&s.slot!==i);
      pad.setAttribute('aria-label',(s.phase==='ready'&&i===4?'Start round · ':'')+(i+1)+' '+Sprint.symbols[symbol]);
      pad.innerHTML=icon(symbol)+'<span class="key">'+(i+1)+'</span>';
    });
    const stat=Sprint.summary(s);
    $('points').textContent=pretty(s.score);$('combo').textContent='×'+s.streak;
    $('precision').textContent=s.hits+s.misses ? stat.accuracy+'%':'—';$('hits').textContent=s.hits;
    clock();
  }
  function clock(){
    $('time').textContent=(Math.ceil(s.left/100)/10).toFixed(1)+'s';
    const color=s.left<=5000?'#ff8b95':'var(--acid)';
    $('time').style.color=s.left<=5000?color:'';
    $('bar').style.background=color;
    showPace();
    $('bar').style.transform='scaleX('+s.left/Sprint.ms+')';
  }
  function frame(){
    s=Sprint.tick(s,performance.now());clock();
    if(s.phase==='done'){finish();return}
    raf=requestAnimationFrame(frame);
  }
  function start(){
    if(s.phase==='play'||(s.phase==='done'&&performance.now()-resultAt<500))return;
    clearInterval(interval);cancelAnimationFrame(raf);
    pads.forEach(b=>b.classList.remove('good','bad'));
    const top=records()[0];
    rival=Sprint.validTrace(top)?top:null;
    lastDiff=null;lastLive=-Infinity;
    s=Sprint.start(performance.now());screen();board();sound(460);frame();
  }
  function press(i){
    if(s.phase==='ready'&&i===s.slot){start();return}
    if(s.phase!=='play')return;
    const event=Sprint.tap(s,i,performance.now());s=event.state;
    if(s.phase==='done'){finish();return}
    if(event.ok===undefined)return;
    const b=pads[i];board();
    b.classList.remove('good','bad');void b.offsetWidth;
    b.classList.add(event.ok?'good':'bad');
    if(event.ok && s.hits%4===0)sound(1150,.15);
    sound(event.ok?480+Math.min(s.streak,12)*40:135,event.ok ? .08 : .16);
    if(!reduced){
      const pop=document.createElement('span');pop.className='feedback';
      pop.textContent=event.ok?'+'+event.delta:event.delta?String(event.delta):'MISS';
      b.append(pop);setTimeout(()=>pop.remove(),490);
    }
  }
  function finish(){
    cancelAnimationFrame(raf);resultAt=performance.now();
    feed?.postMessage(null);
    const stat=Sprint.summary(s),{id,index}=storeScore({...stat,trace:s.trace});
    $('number').textContent='Player '+id+' / '+stat.hits+' hits';
    $('final').textContent=pretty(stat.score);$('accuracy').textContent=stat.accuracy+'%';
    $('peak').textContent=stat.peak;
    $('speed').textContent=stat.median?stat.median+'ms':'—';
    $('outcome').textContent=index>=0?'#'+(index+1)+' today':stat.score?'Outside today’s top ten':'Try another round';
    screen();board();updateBoard();sound(310,.22);resetAt=resultAt+12000;
    $('again').disabled=true;
    function auto(){
      $('again').disabled=performance.now()-resultAt<500;
      const left=Math.ceil((resetAt-performance.now())/1000);
      $('reset').textContent='Returns to start in '+left+'s';
      if(left<=0){clearInterval(interval);s=Sprint.ready();screen();board();updateBoard()}
    }
    auto();interval=setInterval(auto,250);
  }
  $('start').onclick=start;$('again').onclick=start;
  window.addEventListener('keydown',e=>{
    if(e.repeat && (e.code==='Space'||e.code==='Enter')){e.preventDefault();return}
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    if(/^[1-9]$/.test(e.key)){e.preventDefault();press(Number(e.key)-1)}
    else if(e.code==='Space' && s.phase!=='play'&&e.target!==$('sound')){e.preventDefault();start()}
  });
  screen();board();
}
