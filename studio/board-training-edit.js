/* Training editing: one coordinate system for mixed selections, optional grid,
   position locks, bibs and text styles. Existing document/undo paths own writes. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root) return;
  root.PSBoardEdit = api;
  root.__psLookExt = root.__psLookExt || {};
  root.__psLookExt.editGrid = {def: 0, ok: function (v) { return [0,1,2,3,5,10].indexOf(+v) >= 0; }};
  root.__editGrid = 0;
  root.document.addEventListener('DOMContentLoaded', function () { api.install(root); });
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var NF = typeof module === 'object' && module.exports ? require('./board-name-font.js') : window.PSNameFont;
  var NS = 'http://www.w3.org/2000/svg';
  var BIBS = [['', '없음'], ['#facc15', '노랑'], ['#fb923c', '주황'], ['#4ade80', '초록'], ['#38bdf8', '하늘'], ['#f472b6', '분홍']];
  function hex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : ''; }
  function center(o) {
    if (!o) return null;
    if (Number.isFinite(o.x) && Number.isFinite(o.y)) return {x:o.x,y:o.y};
    if (!Array.isArray(o.pts) || !o.pts.length || o.type === 'link') return null;
    var p = o.pts.filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
    if (!p.length) return null;
    return {x:(Math.min.apply(null,p.map(q=>q.x))+Math.max.apply(null,p.map(q=>q.x)))/2,
      y:(Math.min.apply(null,p.map(q=>q.y))+Math.max.apply(null,p.map(q=>q.y)))/2};
  }
  function translate(o, dx, dy) {
    if (!o || o.locked || !Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    if (Number.isFinite(o.x) && Number.isFinite(o.y)) { o.x+=dx;o.y+=dy; }
    else if (center(o)) { o.pts=o.pts.map(function(p){return Object.assign({},p,{x:p.x+dx,y:p.y+dy});});delete o.tk; }
    else return false;
    return !!(dx || dy);
  }
  function alignPlan(items, mode, vertical, flip) {
    var axis = /X$/.test(mode) ? 'x' : 'y';
    if (vertical) axis = axis === 'x' ? 'y' : 'x';
    if (!/^(rowY|colX|distX|distY|distDiag|minX|maxX|minY|maxY)$/.test(mode)) return [];
    var a=items.filter(o=>o&&!o.locked).map(o=>({o,p:center(o)})).filter(v=>v.p);
    if(a.length<2)return [];
    if (mode==='distDiag') {
      if(a.length<3)return [];
      // Canonical pitch order breaks equal-distance/projection ties independently
      // of selection order, orientation and screen projection.
      a.sort((u,v)=>u.p.x-v.p.x||u.p.y-v.p.y||String(u.o.id||'').localeCompare(String(v.o.id||'')));
      var left=0,right=1,best=-1;
      for(var i=0;i<a.length;i++)for(var j=i+1;j<a.length;j++){
        var dist=(a[j].p.x-a[i].p.x)**2+(a[j].p.y-a[i].p.y)**2;
        if(dist>best){best=dist;left=i;right=j;}
      }
      if(best<1e-16)return [];
      var start=a[left],end=a[right],dx=end.p.x-start.p.x,dy=end.p.y-start.p.y;
      var middle=a.filter(v=>v!==start&&v!==end);
      middle.sort((u,v)=>((u.p.x-start.p.x)*dx+(u.p.y-start.p.y)*dy)-((v.p.x-start.p.x)*dx+(v.p.y-start.p.y)*dy));
      return middle.map((v,i)=>({o:v.o,dx:start.p.x+dx*(i+1)/(a.length-1)-v.p.x,dy:start.p.y+dy*(i+1)/(a.length-1)-v.p.y})).filter(v=>Math.abs(v.dx)+Math.abs(v.dy)>1e-8);
    }
    if (/^dist/.test(mode)) {
      if(a.length<3)return [];
      a.sort((u,v)=>u.p[axis]-v.p[axis]);
      var first=a[0].p[axis],step=(a[a.length-1].p[axis]-first)/(a.length-1);
      a.forEach((v,i)=>v.target=first+step*i);
    } else {
      var values=a.map(v=>v.p[axis]), edge=/^(min|max)/.test(mode);
      var reverse=vertical && (/X$/.test(mode)?!!flip:!flip);
      var target=edge?((/^min/.test(mode)!==reverse)?Math.min.apply(null,values):Math.max.apply(null,values)):values.reduce((sum,v)=>sum+v,0)/a.length;
      a.forEach(v=>v.target=target);
    }
    return a.map(v=>({o:v.o,dx:axis==='x'?v.target-v.p.x:0,dy:axis==='y'?v.target-v.p.y:0})).filter(v=>Math.abs(v.dx)+Math.abs(v.dy)>1e-8);
  }
  function snapAllowed(e,enabled,temporary){return !temporary&&(!!(e&&(e.metaKey||e.ctrlKey))||!!enabled);}
  /* 3.302 — 훈련 편집기의 격자(auto)는 붙는 것이 기본이라 ⌘/Ctrl 이 «이번만 자유롭게»다. 그 밖(작전판 · 격자 없는 훈련 · 편집기에서 끈 때)은 snapAllowed 그대로 */
  function moveSnap(e,enabled,temporary,auto){return auto&&enabled?!temporary&&!(e&&(e.metaKey||e.ctrlKey)):snapAllowed(e,enabled,temporary);}
  function snapPoint(p, grid, others, pitch, tolerance) {
    var r={x:p.x,y:p.y,gx:null,gy:null};
    if(grid && grid.sx>0 && grid.sy>0) {
      r.x=grid.x0+Math.round((p.x-grid.x0)/grid.sx)*grid.sx;
      r.y=grid.y0+Math.round((p.y-grid.y0)/grid.sy)*grid.sy;
      r.gx=r.x;r.gy=r.y;return r; // A grid intersection must stay on the grid.
    }
    var tx=tolerance||7,ty=tx;
    (others||[]).concat(pitch?[pitch]:[]).forEach(function(q){
      if(!q)return;var dx=Math.abs(q.x-p.x),dy=Math.abs(q.y-p.y);
      if(dx<tx){r.x=q.x;r.gx=q.x;tx=dx;}if(dy<ty){r.y=q.y;r.gy=q.y;ty=dy;}
    });return r;
  }
  // All math stays in pitch coordinates, including when a saved landscape file
  // is viewed vertically. A hint can only select a valid lattice intersection.
  function handPoint(u,g,peers,scale,box,radius){
    var r=snapPoint(u,g),epsilon=.001;
    var hint=null,score=Infinity;
    for(const axis of ['x','y']){
      const row=axis==='x'?'y':'x', step=g['s'+axis], cross=g['s'+row];
      const tolerance=Math.min(10/scale,.86*cross);
      // Prefer an existing row if a finger landed just beyond a cell midpoint.
      let near=tolerance, target=r[row];
      for(const pt of peers){
        const d=Math.abs(pt[row]-u[row]);
        if(d>=near || Math.abs(pt[axis]-r[axis])<step*1.5)continue;
        const idx=Math.round((pt[row]-g[row+'0'])/cross);
        const line=g[row+'0']+idx*cross;
        if(Math.abs(pt[row]-line)<epsilon){near=d;target=line}
      }
      r[row]=target;
    }
    // Look for an equal next gap or the centre of two neighbours. Avoid pulling
    // a player onto an occupied point, and never redistribute existing objects.
    for(const axis of ['x','y']){
      const row=axis==='x'?'y':'x', step=g['s'+axis], origin=g[axis+'0'];
      const line=peers.filter(p=>Math.abs(p[row]-r[row])<epsilon)
        .map(p=>p[axis]).filter(v=>Math.abs(origin+Math.round((v-origin)/step)*step-v)<epsilon)
        .sort((a,b)=>a-b);
      if(line.length<2)continue;
      const right=line.findIndex(v=>v>=u[axis]), i=right<0?line.length:right;
      const candidate=(a,b,c)=>{
        if(a==null||b==null||Math.abs(a-b)<1.99*step)return;
        const v=origin+Math.round((c-origin)/step)*step, d=Math.abs(v-u[axis]);
        if(Math.abs(v-c)>epsilon||d>Math.min(13/scale,1.22*step)||d>=score)return;
        if(line.some(x=>Math.abs(x-v)<1.99*step))return;
        hint={axis,values:[a,b,v].sort((x,y)=>x-y),v};score=d;
      };
      if(i>=2)candidate(line[i-2],line[i-1],2*line[i-1]-line[i-2]);
      if(i>0&&i<line.length)candidate(line[i-1],line[i],(line[i-1]+line[i])/2);
      if(i+1<line.length)candidate(line[i],line[i+1],2*line[i]-line[i+1]);
    }
    if(hint)r[hint.axis]=hint.v;
    if(box)for(const [axis,i] of [['x',0],['y',1]]){
      const step=g['s'+axis], origin=g[axis+'0'];
      const lo=Math.ceil((box[i]+radius-origin)/step-epsilon);
      const hi=Math.floor((box[i]+box[i+2]-radius-origin)/step+epsilon);
      if(lo<=hi){
        const old=r[axis];
        r[axis]=Math.min(origin+hi*step,Math.max(origin+lo*step,old));
        if(Math.abs(old-r[axis])>epsilon)hint=null;
      }
    }
    return {x:r.x,y:r.y,gx:r.x,gy:r.y,hand:true,gap:hint,scale};
  }
  function textStyle(d) {
    d=d||{};return {textWeight:[400,700,900].includes(+d.textWeight)?+d.textWeight:700,
      textItalic:d.textItalic===true,textAngle:Number.isFinite(+d.textAngle)?Math.max(-180,Math.min(180,+d.textAngle)):0,
      textFont:NF.ok(d.textFont)?d.textFont:'base'};
  }
  function textFamily(d){return NF.stack(textStyle(d).textFont)||"Pretendard,-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";}
  function textPoint(d,p,vertical,flip){var c=d.pts[0],a=(((vertical?(flip?-90:90):0)+textStyle(d).textAngle)*Math.PI/180),x=p.x-c.x,y=p.y-c.y;return {x:x*Math.cos(a)+y*Math.sin(a),y:-x*Math.sin(a)+y*Math.cos(a)};}
  function bibColor(p){return p&&!p.coach?hex(p.bib):'';}
  function bibPath(){return 'M-9 -18L-5 -18Q0 -10 5 -18L9 -18L10 -8L14 -4L12 17Q0 21 -12 17L-14 -4L-10 -8Z';}
  function install(win) {
    var doc=win.document, body=doc.body, panel, toggle, additive=false,lastDrawingTap=null,lastDrawingTime=0;
    function S(){return typeof state!=='undefined'?state:null;}
    function selected(){return typeof multiSel!=='undefined'&&multiSel.length?multiSel.slice():(typeof sel!=='undefined'&&sel&&sel.ref?[sel.ref]:[]);}
    function tokenNode(o){var id=o===S().ball?'ball':String(o.id);return Array.from(doc.querySelectorAll('#tokenLayer .token')).find(g=>g.getAttribute('data-id')===id);}
    function editable(){var s=S();return !!s&&!(win.psPhoneBoardReadOnly&&win.psPhoneBoardReadOnly())&&!s.boardLocked&&!win.__vaultReadOnly&&!win.__animExport&&!doc.getElementById('psRoHide')&&!body.classList.contains('comm-viewing')&&!body.classList.contains('focus-board')&&!(win.communityBoardReadOnly&&win.communityBoardReadOnly());}
    function finish(){win.renderTokens();win.renderDrawings();win.updateDelUI();win.updateAlignBar();win.autoSaveAnimFrame();win.boardSaveLive();sync();}
    function wrap(name,after){var old=win[name];if(typeof old!=='function')return;win[name]=function(){var r=old.apply(this,arguments);after.apply(this,arguments);return r;};}
    function grid(u){
      var q=win.PR(),n=+win.__editGrid;
      if(n>0)return {x0:q.L,y0:q.T,sx:M2U(n),sy:M2U(n)};
      if(doc.documentElement.dataset.pitch!=='train')return null;
      /* 3.338 — 운동장이 여럿이면 훈련 격자는 카드마다(board-train-grid.js) — 놓는 자리(u)의 카드 칸으로 */
      var g=win.__trainGridSpec;return u&&g&&g.cards&&win.PSTrainGrid?win.PSTrainGrid.pick(g,u):g;
    }
    // Mobile placement is a device preference. Keep the desktop magnet,
    // saved grid intervals, pen snapping and ball movement independent.
    var handOn=true;
    try{handOn=win.localStorage.getItem('ps_hand_grid_v1')!=='0';}catch(_){handOn=true;}
    function hand(){return !!(win.PSHand&&win.PSHand.gridContext&&win.PSHand.gridContext());}
    function handGrid(u){
      var native=grid(u);
      if(native&&native.sx>0&&native.sy>0)return native;
      var q=win.PR(),sp=win.pitchSpec(),tg=win.PSTrainGrid;
      if(sp.blank||!tg)return {x0:q.L,y0:q.T,sx:win.mppNow(),sy:win.mppNow()};
      var rects=win.__psPitchRects, multi=S().pitchN>1&&Array.isArray(rects)&&rects.length&&doc.getElementById('ps-multipitch');
      var plan=tg.plan({pitch:'train',spec:sp,pr:q,gap:'def',multi:multi,rects:rects});
      return tg.pick(tg.spec(plan),u);
    }
    function handSnap(u,o,kind,skip){
      var s=S(),g=handGrid(u),m=doc.getElementById('tokenLayer').getScreenCTM();
      var scale=m&&Math.hypot(m.a,m.b)||1;
      var peers=(kind==='equip'?s.equipment:s.players).filter(p=>p!==o&&!skip.includes(p)&&p.team===o.team);
      return handPoint(u,g,peers,scale,win.PSBoardBounds.box(),21*win._tokScaleOf(o));
    }
    function handDrop(cat,val,u,e){
      if(!hand()||!u||!editable()||!api.snapEnabled(e))return null;
      var obj={team:cat==='equip'||cat==='coach'?val:cat};
      return handSnap(u,obj,cat==='equip'?'equip':'player',[]);
    }
    api.handDrop=handDrop;
    api.handEnabled=()=>handOn;
    api.toggleHand=function(){
      if(!hand()||!editable())return;
      setSnap(!handOn);sync();
    };
    function paintGrid(){
      var layer=doc.getElementById('snapGuideLayer'),n=doc.getElementById('psEditGrid');
      if(!layer)return;if(n)n.remove();if(!(win.__editGrid>0))return;
      var q=win.PR(),g=grid(),d=[];
      for(var x=q.L;x<=q.R+.1;x+=g.sx)d.push('M'+x+' '+q.T+'V'+q.B);
      for(var y=q.T;y<=q.B+.1;y+=g.sy)d.push('M'+q.L+' '+y+'H'+q.R);
      n=doc.createElementNS(NS,'path');n.id='psEditGrid';n.setAttribute('d',d.join(' '));n.setAttribute('fill','none');n.setAttribute('stroke',doc.documentElement.dataset.pitch==='white'||doc.documentElement.dataset.pitch==='train'?'#64748b':'#ffffff');n.setAttribute('stroke-opacity','.24');n.setAttribute('stroke-width','.8');n.setAttribute('pointer-events','none');layer.prepend(n);
    }
    var freeOnce=false,freePid=null,freeContext=null,pointEvent=null,freeVersion=0;
    function context(){return [S(),S().tool].concat(selected());}
    function syncFree(){var b=panel&&panel.querySelector('[data-free]');if(b)b.setAttribute('aria-pressed',String(freeOnce));}
    function resetFree(){freeVersion++;freeOnce=false;freePid=null;freeContext=null;syncFree();if(toggle&&!additive)toggle.textContent='배치 도구';}
    /* 3.302 — 훈련 편집기(body.editing)에 격자가 있으면(훈련 피치 · «격자 간격») 선수 · 장비를 놓거나 끌 때 교차점에 붙는 것이 기본이다
       (사용자 11/16 «훈련만들기로 들어가면 자동으로 훈련격자로 해서 정렬 잘 할 수 있게끔»). 편집기 값은 기기 키 ps_edit_snap_v1
       (없음 = 켬 · '1' = 켬 + 한 번 알림 · '0' = 끔) — 작전판의 «끌기 자석»(cs_drag_snap_v1 · 기본 끔)과 따로다.
       보드 설정 › 끌기 자석 줄과 배치 도구의 «격자·안내선에 맞추기»는 지금 문맥의 값을 보이고 바꾼다(_dragSnapOn 을 감싼다).
       선 끝(패스 · 런 · 직선 …)은 선수에 묶이는 것(2.719)이 먼저라 예전 규칙 그대로 — ⌘/Ctrl 이거나 작전판 자석까지 켠 기기에서만 격자에 붙는다. */
    var EDIT_SNAP='ps_edit_snap_v1',deviceSnap=win._dragSnapOn,memPref=null,told=false,snapBase=null;
    function editCtx(){return body.classList.contains('editing')&&!!grid();}
    function editPref(){if(memPref!==null)return memPref;try{return win.localStorage.getItem(EDIT_SNAP)!=='0';}catch(_){return true;}}
    function desktopMagnet(){return editCtx()?editPref():deviceSnap();}
    win._dragSnapOn=function(){return hand()?handOn:desktopMagnet();};
    function pointSnap(e){return snapAllowed(e,deviceSnap()&&(!editCtx()||editPref()),freeOnce);}
    /* 손가락 기기(아이패드)는 ⌘/Ctrl 이 없다 — 그 말을 뺀 문장으로 */
    function keysHere(){try{return !(win.matchMedia&&win.matchMedia('(pointer:coarse)').matches);}catch(_){return true;}}
    function tell(){
      if(told)return;told=true;
      try{if(win.localStorage.getItem(EDIT_SNAP)!==null)return;win.localStorage.setItem(EDIT_SNAP,'1');}catch(_){return;}
      win.setTimeout(function(){win.toast(keysHere()?'훈련 격자 칸에 맞춰 놓입니다 — ⌘/Ctrl 을 누른 채 끌면 자유롭게 · 끄기는 보드 설정 › 끌기 자석':'훈련 격자 칸에 맞춰 놓입니다 — 끄기는 보드 설정 › 끌기 자석');},350);
    }
    function syncSnapUI(){
      var on=win._dragSnapOn(),seg=doc.getElementById('dragSnapSeg'),hint=doc.getElementById('bsSnapHint');
      if(seg)Array.from(seg.children).forEach(function(b){b.classList.toggle('on',(b.dataset.ds==='1')===on);});
      if(hint){if(snapBase===null)snapBase=hint.textContent;var t=hand()?'선수와 장비를 이동하거나 놓을 때 격자에 맞춥니다':editCtx()?(keysHere()?'훈련 편집기는 격자 칸에 붙는 것이 기본입니다 · ⌘/Ctrl 을 누르면 잠깐 풀립니다':'훈련 편집기는 격자 칸에 붙는 것이 기본입니다'):snapBase;if(hint.textContent!==t)hint.textContent=t;}
    }
    function setSnap(on){
      if(hand()){
        handOn=!!on;resetFree();
        try{win.localStorage.setItem('ps_hand_grid_v1',on?'1':'0');}catch(_){win.toast('격자 설정은 이번에만 적용됩니다');}
        syncSnapUI();return;
      }
      if(!editCtx()){var b=doc.querySelector('#dragSnapSeg [data-ds="'+(on?'1':'0')+'"]');if(b)b.click();else try{win.localStorage.setItem('cs_drag_snap_v1',on?'1':'0');}catch(_){}return;}
      told=true;memPref=null;try{win.localStorage.setItem(EDIT_SNAP,on?'1':'0');}catch(_){memPref=on;}
      syncSnapUI();win.toast(on?'훈련 편집기 자석 켬':keysHere()?'훈련 편집기 자석 끔':'훈련 편집기 자석 끔');
    }
    api.snapEnabled=function(e,kind){
      if(kind!=='ball'&&hand())return moveSnap(e,handOn,freeOnce,true);
      var auto=editCtx(),on=moveSnap(e,auto?editPref():deviceSnap(),freeOnce,auto);if(on&&auto&&!told&&editPref())tell();return on;};
    api.pointGridActive=function(e){return !!grid()&&pointSnap(e||pointEvent);};
    api.snapEditPoint=function(u,e){var g=grid(u);if(!g||!pointSnap(e||pointEvent))return u;var p=snapPoint(u,g,[],null,7);return {x:p.x,y:p.y};};
    var anchorEnds=win._anchorEnds;win._anchorEnds=function(d){return grid()&&pointSnap(pointEvent)?false:anchorEnds(d);};
    /* 대기 줄에서 끌어 놓기 · 장비 연속 찍기 · 역할 도장은 모두 dropToken 을 지난다 — 편집기 격자에서는 놓는 자리도 교차점으로(작전판은 그대로) */
    var dropToken=win.dropToken;
    if(typeof dropToken==='function')win.dropToken=function(cat,val,u){
      var a=Array.prototype.slice.call(arguments);
      if(hand()){
        var snap=handDrop(cat,val,u,pointEvent);
        if(snap)a[2]=Object.assign({},u,{x:snap.x,y:snap.y});
        if(freeOnce)resetFree();
        return dropToken.apply(this,a);
      }
      var g=u&&Number.isFinite(u.x)&&Number.isFinite(u.y)&&editCtx()&&editable()&&api.snapEnabled(pointEvent)?grid(u):null;
      if(g){var p=snapPoint(u,g,[],null,7);a[2]=Object.assign({},u,{x:p.x,y:p.y});}
      return dropToken.apply(this,a);
    };
    var snapSeg=doc.getElementById('dragSnapSeg');
    if(snapSeg)snapSeg.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('button[data-ds]');if(!b||(!editCtx()&&!hand()))return;e.stopPropagation();setSnap(b.dataset.ds==='1');sync();},true);
    ['beginDraw','moveDraw','polyTap','polyPreview'].forEach(function(name){
      var original=win[name];win[name]=function(u){
        var type=name==='moveDraw'&&typeof _draw!=='undefined'&&_draw?_draw.type:S().tool;
        if(/^(pass|run|dribble|shot|line|dashline|poly)$/.test(type)&&u)u=api.snapEditPoint(u);
        return original.call(this,u);
      };
    });
    // WebKit may run microtasks between native event listeners. Keep modifiers
    // and one-shot suppression through the target listener and its final drag flush.
    ['pointerdown','pointermove','pointerup','pointercancel'].forEach(function(type){doc.addEventListener(type,function(e){pointEvent=e;win.setTimeout(function(){if(pointEvent===e)pointEvent=null;},0);},true);});
    doc.addEventListener('pointerdown',function(e){
      if(freeOnce&&freePid===null&&editable()&&e.target.closest&&e.target.closest('#board'))freePid=e.pointerId;
    },true);
    ['pointerup','pointercancel'].forEach(function(type){win.addEventListener(type,function(e){if(e.pointerId===freePid){var version=freeVersion;win.setTimeout(function(){if(version===freeVersion)resetFree();},0);}},true);});
    win.addEventListener('blur',resetFree);
    win.snapDrag=function(p,kind,u){
      var s=S(),skip=selected();if(!skip.includes(p))skip=[p];
      if(hand()&&kind!=='ball'&&(s.players.includes(p)||s.equipment.includes(p))){
        return handSnap(u,p,s.equipment.includes(p)?'equip':'player',skip);
      }
      var others=[].concat(s.players,s.equipment,s.drawings,s.ball?[s.ball]:[]).filter(o=>!skip.includes(o)).map(center).filter(Boolean),q=win.PR();
      return snapPoint(u,grid(u),others,{x:q.CX,y:q.CY},7);
    };
    api.snapDelta=function(group,anchor,dx,dy,e){
      var item=group.find(v=>v.o===anchor)||group.find(v=>!v.locked);
      /* 3.302 — 그림(구역 · 선 · 론도 그리드)을 잡고 끄는 것은 선 끝과 같은 예전 규칙(pointSnap): 편집기의 «격자에 붙기» 기본값은 선수 · 장비만.
         그림은 테두리가 아니라 가운데가 교차점으로 당겨져 포인터를 벗어난다(CI rondo-grid «the grid moves with the pointer»). */
      if(!(item&&item.draw?pointSnap(e):api.snapEnabled(e))){win.drawSnapGuides(null,null);return {x:dx,y:dy};}
      var c=item&&(item.draw?center({pts:item.pts0}):{x:item.x0,y:item.y0});
      if(!c)return {x:dx,y:dy};var p=win.snapDrag(anchor,'group',{x:c.x+dx,y:c.y+dy});win.drawSnapGuides(p.gx,p.gy,p);return {x:p.x-c.x,y:p.y-c.y};
    };
    win.alignMulti=function(mode){
      if(!editable())return;var items=selected(),plan=alignPlan(items,mode,S().orientation==='v',!!S().spFlip);
      if(!plan.length){win.toast('움직일 항목을 '+(/^dist/.test(mode)?'3':'2')+'개 이상 선택하세요');return;}
      win.pushUndo();plan.forEach(p=>translate(p.o,p.dx,p.dy));finish();
      win.toast(items.some(o=>o.locked)?'정렬 완료 · 고정한 항목은 유지했습니다':'정렬 완료');
    };
    function bibs(color){
      if(!editable())return;var list=selected().filter(p=>S().players.includes(p)&&!p.coach);
      color=hex(color);if(!list.some(p=>bibColor(p)!==color))return;
      win.pushUndo();list.forEach(p=>{if(color)p.bib=color;else delete p.bib;});finish();
    }
    function decorateBib(g,p){
      var color=bibColor(p);if(!color||!g||g.querySelector('.ps-bib'))return;
      var jersey=g.querySelector('.ps-jersey'),base=g.querySelector('.tok-c');if(!base)return;
      var n=doc.createElementNS(NS,'path');n.setAttribute('class','ps-bib');n.setAttribute('d',bibPath());n.setAttribute('fill',color);n.setAttribute('stroke','#334155');n.setAttribute('stroke-width','1');n.setAttribute('pointer-events','none');
      if(jersey)jersey.appendChild(n);else if(p.img){n.setAttribute('transform','translate(15 13) scale(.6)');g.appendChild(n);}else base.parentNode.insertBefore(n,base.nextSibling);
      var number=Array.from(g.children).find(t=>t.tagName.toLowerCase()==='text');
      if(number){number.setAttribute('fill','#172033');number.setAttribute('stroke','rgba(255,255,255,.75)');}
    }
    // Before depth meshes copy the face; after makeToken covers flat/photo tokens.
    if(win.PSBoardDepth){var depth=win.PSBoardDepth.apply;win.PSBoardDepth.apply=function(g,p,kind){if(kind==='player'){win.PSJersey.decorate(win,g,p);decorateBib(g,p);}return depth.apply(this,arguments);};}
    var make=win.makeToken;win.makeToken=function(p,kind){var g=make.apply(this,arguments);if(kind==='player')decorateBib(g,p);return g;};
    // Text styles are part of each drawing. Measurement and SVG export use them.
    var measuring=null,box=win._textBox,measure=win._txMeasW,measureContext=doc.createElement('canvas').getContext('2d');
    win._textBox=function(d){var prev=measuring;measuring=textStyle(d);try{return box.apply(this,arguments);}finally{measuring=prev;}};
    win._txMeasW=function(str,fs,style){var st=style?textStyle(style):measuring;if(!st)return measure.apply(this,arguments);var c=measureContext;c.font=(st.textItalic?'italic ':'')+st.textWeight+' '+fs+'px '+textFamily(st);return c.measureText(str||'').width;};
    var fit=win.PSBoardText.fitEditor;win.PSBoardText.fitEditor=function(ed,d){var prev=measuring;measuring=textStyle(ed.__psTextStyle||d);try{return fit.apply(this,arguments);}finally{measuring=prev;}};
    win.findTextAt=function(u){var s=S();for(var i=s.drawings.length-1;i>=0;i--){var d=s.drawings[i];if(d.type!=='text')continue;var b=win._textBox(d),p=textPoint(d,u,s.orientation==='v',s.spFlip);if(Math.abs(p.x)<=b.boxW/2+6&&Math.abs(p.y)<=b.boxH/2+6)return d;}return null;};
    win.enableTextResize=function(hg,d){hg.style.cursor='ew-resize';hg.style.touchAction='none';hg.addEventListener('pointerdown',function(e){
      if(e.button!==0||S().tool!=='move'||!editable()||d.locked)return;e.preventDefault();e.stopPropagation();var pid=e.pointerId,g=hg.parentNode,changed=false,start=d.w||win._textBox(d).boxW;
      function move(ev){if(ev.pointerId!==pid)return;var p=textPoint(d,win.toUnit(ev),S().orientation==='v',S().spFlip),w=Math.max((d.size||30)*2.2,Math.abs(p.x)*2);if(!changed&&Math.abs(w-start)<1)return;if(!changed){win.pushUndo();changed=true;}d.w=w;var next=win.redrawOne(d,g);if(next)g=next;}
      function end(ev){if(ev.pointerId!==pid)return;win.removeEventListener('pointermove',move,true);win.removeEventListener('pointerup',end,true);win.removeEventListener('pointercancel',end,true);if(changed)finish();}
      win.addEventListener('pointermove',move,true);win.addEventListener('pointerup',end,true);win.addEventListener('pointercancel',end,true);
    });};
    win.enableDrawingDrag=function(g,d){
      var pid=null,start=null,group=null,moved=false;
      g.style.cursor='grab';
      g.addEventListener('pointerdown',function(e){
        if(e.button!==0||pid!==null||!editable())return;
        if(typeof _inkPalm==='function'&&_inkPalm(e)){e.stopPropagation();return;}
        var s=S();if(s.tool==='eraser'){e.stopPropagation();win.removeDrawing(d,'eraser');return;}
        if(s.tool==='text'){e.stopPropagation();win.addText(win.toUnit(e),d.type==='text'?d:win.findTextAt(win.toUnit(e)));return;}
        if(s.tool!=='move')return;e.stopPropagation();
        if(d.locked){if(d.type==='text'&&win.PSBoardText.lockedTap(d,e))return;win.selectItem('drawing',d);win.toast('고정된 항목입니다 · 고정 해제 후 이동하세요');return;}
        pid=e.pointerId;start=win.toUnit(e);moved=false;var list=selected();if(!list.includes(d))list=[d];
        group=list.map(function(o){var drawing=s.drawings.includes(o);return {o:o,draw:drawing,locked:!!o.locked,pts0:drawing?(o.pts||[]).map(p=>Object.assign({},p)):null,tk0:o.tk&&o.tk.slice(),x0:o.x,y0:o.y,g:drawing?win.PSBoardText.node(o):tokenNode(o)};});
        try{g.setPointerCapture(pid);}catch(_){}g.style.cursor='grabbing';
        win.addEventListener('pointermove',move,true);win.addEventListener('pointerup',end,true);win.addEventListener('pointercancel',end,true);
      });
      function move(e){
        if(e.pointerId!==pid)return;var p=win.toUnit(e),dx=p.x-start.x,dy=p.y-start.y;
        if(!moved&&Math.hypot(dx,dy)<3)return;
        if(!moved){win.pushUndo();moved=true;}
        var delta=api.snapDelta(group,d,dx,dy,e);dx=delta.x;dy=delta.y;
        group.forEach(function(v){if(v.locked)return;
          if(v.draw){v.o.pts=v.pts0.map(p=>Object.assign({},p,{x:p.x+dx,y:p.y+dy}));
            if(v.tk0){v.o.tk=v.tk0.map(id=>group.some(q=>!q.draw&&!q.locked&&(q.o.id===id||(id==='ball'&&q.o===S().ball)))?id:null);if(v.o.tk.every(id=>id==null))delete v.o.tk;}
            if(v.g)v.g.setAttribute('transform','translate('+dx+','+dy+')');
          }else{v.o.x=v.x0+dx;v.o.y=v.y0+dy;if(v.g)v.g.setAttribute('transform',win.tokenTransform(v.o));}
        });win.renderMultiGuides();
      }
      function end(e){
        if(e.pointerId!==pid)return;
        if(e.type==='pointerup')move(e);
        var old=pid;pid=null;win.removeEventListener('pointermove',move,true);win.removeEventListener('pointerup',end,true);win.removeEventListener('pointercancel',end,true);
        try{g.releasePointerCapture(old);}catch(_){}g.style.cursor='grab';win.clearGuides();
        if(moved){finish();return;}
        if(e.type==='pointercancel')return;
        var now=Date.now();if(d.type==='text'&&lastDrawingTap===d&&now-lastDrawingTime<360){lastDrawingTap=null;win.addText(d.pts[0],d);return;}lastDrawingTap=d;lastDrawingTime=now;
        if(e.shiftKey||e.metaKey||e.ctrlKey)win.toggleMulti(d);else win.selectItem('drawing',d);
      }
    };
    api.editorStyle=function(bar,ed,draft,change){
      function repaint(){ed.style.setProperty('font-family',textFamily(draft),'important');ed.style.setProperty('font-weight',draft.textWeight,'important');ed.style.setProperty('font-style',draft.textItalic?'italic':'normal','important');ed.__psTextStyle=draft;change();}
      var fontLabel=doc.createElement('label'),font=doc.createElement('select');fontLabel.className='ps-text-color-pick ps-text-font-pick';fontLabel.append('글꼴 ',font);font.setAttribute('aria-label','텍스트 글꼴');
      var labels=['기본 · 프리텐다드','제목 · 검은고딕','둥근 · 주아','손글씨 · 개구','명조 · 고운바탕'];
      NF.ORDER.forEach(function(k,i){var o=doc.createElement('option');o.value=k;o.textContent=labels[i];font.appendChild(o);});font.value=draft.textFont;
      bar.insertBefore(fontLabel,bar.querySelector('.ps-text-done').nextSibling);
      function prepare(){var key=draft.textFont;if(win.__boardFontLoad)win.__boardFontLoad(key,ed.value).then(function(loaded){if(loaded===true&&ed.isConnected&&draft.textFont===key)repaint();});}   /* 3.434 — 새 글꼴 조각을 실었을 때만 다시 그린다(예전엔 글자마다 글자 상자를 한 번 더 쟀다) */
      font.addEventListener('change',function(){draft.textFont=font.value;repaint();prepare();ed.focus();});ed.addEventListener('input',prepare);prepare();
      function button(label,action){var b=doc.createElement('button');b.type='button';b.textContent=label;b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();});b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action(b);repaint();ed.focus();});bar.appendChild(b);return b;}
      var weight=button('굵게',b=>{draft.textWeight=draft.textWeight===700?900:draft.textWeight===900?400:700;syncText();});
      var italic=button('기울임',b=>{draft.textItalic=!draft.textItalic;syncText();});
      var label=doc.createElement('label');label.className='ps-text-color-pick';label.textContent='회전';var angle=doc.createElement('input');angle.type='number';angle.min='-180';angle.max='180';angle.step='15';angle.value=draft.textAngle;angle.setAttribute('aria-label','텍스트 회전 각도');angle.style.width='4em';angle.addEventListener('input',()=>{draft.textAngle=textStyle({textAngle:angle.value}).textAngle;repaint();});label.append(angle);bar.append(label);
      function syncText(){weight.textContent=draft.textWeight===400?'보통':draft.textWeight===900?'아주 굵게':'굵게';italic.setAttribute('aria-pressed',String(draft.textItalic));italic.classList.toggle('on',draft.textItalic);}
      syncText();repaint();
    };
    function mk(tag,text){var n=doc.createElement(tag);if(text)n.textContent=text;return n;}
    panel=mk('section');panel.id='psEditTools';panel.hidden=true;panel.setAttribute('aria-label','배치 도구');
    panel.innerHTML='<div class="pe-head"><strong>배치 도구</strong><button type="button" data-close aria-label="배치 도구 닫기">×</button></div><p data-count aria-live="polite"></p><div class="pe-row"><button type="button" data-pick aria-pressed="false">여러 개 선택</button><button type="button" data-lock>고정</button></div><div class="pe-grid"><button type="button" data-align="rowY">가로로 정렬</button><button type="button" data-align="colX">세로로 정렬</button><button type="button" data-align="distX">가로 같은 간격</button><button type="button" data-align="distY">세로 같은 간격</button><button type="button" data-align="distDiag">대각선 균등</button></div><hr><label class="pe-row">격자 간격 <select aria-label="편집 격자 간격"><option value="0">기존 배경</option><option value="1">1 m</option><option value="2">2 m</option><option value="3">3 m</option><option value="5">5 m</option><option value="10">10 m</option></select></label><label class="pe-row"><input type="checkbox" data-snap>격자·안내선에 맞추기</label><button type="button" data-free aria-pressed="false">한 번 자유 이동</button><p class="pe-hint">다음 이동 한 번만 격자·안내선에 맞추지 않습니다</p><hr><strong>훈련 조끼</strong><div class="pe-bibs"></div><p class="pe-hint">여러 개 선택을 켜고 항목을 누르세요. 선택을 마치면 끄고 함께 이동할 수 있습니다.</p>';
    BIBS.forEach(function(v){var b=mk('button',v[1]);b.type='button';b.dataset.bib=v[0];b.setAttribute('aria-label','훈련 조끼 '+v[1]);if(v[0])b.style.setProperty('--bib-color',v[0]);panel.querySelector('.pe-bibs').append(b);});doc.body.append(panel);
    toggle=mk('button','배치 도구');toggle.type='button';toggle.id='psEditToolsToggle';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',panel.id);
    // 3.309 — 헤더(#boardPageStrip.ps-tb — 떠 있는 도크)에서는 «배치 도구»를 오른쪽 덩어리가 아니라 «보드 ▾» 메뉴(#ps-tb-menu)에 둔다(사용자 11/17 «배치도구도 지워줘» — 기능은 빼지 않는다).
    // «여러 개 선택» 중(단추 글 «선택 마침») · «자유 이동 대기»처럼 단추가 보여야 하는 상태에만 헤더 오른쪽으로 잠깐 나온다. 띠를 다시 세울 때 board-topbar build 가 메뉴를 비우므로(innerHTML) 메뉴의 childList 를 지켜보다 되돌아온다.
    function mount(){var hdr=doc.querySelector('#boardPageStrip.ps-tb'),menu=hdr&&doc.getElementById('ps-tb-menu');
      var host=(menu&&!additive&&!freeOnce)?menu:(doc.querySelector('#boardPageStrip .tb-r')||doc.getElementById('boardStage'));
      if(menu&&!menu.__peObs){menu.__peObs=true;try{new win.MutationObserver(function(){if(toggle.parentNode!==menu&&!additive&&!freeOnce)mount();}).observe(menu,{childList:true});}catch(_){}}
      if(host&&toggle.parentNode!==host){host.append(toggle);toggle.classList.toggle('pe-fallback',host.id==='boardStage');toggle.classList.toggle('pe-menu',host===menu);if(host===menu)toggle.setAttribute('role','menuitem');else toggle.removeAttribute('role');}
      toggle.hidden=!editable();if(toggle.hidden){resetFree();close();}}
    function place(){var host=win.frameElement,hr=host&&host.getBoundingClientRect(),scale=hr&&hr.width?win.innerWidth/hr.width:1;panel.style.setProperty('--pe-scale',scale);var anchor=(toggle.classList.contains('pe-menu')&&!toggle.offsetParent)?(doc.getElementById('tbBrand')||toggle):toggle;var r=anchor.getBoundingClientRect(),p=panel.getBoundingClientRect();   /* 3.309 — 단추가 닫힌 메뉴 안이면 «보드 ▾» 아래에 */panel.style.left=Math.max(8,Math.min(r.right-p.width,win.innerWidth-p.width-8))+'px';panel.style.top=Math.max(8,Math.min(r.bottom+8,win.innerHeight-p.height-8))+'px';}
    function close(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
    toggle.onclick=function(){if(!editable())return;if(additive){additive=false;sync();return;}panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));sync();place();};
    function sync(){
      if(freeOnce&&!win.__psThumbCapturing){var next=context();if(!freeContext||next.length!==freeContext.length||next.some((v,i)=>v!==freeContext[i]))resetFree();}
      syncFree();
      var a=selected(),free=a.filter(o=>!o.locked&&center(o)),players=a.filter(p=>S().players.includes(p)&&!p.coach),locked=a.filter(o=>o.locked).length;
      panel.querySelector('[data-count]').textContent=a.length?a.length+'개 선택'+(locked?' · '+locked+'개 고정':''):'선수·도형·장비를 선택하세요';
      panel.querySelectorAll('[data-align]').forEach(b=>b.disabled=free.length<(/^dist/.test(b.dataset.align)?3:2));
      var lock=panel.querySelector('[data-lock]');lock.disabled=!a.length;lock.textContent=a.length&&a.every(o=>o.locked)?'고정 해제':'고정';
      panel.querySelector('select').value=win.__editGrid||0;panel.querySelector('[data-snap]').checked=win._dragSnapOn();
      panel.querySelector('[data-pick]').setAttribute('aria-pressed',String(additive));
      panel.querySelectorAll('[data-bib]').forEach(b=>{b.disabled=!players.length;b.setAttribute('aria-pressed',String(!!players.length&&players.every(p=>bibColor(p)===b.dataset.bib)));});
      toggle.textContent=additive?'선택 마침':freeOnce?'배치 도구 · 자유 이동 대기':'배치 도구';mount();syncSnapUI();
    }
    panel.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-close')){close();return;}if(!editable())return;
      if(b.hasAttribute('data-free')){freeVersion++;freeOnce=!freeOnce;freeContext=context();sync();return;}
      if(b.dataset.align)win.alignMulti(b.dataset.align);
      else if(b.hasAttribute('data-pick')){additive=!additive;if(additive){win._activateMoveTool();close();}sync();}
      else if(b.hasAttribute('data-lock')){var a=selected();if(!a.length)return;win.pushUndo();var on=!a.every(o=>o.locked);a.forEach(o=>{if(on)o.locked=true;else delete o.locked;});finish();}
      else if(b.hasAttribute('data-bib'))bibs(b.dataset.bib);
    });
    panel.querySelector('select').onchange=function(){if(!editable())return;win.pushUndo();win.__editGrid=+this.value;paintGrid();win.autoSaveAnimFrame();win.boardSaveLive();};
    panel.querySelector('[data-snap]').onchange=function(){if(!editable())return;setSnap(this.checked);sync();};
    function objectAt(target){var t=target;while(t&&t!==doc){if(t.__psD)return t.__psD;if(t.classList&&t.classList.contains('token')){var id=t.getAttribute('data-id'),s=S();return [].concat(s.players,s.equipment,s.ball?[s.ball]:[]).find(o=>String(o.id)===id||(id==='ball'&&o===s.ball));}t=t.parentNode;}return null;}
    doc.addEventListener('pointerdown',function(e){if(!additive||!editable()||S().tool!=='move')return;var o=objectAt(e.target);if(!o)return;e.preventDefault();e.stopImmediatePropagation();if(typeof sel!=='undefined'&&sel&&sel.ref&&!multiSel.length){multiSel=[sel.ref];sel=null;}win.toggleMulti(o);sync();},true);
    doc.addEventListener('keydown',function(e){if(e.key==='Escape'){resetFree();additive=false;close();sync();}});
    // Pointer cancellation/secondary fingers must not select a different rectangle.
    var marqueePid=null;
    doc.addEventListener('pointerdown',function(e){if(e.target.closest&&e.target.closest('#board')&&S().tool==='move'&&!objectAt(e.target)){if(marqueePid!==null&&marqueePid!==e.pointerId){e.stopImmediatePropagation();return;}marqueePid=e.pointerId;}},true);
    // 3.251 — Release the guard before any cleanup. The board's own pointercancel
    // handler (mqEnd) removes the rectangle; clearMarquee is private to the board
    // script, and calling it threw and left this guard holding a dead pointer id,
    // which then swallowed every later empty-area touch until reload.
    ['pointermove','pointerup','pointercancel','lostpointercapture'].forEach(function(type){doc.addEventListener(type,function(e){if(marqueePid===null)return;if(e.pointerId!==marqueePid){if(type!=='lostpointercapture'&&e.target.closest&&e.target.closest('#board'))e.stopImmediatePropagation();return;}if(type==='pointercancel'||type==='lostpointercapture'){marqueePid=null;try{if(typeof win.clearMarquee==='function')win.clearMarquee();}catch(_){}}else if(type==='pointerup')marqueePid=null;},true);});
    wrap('updateDelUI',sync);wrap('clearGuides',paintGrid);wrap('buildPitch',function(){paintGrid();syncSnapUI();});wrap('loadSnap',function(){if(!win.__psThumbCapturing)resetFree();additive=false;paintGrid();sync();});
    win.addEventListener('resize',()=>{mount();if(!panel.hidden)place();});
    var strip=doc.getElementById('boardPageStrip');if(strip)new win.MutationObserver(mount).observe(strip,{childList:true});
    new win.MutationObserver(function(){mount();syncSnapUI();}).observe(body,{attributes:true,attributeFilter:['class']});
    // Repaint only existing bib tokens: a full render at boot would mark the
    // board dirty and could cancel a pending restore from storage.
    (S().players||[]).forEach(function(p){var g=bibColor(p)&&tokenNode(p);if(g)g.replaceWith(win.makeToken(p,'player'));});
    (S().drawings||[]).forEach(function(d){if(d.type!=='text')return;var g=win.PSBoardText.node(d);if(g)g.replaceWith(win.drawingEl(d));});
    mount();paintGrid();sync();
  }
  var api={center:center,translate:translate,alignPlan:alignPlan,snapAllowed:snapAllowed,moveSnap:moveSnap,snapPoint:snapPoint,handPoint:handPoint,textStyle:textStyle,textFamily:textFamily,textPoint:textPoint,bibColor:bibColor,bibPath:bibPath,install:install};
  return api;
});
