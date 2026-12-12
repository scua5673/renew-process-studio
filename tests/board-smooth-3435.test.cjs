'use strict';
/* 3.435 — 남은 끊김: 페이지 전환의 무대 여백 · 깜박임 장식 · 재생 프레임의 토큰 자리만 옮기기 · 한 차례 안의 같은 판 두 번 그리기 · 진단 모듈의 iframe 훑기 */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const SRC=read('studio/board-smooth.js');
const BOARD=read('studio/board.html');
const S=require('../studio/board-smooth.js');

/* ── 가짜 DOM 조각 ── */
function classList(names){const set=new Set(names||[]);return {contains:k=>set.has(k),add:k=>set.add(k),remove:k=>set.delete(k),_set:set};}
function rect(top,bottom,w){return {top,bottom,width:w==null?800:w,height:bottom-top};}
function styleObj(){
  const v={};let writes=0;
  return {_v:v,get writes(){return writes;},getPropertyValue:k=>v[k]||'',setProperty(k,val){if(v[k]!==String(val))writes++;v[k]=String(val);},removeProperty(k){if(v[k])writes++;delete v[k];},
    get top(){return v.top||'';},set top(x){v.top=x;},get bottom(){return v.bottom||'';},set bottom(x){v.bottom=x;},get maxHeight(){return v.maxHeight||'';},set maxHeight(x){v.maxHeight=x;}};
}
function padWindow(o={}){
  const body={classList:classList(o.body||['command-dock-v5'])};
  const stage={style:styleObj(),getBoundingClientRect:()=>o.stageRect||rect(100,700,900)};
  const dock={getBoundingClientRect:()=>o.dockRect||rect(660,720,600)};
  const selCtl={style:styleObj()};
  const doc={readyState:'complete',body,getElementById:id=>id==='boardStage'?stage:(id==='ps-command-dock'?(o.noDock?null:dock):null),querySelector:q=>q==='.sel-ctl'?selCtl:null,addEventListener(){},documentElement:{getAttribute:()=>null}};
  const calls={apply:0,fit:0,layout:0};
  const ctx={console,Math,JSON,isFinite,String,Number,Array,Object,Error,Promise,queueMicrotask};
  ctx.window=ctx;ctx.innerWidth=1280;ctx.innerHeight=800;ctx.document=doc;
  ctx.getComputedStyle=()=>({display:'flex'});
  ctx.matchMedia=()=>({matches:!!o.small});
  ctx.state={orientation:'h',players:[]};ctx.animPlaying=false;
  ctx.applyView=function(){calls.apply++;};
  ctx.fitBoardAspect=function(){calls.fit++;ctx.applyView();};
  ctx.renderInterp=function(){};ctx.renderTokens=function(){};
  // 본문 psSelBarLayout · _animFitPad 흉내 — 여백을 쓰고 바로 맞춘다
  ctx.psSelBarLayout=function(){calls.layout++;stage.style.setProperty('padding-bottom',(o.reserve||'140px'),'important');ctx.applyView();};
  ctx._animFitPad=function(){stage.style.paddingBottom='';stage.style.removeProperty('padding-bottom');ctx.fitBoardAspect();};
  ctx.__animFitPad=ctx._animFitPad;
  vm.createContext(ctx);vm.runInContext(SRC,ctx,{filename:'board-smooth.js'});
  return {ctx,stage,body,calls,selCtl};
}
const tick=()=>new Promise(r=>setImmediate(r));

test('fixWant — 본문 2.607 감시자와 같은 셈(도크가 먹는 만큼 + 12) · 감시자가 손대지 않는 화면은 null',()=>{
  const {ctx}=padWindow();
  assert.equal(S.fixWant(ctx),'52px','무대 아래 700 · 도크 위 660 → 40 + 12');
  assert.equal(S.fixWant(padWindow({noDock:true}).ctx),'12px','도크가 없으면 12');
  assert.equal(S.fixWant(padWindow({body:['ps-dock']}).ctx),null,'폰 도크');
  assert.equal(S.fixWant(padWindow({body:['ps-savebar'],small:true}).ctx),null,'폰 저장 띠');
  assert.equal(S.fixWant(padWindow({body:['ps-savebar'],small:false}).ctx),'52px','넓은 화면의 저장 띠 표시는 감시자도 본다');
  assert.equal(S.fixWant(padWindow({stageRect:rect(0,0,0)}).ctx),null,'숨은 판');
  const m=padWindow();m.ctx.__psSelectionMenu={mobileOpen:()=>true};assert.equal(S.fixWant(m.ctx),null,'폰 선택 메뉴');
});

