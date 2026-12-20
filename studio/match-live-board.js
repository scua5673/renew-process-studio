/* 실시간 경기에서 쓰는 PROCESS 보드. 한 경기의 국면을 바꿀 때만 편집 이력을 비운다. */
window.PSMatchLiveBoard = (function(L){
  'use strict';
  const el = id=>document.getElementById(id);
  const clone = v=>JSON.parse(JSON.stringify(v));
  let frame, active, mounted, timer, loading, last, observer, fit;
  function key(c) { return [c.owner,c.m.id,c.fmt,c.l.phase||'attack'].join('/'); }
  function stamp(s) { return JSON.stringify([s.players,s.ball,s.kick,s.size,s.process,s.phase,s.fullCourt,s.portrait]); }
  function paint() {
    const a = active;
    if (!a || mounted !== frame || frame.hidden) return;
    const {c,scene} = a, w=frame.contentWindow, k=key(c), signature=stamp(scene);
    if (last && last.k===k && signature===last.signature) return;
    loading = true;
    try {
      const snap = L.vaultItem(w.PSPhoneBoard,scene).snap;
      if (!last || last.k!==k) w.__matchSurface.reset();
      w.loadSnap(clone(snap));
      last = {k,signature,snap:w.captureSnap()};
    } finally { loading=false; }
  }
  function sync() {
    clearTimeout(timer);
    const a=active;
    if (!a || !last || loading || mounted!==frame || frame.hidden || !a.canWrite() || key(a.c)!==last.k) return;
    const w=frame.contentWindow;
    if (w.psDragging()) {timer=setTimeout(sync,80);return;}
    const sn=w.captureSnap(), prev=last.snap;
    if (JSON.stringify(prev)===JSON.stringify(sn)) return;
    const {c}=a, {pos,l}=c;
    const api=w.PSPhoneBoard, n=c.fmt==='futsal'?'5':c.fmt==='8'?'8':'11', sp=api.SPECS[n];
    const point=(p,kind)=>{
      const t=api.local(n,p.x,p.y);
      if (kind==='token' && L.setPiece(l.phase)) return L.livePoint(l.phase,100-100*t.y/sp.h,100*t.x/sp.w);
      const handle=kind==='control';
      const clamp=v=>Math.max(handle?-100:0,Math.min(handle?200:100,Math.round(100*v)/100));
      return {x:clamp(100-100*t.y/sp.h),y:clamp(100*t.x/sp.w)};
    };
    const moved=(p,q)=>!q || p.x!==q.x || p.y!==q.y;
    const older=new Map(prev.players.map(p=>[p.id,p]));
    const changed=new Map(sn.players.map(p=>[p.id,p]));
    function team(tokens,base,away) {
      return tokens.map((t,i)=>{
        const id=base+i+1, p=changed.get(id), old=older.get(id);
        if (!p) return t;
        const edit=away && (!old || old.num!==p.num);
        if (!edit && !moved(p,old)) return t;
        return {...t,...point(p,'token'),num:edit ? String(p.num||'') : t.num};
      });
    }
    const home=team(pos.coords,0,false), opp=team(pos.opp,home.length,true);
    if (home.some((p,i)=>p!==pos.coords[i])) pos.coords=l.home=home;
    if (opp.some((p,i)=>p!==pos.opp[i])) {
      pos.opp=l.opp=opp;
      pos.form=l.form='';
    }
    const kick=sn.drawings.find(d=>d.liveCorner), oldKick=prev.drawings.find(d=>d.liveCorner);
    let redraw=false;
    if (L.setPiece(l.phase) && sn.pitchView!==prev.pitchView && ['half','full'].includes(sn.pitchView)) {
      l.fullCourt=sn.pitchView==='full';
      redraw=true;
    }
    if (sn.ball && moved(sn.ball,prev.ball)) {
      l.ball=point(sn.ball);
      if (kick) { l.corner={...l.corner,control:null}; redraw=true; }
    } else if (!sn.ball && prev.ball) {
      delete l.ball;
      delete l.corner;
      redraw=true;
    }
    if (oldKick && !kick && l.corner) {l.corner={...l.corner,swing:'off'};redraw=true;}
    if (kick && sn.ball && kick.pts[1] && JSON.stringify(kick.pts)!==JSON.stringify(oldKick?.pts)) {
      const [start,end,ctrl]=kick.pts;
      if (moved(start,oldKick?.pts[0])) l.ball=point(start);
      const inside=ctrl && ctrl.x<(start.x+end.x)/2;
      const swing=inside!==l.phase.startsWith('defense') ? 'in' : 'out';
      l.corner={...l.corner,swing,aim:'custom',target:point(end),control:ctrl ? point(ctrl,'control') : null};
      redraw=true;
    }
    // 경기 명단은 교체 카드로 관리한다. 추가 토큰·도구·유니폼·그림은 이 국면에만 속한다.
    const saved=clone(sn);
    saved.drawings=saved.drawings.filter(d=>!d.liveCorner);
    delete saved.customImages;
    delete saved.pitchImg;
    if (sn.tokenScale!==prev.tokenScale) {
      const sizes=api.TOKF.map(f=>Math.abs(.8*f-sn.tokenScale));
      l.tokenSize=sizes.indexOf(Math.min(...sizes))+1;
    }
    l.process=saved;
    last.snap=sn;
    a.persist();
    a.scene=a.capture();
    last.signature=redraw ? '' : stamp(a.scene);
    if (redraw) a.refresh();
  }
  function watch() {
    if (loading || !active || !last || frame.hidden) return;
    clearTimeout(timer);
    timer=setTimeout(sync,60);
  }
  function mount(f) {
    if (frame!==f || !active) return;
    const w=f.contentWindow;
    if (!w.__matchSurface || !w.PSPhoneBoard) return;
    mounted=f;
    fit();
    const doc=w.document;
    w.__psPages?.stash();
    w.__matchSurface.changed=watch;
    for (const type of ['pointerup','keyup','change','click']) doc.addEventListener(type,watch,true);
    // 원래 보드의 편집 도크와 설정을 유지하고, 페이지 관리는 경기 상황 단추로 대체한다.
    for (const id of ['boardManualSave','vaultSave']) {
      const b=doc.getElementById(id);
      if (b) b.hidden=true;
    }
    let down;
    doc.addEventListener('pointerdown',e=>{
      active?.dismiss();
      const tok=e.target.closest('.token[data-id]');
      down=tok && {x:e.clientX,y:e.clientY,id:+tok.dataset.id};
    },true);
    doc.addEventListener('pointerup',e=>{
      if (down && active && active.canWrite() && Math.hypot(down.x-e.clientX,down.y-e.clientY)<4) active.pick(down.id-1);
      down=null;
    },true);
    doc.addEventListener('keydown',e=>{
      if (e.key==='Escape' && !w.document.querySelector('[role="dialog"]') && el('matchLivePanel').classList.contains('lm-zoom')) {
        if (el('matchLivePanel').dataset.open) active?.dismiss();
        else el('matchLivePanel').querySelector('[data-lm="zoom"]').click();
      }
    });
    paint();
  }
  // 좁은 화면에서도 폰보드와 같은 유니폼을 쓴다. 원본 편집기를 로드하기 전에는 번호만 표시한다.
  function uniforms(o,w) {
    if (active!==o || !o.quick || !w?.PSPhoneBoard?.jersey) return;
    const colors=o.scene.process?.teamColors, kit=colors && {us:colors.blue,op:colors.red};
    el('liveField').querySelectorAll('.home,.away').forEach((b,i)=>{
      const label=b.firstChild, p=o.scene.players[i];
      if (!p || label?.nodeType!==3 || b.classList.contains('vacant')) return;
      const svg=w.PSPhoneBoard.jersey(label.textContent,p.team,p.gk,kit);
      b.classList.add('lm-jersey');
      label.remove();
      b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="-23 -23 46 46">'+svg+'</svg>');
    });
  }
  function show(o) {
    const host=el('liveStudio'), simple=el('livePitch');
    if (frame && frame.parentNode!==host) dispose();
    active=o;
    const use=!o.quick;
    host.parentElement.classList.toggle('lm-process',use);
    simple.hidden=use;
    host.hidden=!use;
    if (!use) {
      if (mounted) uniforms(o,mounted.contentWindow);
      else if (typeof parent.psMatchBoardReady==='function') parent.psMatchBoardReady(w=>uniforms(o,w));
      if (!frame) return;
    }
    if (!frame) {
      const f=frame=document.createElement('iframe');
      f.title='프로세스 보드';
      f.id='liveProcessBoard';
      f.onload=()=>mount(f);
      f.src='board.html';
      // 원본 도크의 최소 폭을 유지한 채 경기장과 함께 축소한다.
      fit=()=>{
        const width=host.clientWidth;
        if (!width || f!==frame) return;
        if (mounted===f) tools();
        const factor=Math.min(1,width/800);
        const portrait=getComputedStyle(el('livePitch')).getPropertyValue('--portrait').trim()==='1';
        const height=active && L.halfCourt(active.c.l) ? 820 : portrait ? 1360 : 664;
        host.classList.toggle('lm-fit',factor<1);
        host.style.height=factor<1 ? Math.ceil(height*factor)+'px' : '';
        f.style.height=factor<1 ? height+'px' : '';
        f.style.transform=factor<1 ? 'scale('+factor+')' : '';
      };
      const resize=fit;
      observer=new ResizeObserver(()=>requestAnimationFrame(resize));
      observer.observe(host);
      fit();
      host.appendChild(f);
    }
    frame.hidden=!use;
    frame.inert=!o.canWrite();
    if (use) {fit();paint();}
  }
  function dispose() {
    clearTimeout(timer);
    observer?.disconnect();
    frame?.remove();
    frame=mounted=active=last=fit=null;
  }
  document.addEventListener('pointerdown',sync,true);
  window.addEventListener('pagehide',sync);
  // 개인 작업 보드의 도크 접기·펼치기 설정은 변경하지 않는다.
  function tools() {
    const panel=el('matchLivePanel'), wide=panel.classList.contains('lm-wide');
    const w=mounted.contentWindow, doc=w.document, draw=panel.classList.contains('lm-draw');
    const menu=panel.classList.contains('lm-menu');
    const toggle=(id,hide)=>{
      const el=doc.getElementById(id);
      if (!el) return;
      if (hide && !el.hasAttribute('data-lm-hidden')) {
        el.setAttribute('data-lm-hidden',el.style.display);
        el.style.setProperty('display','none','important');
      } else if (!hide && el.hasAttribute('data-lm-hidden')) {
        el.style.display=el.getAttribute('data-lm-hidden');
        el.removeAttribute('data-lm-hidden');
      }
    };
    toggle('boardPageStrip',wide && !menu);
    toggle('ps-command-dock',wide && !draw);
    if (wide && (draw || menu)) doc.body.classList.remove('cmd-dock-folded');
    panel.querySelector('[data-lm="draw"]').setAttribute('aria-pressed',String(draw));
    panel.querySelector('[data-lm="native"]').textContent=menu ? '보드 메뉴 접기' : '보드 메뉴 열기';
    w.__matchSurface.fit?.();
  }
  function toggleTools(what) {
    const on=el('matchLivePanel').classList.toggle(what==='draw' ? 'lm-draw' : 'lm-menu');
    if (!mounted) return;
    if (what==='draw' && !on) {
      mounted.contentWindow.__psDockFloat?.hide?.();
      mounted.contentDocument.querySelector('#toolSeg [data-tool="move"]:not(.on)')?.click();
    }
    tools();
  }
  return {show,sync,dispose,toggleTools,resize:()=>fit?.()};
})(window.PSMatchLive);
