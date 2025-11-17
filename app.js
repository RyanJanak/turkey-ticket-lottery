(function(){
  'use strict';

  // ---------- Utilities ----------
  const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
  const randInt = (a,b)=>Math.floor(Math.random()*(b-a+1))+a;
  const on = (el,ev,fn)=>el && el.addEventListener(ev,fn);
  const qs = (sel,root=document)=>root.querySelector(sel);

  // ---------- Persistent keys ----------
  const STORE='ttl_state_v4';
  const OPTS='ttl_opts_v4';

  // ---------- Effects (Canvas leaves) ----------
  const FX = (()=>{
    let c, ctx, W=0, H=0, leaves=[], running=false, density=50, enabled=true, raf=0, last=0;
    const icons=['🍁','🍂','🦃'];
    const resize=()=>{ if(!c) return; W=window.innerWidth; H=window.innerHeight; c.width=W; c.height=H; };
    const spawn=()=>{ const target=Math.round(density*0.8); while(leaves.length<target){ leaves.push({ x:Math.random()*W, y:-20-Math.random()*H, r:Math.random()*Math.PI*2, size:18+Math.random()*28, fall:30+Math.random()*60, sway:20+Math.random()*40, rot:(Math.random()-.5)*0.02, char:icons[randInt(0,icons.length-1)] }); } if(leaves.length>target) leaves.length=target; };
    const step=(dt)=>{ if(!ctx) return; ctx.clearRect(0,0,W,H); ctx.textBaseline='middle'; ctx.textAlign='center'; for(const p of leaves){ p.y+=p.fall*dt; p.r+=p.rot; const x=p.x+Math.sin(p.y/p.sway)*p.sway; ctx.font=p.size+'px serif'; ctx.save(); ctx.translate(x,p.y); ctx.rotate(p.r); ctx.fillText(p.char,0,0); ctx.restore(); if(p.y>H+50){ p.y=-50; p.x=Math.random()*W; } } };
    const loop=(t)=>{ const dt=Math.min(0.033,(t-last)/1000||0.016); last=t; spawn(); step(dt); raf=requestAnimationFrame(loop); };
    const start=()=>{ if(running||!enabled||!ctx) return; running=true; last=performance.now(); raf=requestAnimationFrame(loop); };
    const stop =()=>{ running=false; cancelAnimationFrame(raf); if(ctx) ctx.clearRect(0,0,W,H); };
    function init(opts){ c=qs('#fxCanvas'); if(!c) return; ctx=c.getContext('2d'); window.addEventListener('resize', resize); resize(); enabled=!!opts.fx; density=opts.density|0; if(enabled) start(); }
    return { setEnabled(v){ enabled=!!v; if(enabled) start(); else stop(); }, setDensity(v){ density=clamp(v,0,100); if(enabled) start(); }, init };
  })();

  // ---------- State ----------
  const teamPalette=[ '#e6194b','#3cb44b','#0082c8','#f58231','#911eb4','#46f0f0','#f032e6','#d2f53c','#fabebe','#008080' ];
  let state={ started:false, ended:false, teams:[], boxes:[], reveal:{team:null, shown:new Set()} };
  const save=()=>{ const payload={...state, reveal:{team:state.reveal.team, shown:[...state.reveal.shown]}}; localStorage.setItem(STORE, JSON.stringify(payload)); };
  const load=()=>{ try{ const raw=localStorage.getItem(STORE); if(!raw) return false; const p=JSON.parse(raw); state.started=!!p.started; state.ended=!!p.ended; state.teams=p.teams||[]; state.boxes=p.boxes||[]; state.reveal={team:p.reveal?.team??null, shown:new Set(p.reveal?.shown||[])}; return true; }catch{ return false; } };
  const clear=()=>localStorage.removeItem(STORE);

  // ---------- DOM refs (collected at init) ----------
  let refs={};
  function collectRefs(){
    refs={
      setup: qs('#setup'), game: qs('#game'), grid: qs('#grid'), list: qs('#teamsList'),
      start: qs('#start'), addTeam: qs('#addTeam'), end: qs('#end'), reset: qs('#reset'),
      fullscreen: qs('#fullscreen'), fxToggle: qs('#fxToggle'), fxDensity: qs('#fxDensity'),
      teams: qs('#teams'), boxes: qs('#boxes'), minVal: qs('#minVal'), maxVal: qs('#maxVal')
    };
  }

  // ---------- Rendering ----------
  function renderTeams(){ const {list}=refs; list.innerHTML=''; state.teams.forEach((t,idx)=>{ const item=document.createElement('div'); item.className='team-item'+(state.ended?' click':''); const name=document.createElement('div'); name.className='team-name'; name.textContent=t.name; const pill=document.createElement('div'); pill.className='pill'; pill.style.background=t.color; pill.style.color='#fff'; pill.textContent= state.ended ? (state.reveal.shown.has(idx)?t.total:'???') : t.boxes.length; item.append(name,pill); if(state.ended){ if(state.reveal.team===idx) item.classList.add('active'); item.addEventListener('click', ()=>{ state.reveal.team=idx; state.reveal.shown.add(idx); save(); renderTeams(); renderGrid(); checkWinner(); }); } list.appendChild(item); }); }

  function renderGrid(){ const {grid}=refs; if(grid.childElementCount!==state.boxes.length){ grid.innerHTML=''; for(const box of state.boxes){ const shell=document.createElement('div'); shell.className='box'; shell.dataset.id=String(box.id); grid.appendChild(shell);} } for(const box of state.boxes) renderBox(box.id); }

  function renderBox(id){ const box=state.boxes.find(b=>b.id===id); if(!box) return; const shell=refs.grid.querySelector(`.box[data-id="${id}"]`); if(!shell) return; shell.className='box'; shell.style.background= (box.assigned!==null||box.selecting!==null) ? (box.assigned!==null? state.teams[box.assigned].color : state.teams[box.selecting].color) : getComputedStyle(document.documentElement).getPropertyValue('--orange'); shell.innerHTML='';
    if(box.assigned!==null){ const name=document.createElement('div'); name.className='team'; name.textContent=state.teams[box.assigned].name; shell.appendChild(name); if(state.ended && state.reveal.shown.has(box.assigned)){ const v=document.createElement('div'); v.className='value'; v.textContent=box.value; v.style.marginTop='6px'; shell.appendChild(v); if(state.reveal.team===box.assigned) shell.classList.add('revealed'); } }
    else if(box.selecting!==null){ shell.style.display='flex'; shell.style.flexDirection='column'; shell.style.justifyContent='space-between'; shell.style.alignItems='center'; shell.style.padding='10px'; const cycle=document.createElement('button'); cycle.className='btn'; cycle.style.padding='6px 10px'; cycle.textContent='Cycle Team'; cycle.addEventListener('click', e=>{ e.stopPropagation(); box.selecting=(box.selecting+1)%state.teams.length; renderBox(box.id); }); const name=document.createElement('div'); name.className='team'; name.textContent=state.teams[box.selecting].name; name.style.margin='8px 0'; const lock=document.createElement('button'); lock.className='btn'; lock.style.padding='6px 10px'; lock.textContent='🔒 Lock In'; lock.addEventListener('click', e=>{ e.stopPropagation(); box.assigned=box.selecting; box.selecting=null; state.teams[box.assigned].boxes.push(box); save(); renderBox(box.id); renderTeams(); }); shell.append(cycle,name,lock); }
    else { const q=document.createElement('div'); q.className='q'; q.textContent='?'; shell.appendChild(q); if(!state.ended){ shell.onclick=()=>{ const prev=state.boxes.find(b=>b.selecting!==null); if(prev){ prev.selecting=null; renderBox(prev.id);} box.selecting=0; renderBox(box.id); }; } else { shell.onclick=null; } }
  }

  // ---------- Game flow ----------
  function startGame(){
    const nTeams = clamp(parseInt(refs.teams?.value)||4,2,10);
    const nBoxes = clamp(parseInt(refs.boxes?.value)||20,6,50);
    const minV = parseInt(refs.minVal?.value)||0;
    const maxV = Math.max(minV, parseInt(refs.maxVal?.value)||500);
    state={ started:true, ended:false, teams:[], boxes:[], reveal:{team:null, shown:new Set()} };
    for(let i=0;i<nTeams;i++) state.teams.push({name:`Team ${i+1}`, color:teamPalette[i%teamPalette.length], boxes:[], total:0});
    const steps=Math.max(0, Math.floor((maxV-minV)/100));
    for(let i=1;i<=nBoxes;i++){ const step=randInt(0,steps); state.boxes.push({id:i, value:minV+step*100, assigned:null, selecting:null}); }
    qs('#setup')?.classList.add('hidden'); qs('#game')?.classList.remove('hidden');
    save(); renderTeams(); renderGrid();
  }
  const endGame=()=>{ state.ended=true; for(const t of state.teams){ t.total=t.boxes.reduce((s,b)=>s+b.value,0); } document.body.style.background=getComputedStyle(document.documentElement).getPropertyValue('--bg-ended'); save(); renderTeams(); renderGrid(); };
  const resetGame=()=>{ state={ started:false, ended:false, teams:[], boxes:[], reveal:{team:null, shown:new Set()} }; clear(); document.body.style.background=getComputedStyle(document.documentElement).getPropertyValue('--bg'); qs('#game')?.classList.add('hidden'); qs('#setup')?.classList.remove('hidden'); };
  const checkWinner=()=>{ if(state.reveal.shown.size!==state.teams.length) return; const max=Math.max(...state.teams.map(t=>t.total)); const winners=state.teams.filter(t=>t.total===max); if(winners.length===1) showWinner(winners[0]); else tieBreaker(winners); };

  // ---------- Tiebreaker & Winner ----------
  function tieBreaker(tied){ const overlay=document.createElement('div'); overlay.style.cssText='position:fixed;inset:0;background:linear-gradient(135deg,#ef4444,#dc2626);display:flex;align-items:center;justify-content:center;z-index:3000;padding:20px;'; const card=document.createElement('div'); card.className='card'; card.style.maxWidth='880px'; const h=document.createElement('h2'); h.textContent='TIE BREAKER!'; h.style.color='#ef4444'; h.style.marginTop='0'; card.appendChild(h); const p=document.createElement('p'); p.textContent=`${tied.map(t=>t.name).join(' & ')} tied with ${tied[0].total} points.`; card.appendChild(p); const grid=document.createElement('div'); grid.className='grid'; card.appendChild(grid); overlay.appendChild(card); document.body.appendChild(overlay); const boxes=Array.from({length:tied.length*2},(_,i)=>({id:i,value=i*100,selected:null,revealed:false})); for(let i=boxes.length-1;i>0;i--){ const j=randInt(0,i); [boxes[i].value,boxes[j].value]=[boxes[j].value,boxes[i].value]; } let order=[...tied].sort(()=>Math.random()-.5), turn=0, allPicked=false; const banner=document.createElement('div'); banner.style.cssText='font-weight:900;margin:10px 0 10px;'; banner.textContent=`${order[0].name}'s turn — pick a box!`; card.insertBefore(banner, grid); function renderTB(){ grid.innerHTML=''; boxes.forEach(b=>{ const el=document.createElement('div'); el.className='box'; el.style.background='#8886'; el.style.backdropFilter='blur(1px)'; el.textContent=b.revealed?b.value:'?'; el.style.color='#fff'; el.style.fontWeight='900'; el.style.fontSize='40px'; if(b.selected===null && !allPicked){ el.addEventListener('click', ()=>{ b.selected=order[turn]; turn++; if(turn>=order.length){ allPicked=true; banner.textContent='All picked — reveal!'; banner.style.color='#10b981'; } else { banner.textContent=`${order[turn].name}'s turn — pick a box!`; } renderTB(); }); } grid.appendChild(el); }); } renderTB(); overlay.addEventListener('click', ()=>{ if(!allPicked) return; boxes.forEach(b=>b.revealed=true); renderTB(); let best=null; boxes.forEach(b=>{ if(b.selected && (best==null || b.value>best.value)) best=b; }); if(best){ showWinner(best.selected); } setTimeout(()=>overlay.remove(), 1200); }, {once:true}); }
  function showWinner(team){ const overlay=document.createElement('div'); overlay.style.cssText='position:fixed;inset:0;background:linear-gradient(135deg,rgba(102,126,234,.9),rgba(118,75,162,.9));display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:3500;'; const trophy=document.createElement('div'); trophy.textContent='🏆'; trophy.style.cssText='font-size:120px;margin-bottom:20px;'; const title=document.createElement('div'); title.textContent='WINNER!'; title.style.cssText='font-size:72px;color:#fff;margin-bottom:10px;font-weight:900;'; const name=document.createElement('div'); name.textContent=team.name; name.style.cssText=`font-size:54px;color:${team.color};background:#fff;padding:16px 40px;border-radius:20px;margin-bottom:10px;font-weight:900;`; const score=document.createElement('div'); score.textContent=`Score: ${team.total}`; score.style.cssText='font-size:36px;color:#fff;'; const close=document.createElement('button'); close.className='btn'; close.textContent='Close'; close.style.marginTop='24px'; close.addEventListener('click', ()=>overlay.remove()); overlay.append(trophy,title,name,score,close); document.body.appendChild(overlay); }

  // ---------- Init ----------
  function init(){
    collectRefs();
    // Wire controls
    on(refs.start,'click', startGame);
    on(refs.addTeam,'click', ()=>{ if(state.ended) return alert('Cannot add teams after the game has ended.'); const n=state.teams.length+1; state.teams.push({name:`Team ${n}`, color:teamPalette[(n-1)%teamPalette.length], boxes:[], total:0}); save(); renderTeams(); });
    on(refs.end,'click', endGame);
    on(refs.reset,'click', ()=>{ if(confirm('Reset and lose current game?')) resetGame(); });
    on(refs.fullscreen,'click', ()=>{ if(!document.fullscreenElement){ document.documentElement.requestFullscreen().catch(()=>{}); } else { document.exitFullscreen(); } });

    // Effects toggles
    const optsLoad = ()=>{ try{return JSON.parse(localStorage.getItem(OPTS))||{fx:true,density:50}}catch{return {fx:true,density:50}} };
    const optsSave = (o)=>localStorage.setItem(OPTS, JSON.stringify(o));
    const opts = optsLoad();
    if(refs.fxToggle) refs.fxToggle.checked = !!opts.fx;
    if(refs.fxDensity) refs.fxDensity.value = String(opts.density);
    FX.init({fx:opts.fx, density:opts.density});
    on(refs.fxToggle,'change', ()=>{ opts.fx = !!refs.fxToggle.checked; optsSave(opts); FX.setEnabled(opts.fx); });
    on(refs.fxDensity,'input', ()=>{ opts.density = clamp(parseInt(refs.fxDensity.value)||0,0,100); optsSave(opts); FX.setDensity(opts.density); });

    // Restore
    if(load() && state.started){ qs('#setup')?.classList.add('hidden'); qs('#game')?.classList.remove('hidden'); if(state.ended) document.body.style.background=getComputedStyle(document.documentElement).getPropertyValue('--bg-ended'); renderTeams(); renderGrid(); }
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else {
    init();
  }
})();