test('fixWant 는 board.html 의 감시자(fix)를 그대로 옮겼다 — 감시자가 바뀌면 이 시험이 알린다',()=>{
  const at=BOARD.indexOf("function fix(){ if(busy)return;");assert.ok(at>0,'2.607 감시자');
  const fix=BOARD.slice(at,BOARD.indexOf('new MutationObserver(fix)',at));
  for(const part of ["window.__psSelectionMenu.mobileOpen()","!document.body.classList.contains('ps-dock')&&!phoneSaveBar()","if(!(sr.width>0&&sr.height>0))return;",
    "document.getElementById('ps-command-dock')||document.getElementById('floatBar')","if(fr.width>0&&fr.height>0)below=Math.max(0,Math.round(sr.bottom-fr.top))",
    "document.getElementById('ksBot')","below=Math.max(below,Math.round(sr.bottom-kr.top))","var want=(below+12)+'px'","c.style.top=''; c.style.bottom=''; c.style.maxHeight='';"])
    assert.ok(fix.includes(part),part);
  assert.ok(BOARD.includes("function phoneSaveBar(){ try{ return document.body.classList.contains('ps-savebar')&&!!(window.matchMedia&&matchMedia('(max-width:639px)').matches); }"));
});

test('psSelBarLayout 이 쓴 여백은 감시자가 쓸 값으로 — 맞춤은 한 번, 감시자가 건너뛰게 되면 원래 값으로 돌린다',async()=>{
  const {ctx,stage,calls,body}=padWindow();
  ctx.psSelBarLayout();
  assert.equal(stage.style.getPropertyValue('padding-bottom'),'52px');assert.equal(calls.apply,1);
  await tick();assert.equal(calls.apply,1,'감시자 몫의 두 번째 맞춤 없음');
  assert.equal(ctx.PSBoardSmooth.diag.padSub,1);
  // 같은 차례에 폰 도크로 바뀌면(감시자가 건너뛴다) 원래 쓰려던 값으로
  ctx.psSelBarLayout();body.classList.add('ps-dock');await tick();
  assert.equal(stage.style.getPropertyValue('padding-bottom'),'140px');assert.equal(ctx.PSBoardSmooth.diag.padBack,1);
  // 폰 도크에선 손대지 않는다
  ctx.psSelBarLayout();assert.equal(stage.style.getPropertyValue('padding-bottom'),'140px');
});

test('감시자가 돌았다면 했을 선택 띠 자리 지우기도 한다',async()=>{
  const {ctx,stage,selCtl}=padWindow();
  stage.style.setProperty('padding-bottom','52px','important');
  selCtl.style.bottom='60px';ctx.psSelBarLayout();await tick();
  assert.equal(selCtl.style.bottom,'');
});

test('_animFitPad — 지우고 맞추던 것을 «감시자 값 쓰고 맞춤 한 번»으로 · 뷰어 · 폰은 원래 길',async()=>{
  const {ctx,stage,calls}=padWindow();
  ctx._animFitPad();assert.equal(stage.style.getPropertyValue('padding-bottom'),'52px');assert.equal(calls.fit,1);assert.equal(calls.apply,1);
  await tick();assert.equal(calls.apply,1);
  assert.equal(ctx.__animFitPad,ctx._animFitPad,'window.__animFitPad 도 같은 것');
  const v=padWindow({body:['comm-viewing']});v.stage.style.setProperty('padding-bottom','52px');v.ctx._animFitPad();assert.equal(v.stage.style.getPropertyValue('padding-bottom'),'','뷰어는 원래대로 지운다');
  const p=padWindow({body:['ps-dock']});p.stage.style.setProperty('padding-bottom','80px');p.ctx._animFitPad();assert.equal(p.stage.style.getPropertyValue('padding-bottom'),'');
});

test('decorIdle — 장면에 깜박임 · 강조가 없고 판에 남은 장식도 없을 때만',()=>{
  const tl=has=>({querySelector:q=>has&&q==='.tok-blink,.tok-hl-halo'?{}:null});
  assert.equal(S.decorIdle(null,tl(false)),true);
  assert.equal(S.decorIdle({blink:[],hl:[]},tl(false)),true);
  assert.equal(S.decorIdle({blink:['3']},tl(false)),false);
  assert.equal(S.decorIdle({hl:['3']},tl(false)),false);
  assert.equal(S.decorIdle({blink:'3'},tl(false)),false,'모양이 이상하면 원래 길');
  assert.equal(S.decorIdle(null,tl(true)),false,'남은 깜박임 · 강조를 지워야 한다');
  assert.equal(S.decorIdle(null,null),false);
});

test('itemKey · stateKey — 자리 x · y 만 빼고 모두, 판 상태는 선수 · 그림 배열 빼고(긴 글은 길이와 앞뒤만)',()=>{
  const a={id:1,team:'blue',num:'7',x:10,y:20,name:'가',lookAt:{x:1,y:2}};
  assert.equal(S.itemKey(a),S.itemKey({...a,x:99,y:88}));
  assert.notEqual(S.itemKey(a),S.itemKey({...a,name:'나'}));
  assert.notEqual(S.itemKey(a),S.itemKey({...a,lookAt:{x:5,y:2}}),'안쪽 x · y 는 남는다');
  const st={orientation:'h',players:[a],equipment:[],ball:{x:1},drawings:[1],teamColors:{blue:'#000'},pitchImg:'data:'+'a'.repeat(5000)};
  const k=S.stateKey(st);
  assert.equal(S.stateKey({...st,players:[],drawings:[]}),k);assert.notEqual(S.stateKey({...st,teamColors:{blue:'#fff'}}),k);
  assert.ok(k.length<600,'긴 사진 글은 줄여서');assert.notEqual(S.stateKey({...st,pitchImg:'data:'+'b'.repeat(5000)}),k);
});

/* ── 재생 · 두 번 그리기: 가짜 작전판 ── */
function el(id){
  const attrs={'data-id':String(id)};
  return {nodeType:1,attrs,getAttribute:k=>attrs[k]==null?null:attrs[k],setAttribute(k,v){attrs[k]=String(v);},parentNode:null};
}
function tokenBoard(o={}){
  const calls={make:0,full:0,vision:0,save:0,rings:0,decor:0,timers:[]};
  const par={moves:0,lastChild:null,querySelector:()=>null,appendChild(n){this.moves++;this.lastChild=n;}};
  const tl={childNodes:[],parentNode:par,querySelector:()=>null,replaceChild(n,old){const i=this.childNodes.indexOf(old);this.childNodes[i]=n;}};
  par.lastChild=tl;
  const body={className:'command-dock-v5',classList:classList(['command-dock-v5'])};
  const ctx={console,Math,JSON,isFinite,String,Number,Array,Object,Error,Promise,queueMicrotask};
  ctx.window=ctx;ctx.innerWidth=1280;ctx.innerHeight=800;
  ctx.document={readyState:'complete',body,getElementById:()=>null,querySelector:()=>null,addEventListener(){},documentElement:{getAttribute:()=>null}};
  ctx.setTimeout=(f,ms)=>{calls.timers.push(f);return calls.timers.length;};ctx.clearTimeout=id=>{if(id)calls.timers[id-1]=null;};
  ctx.state={orientation:'h',players:[],equipment:[],ball:null,teamColors:{}};
  ctx.animPlaying=false;ctx.tokenLayer=tl;ctx.anim={frames:[]};ctx.animActive=-1;ctx.__animExport=0;
  ctx.tokenItems=()=>{const a=[];ctx.state.players.forEach(p=>a.push({o:p,kind:'player'}));if(ctx.state.ball){ctx.state.ball.team='ball';ctx.state.ball.id='ball';a.push({o:ctx.state.ball,kind:'ball'});}return a;};
  ctx.tokenTransform=p=>'translate('+p.x+','+p.y+')';
  ctx.makeToken=(p,kind)=>{calls.make++;const g=el(p.id);g.setAttribute('transform',ctx.tokenTransform(p));g.kind=kind;g.of=p;return g;};
  ctx.renderVision=()=>{calls.vision++;};ctx.boardSaveLive=()=>{calls.save++;};ctx._setSelRings=()=>{calls.rings++;};
  ctx._blinkDecor=()=>{calls.decor++;};
  ctx.applyView=()=>{};
  // 본문 renderTokens 흉내 — 지우고 차례대로 새로 만든다
  ctx.renderTokens=function(){calls.full++;tl.childNodes=[];ctx.tokenItems().forEach(it=>{const g=ctx.makeToken(it.o,it.kind);g.parentNode=tl;tl.childNodes.push(g);});ctx._setSelRings();ctx.boardSaveLive();ctx._blinkDecor();};
  ctx.renderInterp=function(a,b,u){ctx.state.players=a.map((p,i)=>Object.assign({},p,{x:p.x+(b[i].x-p.x)*u,y:p.y}));ctx.state.ball=o.ball?{x:100*u,y:5}:null;ctx.applyView();ctx.renderTokens();};
  vm.createContext(ctx);vm.runInContext(SRC,ctx,{filename:'board-smooth.js'});
  return {ctx,calls,tl,par,body};
}
const A=[{id:1,team:'blue',num:'1',x:0,y:0},{id:2,team:'red',num:'2',x:10,y:0}],B=[{id:1,team:'blue',num:'1',x:100,y:0},{id:2,team:'red',num:'2',x:110,y:0}];

test('재생 — 같은 선수 · 같은 겉모습이면 토큰을 새로 만들지 않고 자리만 옮긴다',()=>{
  const {ctx,calls,tl}=tokenBoard();ctx.animPlaying=true;
  ctx.renderInterp(A,B,0.1);assert.equal(calls.make,2,'첫 프레임은 온전히');
  const els=tl.childNodes.slice();
  ctx.renderInterp(A,B,0.5);
  assert.equal(calls.make,2,'둘째 프레임은 새로 만들지 않는다');assert.deepEqual(tl.childNodes,els,'같은 요소');
  assert.equal(els[0].getAttribute('transform'),'translate(50,0)');assert.equal(els[1].getAttribute('transform'),'translate(60,0)');
  assert.equal(calls.vision,1,'시야는 원래처럼 프레임마다');assert.equal(calls.rings,2);assert.equal(calls.save,2);
  assert.equal(ctx.PSBoardSmooth.diag.fast,1);
});

test('재생 — 이름 · 차례 · 판 설정 · 3D · 내보내기 · 재생 밖이면 원래 길(온전히 다시)',()=>{
  const {ctx,calls,body}=tokenBoard();ctx.animPlaying=true;
  ctx.renderInterp(A,B,0.1);ctx.renderInterp(A,B,0.2);assert.equal(calls.make,2);
  ctx.renderInterp([{...A[0],name:'가'},A[1]],B,0.3);assert.equal(calls.make,4,'칸이 바뀌면');
  ctx.renderInterp([A[1],{...A[0],name:'가'}],[B[1],B[0]],0.4);assert.equal(calls.make,6,'차례가 바뀌면');
  ctx.renderInterp([A[1],{...A[0],name:'가'}],[B[1],B[0]],0.5);assert.equal(calls.make,6,'그대로면 다시 빠른 길');
  ctx.state.teamColors={blue:'#123'};const keep=ctx.renderInterp;ctx.renderInterp=function(a,b,u){keep(a,b,u);};
  ctx.renderInterp([A[1],{...A[0],name:'가'}],[B[1],B[0]],0.6);assert.equal(calls.make,8,'팀 색(판 상태)이 바뀌면');
  body.classList.add('bc-tilt3d');ctx.renderInterp(A,B,0.7);ctx.renderInterp(A,B,0.8);assert.equal(calls.make,12,'3D 는 프레임마다');
  body.classList.remove('bc-tilt3d');ctx.__animExport=1;ctx.renderInterp(A,B,0.7);ctx.renderInterp(A,B,0.8);assert.equal(calls.make,16,'영상 · GIF 내보내기는 프레임마다');
  ctx.__animExport=0;ctx.animPlaying=false;ctx.renderInterp(A,B,0.7);ctx.renderInterp(A,B,0.8);assert.equal(calls.make,20,'재생이 아니면');
});

test('재생 — 공은 늘 새로 만든다(구르기 · 공중볼) · 다른 길이 토큰 줄을 바꿨으면 온전히',()=>{
  const {ctx,calls,tl}=tokenBoard({ball:true});ctx.animPlaying=true;
  ctx.renderInterp(A,B,0.1);assert.equal(calls.make,3);
  const p0=tl.childNodes[0],b0=tl.childNodes[2];
  ctx.renderInterp(A,B,0.5);assert.equal(calls.make,4,'공만');assert.equal(tl.childNodes[0],p0);assert.notEqual(tl.childNodes[2],b0);
  tl.childNodes[1]=el(2);ctx.renderInterp(A,B,0.6);assert.equal(calls.make,7,'줄이 바뀌었으면 온전히');
});

test('재생이 멈추면(다음 프레임이 안 오면) 한 번 온전히 다시 — 토큰 누름이 지금 칸을 잡게',()=>{
  const {ctx,calls}=tokenBoard();ctx.animPlaying=true;
  ctx.renderInterp(A,B,0.1);ctx.renderInterp(A,B,0.5);assert.equal(calls.make,2);
  const pending=calls.timers.filter(Boolean);assert.equal(pending.length,1,'0.25초 뒤 한 번');
  calls.timers.length=0;pending[0]();assert.equal(calls.make,4,'온전히 다시');assert.equal(ctx.PSBoardSmooth.diag.settle,1);
  // 온전히 그린 뒤엔 다시 하지 않는다
  ctx.renderInterp(A,B,0.6);const t=calls.timers.filter(Boolean);assert.equal(t.length,0,'첫 프레임은 온전히라 기다릴 것 없음');
});

test('한 차례 안에서 같은 판을 또 그리라 하면 토큰 만들기만 건너뛴다 — 다음 차례 · 객체가 바뀌면 · 칸이 바뀌면 · 썸네일 중엔 온전히',async()=>{
  const {ctx,calls,tl}=tokenBoard();
  ctx.state.players=A.map(p=>({...p}));
  ctx.renderTokens();ctx.renderTokens();
  assert.equal(calls.make,2,'두 번째는 건너뜀');assert.equal(calls.full,1);assert.equal(calls.save,2,'나머지(저장 · 링 · 장식)는 그대로');assert.equal(calls.decor+ctx.PSBoardSmooth.diag.decorSkip,2,'깜박임 장식도 두 번 물었다');
  assert.equal(ctx.PSBoardSmooth.diag.repeat,1);
  await tick();ctx.renderTokens();assert.equal(calls.make,4,'다음 차례는 온전히');
  ctx.state.players=ctx.state.players.map(p=>({...p}));ctx.renderTokens();assert.equal(calls.make,6,'같은 내용이라도 다른 객체면');
  ctx.state.players[0].x=55;ctx.renderTokens();assert.equal(calls.make,8,'자리가 바뀌면');
  ctx.__psThumbCapturing=true;ctx.renderTokens();ctx.renderTokens();assert.equal(calls.make,12,'썸네일 중엔 늘');
  ctx.__psThumbCapturing=false;await tick();
  ctx.renderTokens();tl.childNodes[0]=el(1);ctx.renderTokens();assert.equal(calls.make,16,'다른 길이 줄을 바꿨으면');
});

test('board.html renderTokens 본문은 이 모듈이 옮겨 적은 차례 그대로 — 바뀌면 board-smooth.js postBody · fastBody 도 같이',()=>{
  const at=BOARD.indexOf('function renderTokens(){'),end=BOARD.indexOf('\nfunction csHintSeen',at);
  const body=BOARD.slice(at,end+1);
  assert.equal(crypto.createHash('sha256').update(body).digest('hex').slice(0,16),'7b2f5ddf0c529110','renderTokens 가 바뀌었다 — 빠른 길(postBody · fastBody)을 같이 본다');
  const post=SRC.slice(SRC.indexOf('function postBody'),SRC.indexOf('function fastBody'));
  const order=['_setSelRings','renderAnalysis','rosterOpen','renderRoster','updateEmptyHint','_tokHitLater','par.appendChild(tl)','_rotHandleOnTop','updateMotionPaths','boardSaveLive','__tvCam(false)'];
  let pos=-1;for(const k of order){const i=post.indexOf(k,pos+1);assert.ok(i>pos,k);pos=i;}
  const fast=SRC.slice(SRC.indexOf('function fastBody'),SRC.indexOf('// ─── 3.435 ⑥'));
  assert.ok(fast.indexOf('_tokHitPx = 0')<fast.indexOf('ensureTeamPatterns')&&fast.indexOf('ensureTeamPatterns')<fast.indexOf('renderVision')&&fast.indexOf('renderVision')<fast.indexOf('postBody(win, tl)'));
});

test('_blinkDecor — 할 일이 없으면 «장면 줄이 보이나»를 묻지 않는다 · 재생 중 · 장식이 있으면 원래 길',()=>{
  const {ctx,calls,tl}=tokenBoard();
  ctx._blinkDecor();assert.equal(calls.decor,0,'건너뜀');assert.equal(ctx.PSBoardSmooth.diag.decorSkip,1);
  ctx.anim={frames:[{blink:['1']}]};ctx.animActive=0;ctx._blinkDecor();assert.equal(calls.decor,1);
  ctx.anim={frames:[{}]};tl.querySelector=q=>q==='.tok-blink,.tok-hl-halo'?{}:null;ctx._blinkDecor();assert.equal(calls.decor,2,'남은 장식을 지워야 한다');
  tl.querySelector=()=>null;ctx.animPlaying=true;ctx._blinkDecor();assert.equal(calls.decor,3,'재생 중은 원래(바로 돌아간다)');
});

test('재생 중 장면 칩 스크롤은 다음 프레임 첫머리로 · 재생 밖은 그 자리에서',()=>{
  const {ctx}=tokenBoard();const frames=[],scrolled=[];
  const chip=i=>({scrollIntoView(o){scrolled.push([i,o&&o.behavior]);}});
  const box={children:[chip(0),chip(1)]};
  ctx.document.getElementById=id=>id==='animFrames'?box:null;ctx.requestAnimationFrame=f=>{frames.push(f);return frames.length;};
  ctx.highlightFrame=function(i){const el=box.children[i];el.scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'});};
  ctx.__psSmooth=false;ctx.PSBoardSmooth.install(ctx);
  ctx.animPlaying=true;ctx.highlightFrame(1);
  assert.deepEqual(scrolled,[],'그 프레임에서는 스크롤하지 않는다');assert.equal(frames.length,1);
  assert.equal(typeof box.children[1].scrollIntoView,'function','칩의 원래 스크롤은 그대로 남는다');
  frames[0]();assert.deepEqual(scrolled,[[1,'smooth']],'다음 프레임에 같은 인자로');
  ctx.animPlaying=false;ctx.highlightFrame(0);assert.deepEqual(scrolled.at(-1),[0,'smooth'],'재생 밖은 바로');assert.equal(frames.length,1);
});

test('진단 모듈은 iframe 이 들어오거나 나간 변화에만 문서를 다시 훑는다',()=>{
  const D=require('../studio/support-diagnostics.js');
  class T{constructor(){this.l=new Map();}addEventListener(t,f){if(!this.l.has(t))this.l.set(t,new Set());this.l.get(t).add(f);}removeEventListener(t,f){this.l.get(t)?.delete(f);}}
  const w=new T(),doc=new T(),observers=[];let scans=0;
  doc.querySelectorAll=sel=>{if(sel==='iframe')scans++;return [];};
  Object.assign(w,{document:doc,location:{origin:'https://s.invalid',href:'https://s.invalid/studio/app.html',pathname:'/studio/app.html'},PS_BUILD:'3.435',innerWidth:1,innerHeight:1,screen:{width:1,height:1},navigator:{userAgent:'x'},localStorage:{getItem:()=>null}});
  w.MutationObserver=class{constructor(fn){this.fn=fn;observers.push(this);}observe(){}disconnect(){}};
  const c=D.createCollector({window:w,now:()=>1});c.start();
  assert.ok(observers.length>=1);const base=scans;
  const div={nodeType:1,localName:'div',querySelector:()=>null},frameEl={nodeType:1,localName:'iframe'},wrap={nodeType:1,localName:'section',querySelector:q=>q==='iframe'?frameEl:null},txt={nodeType:3};
  observers[0].fn([{addedNodes:[div,txt],removedNodes:[div]}]);assert.equal(scans,base,'일반 노드 변화엔 훑지 않는다');
  observers[0].fn([{addedNodes:[frameEl],removedNodes:[]}]);assert.equal(scans,base+1,'iframe 이 들어오면');
  observers[0].fn([{addedNodes:[],removedNodes:[wrap]}]);assert.equal(scans,base+2,'iframe 을 품은 덩어리가 나가면');
});

test('배선 — 판 번호 · 모듈 몫',()=>{
  assert.ok(SRC.includes('3.435'));
  assert.ok(read('studio/support-diagnostics.js').includes('function framesIn(list)'));
});
