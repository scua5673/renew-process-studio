'use strict';
/* 3.434 — 부드럽게: 재생 프레임의 운동장 맞춤 건너뛰기 · 워터마크의 층 재기 생략 · 저장 상태 줄 모으기 · 위쪽 막대 다음 그림에 · 글 편집 창 */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const SRC=read('studio/board-smooth.js');
const S=require('../studio/board-smooth.js');

function texts(list){return {querySelectorAll:()=>list.map(([x,y])=>({getAttribute:k=>String(k==='x'?x:y)}))};}
function svgWith(list){return {querySelector:q=>q==='#boardWatermarks'&&list?texts(list):null};}

/* 작전판 창 흉내 — 본문 함수 넷과 let 전역(state · animPlaying · BASEVB)은 문맥의 전역으로 둔다 */
function boardWindow(o={}){
  const calls={apply:0,place:0,vb:[]},marks=o.marks||null;
  const ctx={console,Math,JSON,isFinite,String,Number,Array,Object,Error};
  ctx.window=ctx;ctx.innerWidth=1280;ctx.innerHeight=800;
  ctx.document={readyState:'complete',body:{className:'command-dock-v5'},getElementById:id=>id==='board'?svgWith(marks&&marks()):null,addEventListener(){}};
  ctx.state={orientation:'h',area:'full',pitchView:'full',pvSide:'own',tokenScale:1,players:[]};
  ctx.animPlaying=false;ctx.BASEVB=[0,0,1110,740];ctx.__animExport=0;
  ctx.applyView=function(){calls.apply++;if(ctx.__boom){ctx.__boom=false;throw new Error('boom');}};
  ctx.renderInterp=function(a){if(a&&a.orientation)ctx.state.orientation=a.orientation;ctx.applyView();};
  ctx.__exportVB=function(){return [-50,-50,1300,900];};
  ctx.__psWmPlace=function(){calls.place++;calls.vb.push(ctx.__exportVB());};
  vm.createContext(ctx);
  vm.runInContext(SRC,ctx,{filename:'board-smooth.js'});
  return {ctx,calls};
}

test('viewKey — 같은 보기는 같은 열쇠, 방향 · body 상태 · 창 크기가 바뀌면 다른 열쇠',()=>{
  const st={orientation:'h',area:'full',pitchView:'full',pvSide:'own',tokenScale:1},b={className:'x'},w={innerWidth:1280,innerHeight:800};
  const k=S.viewKey(st,b,w);assert.equal(S.viewKey({...st,players:[1]},b,w),k,'선수 자리는 열쇠에 없다');
  assert.notEqual(S.viewKey({...st,orientation:'v'},b,w),k);
  assert.notEqual(S.viewKey(st,{className:'x bc-tilt3d'},w),k);
  assert.notEqual(S.viewKey(st,b,{innerWidth:1024,innerHeight:800}),k);
  assert.notEqual(S.viewKey({...st,pitchImg:'@photo:a'},b,w),k);
  assert.equal(S.viewKey(null,b,w),null);
});

test('touches — 워터마크 글자가 운동장 경계의 묶음 끝에 닿았는지(appendBoardExportWatermarks 의 clamp 와 같은 수)',()=>{
  const vb=[0,0,1110,740];
  assert.equal(S.touches(svgWith([[100,50],[1000,700]]),vb),false);
  assert.equal(S.touches(svgWith([[2,50],[1000,700]]),vb),true,'왼쪽 끝 x = vb0+2');
  assert.equal(S.touches(svgWith([[100,9],[1000,700]]),vb),true,'위 끝 y = vb1+9');
  assert.equal(S.touches(svgWith([[100,50],[1108,700]]),vb),true,'오른쪽 끝');
  assert.equal(S.touches(svgWith([[100,50],[1000,738]]),vb),true,'아래 끝');
  assert.equal(S.touches(svgWith([[NaN,50]]),vb),true,'못 읽으면 예전 길');
  assert.equal(S.touches(svgWith(null),vb),false,'워터마크가 없으면 볼 것 없음');
});

test('재생 중 같은 보기의 프레임은 맞춤을 건너뛰고, 보기가 바뀌거나 다른 길이 부르면 다시 맞춘다',()=>{
  const {ctx,calls}=boardWindow();
  ctx.animPlaying=true;
  ctx.renderInterp({orientation:'h'});ctx.renderInterp({orientation:'h'});ctx.renderInterp({orientation:'h'});
  assert.equal(calls.apply,1,'첫 프레임만');assert.equal(ctx.PSBoardSmooth.diag.skipped,2);
  ctx.renderInterp({orientation:'v'});assert.equal(calls.apply,2,'방향이 바뀐 장면');
  ctx.applyView();assert.equal(calls.apply,3,'재생 밖 · 다른 길은 그대로');
  ctx.renderInterp({orientation:'v'});assert.equal(calls.apply,4,'다른 길이 부른 뒤 첫 프레임은 다시 맞춘다');
  ctx.document.body.className='command-dock-v5 bc-tilt3d';ctx.renderInterp({orientation:'v'});assert.equal(calls.apply,5,'body 상태가 바뀌면');
  ctx.__animExport=1;ctx.renderInterp({orientation:'v'});ctx.renderInterp({orientation:'v'});assert.equal(calls.apply,7,'영상 · GIF 내보내기는 프레임마다');
  ctx.__animExport=0;ctx.animPlaying=false;ctx.renderInterp({orientation:'v'});ctx.renderInterp({orientation:'v'});assert.equal(calls.apply,9,'재생이 아니면(장면 옮기기 · 썸네일) 늘');
});

test('맞춤이 던지면 다음 프레임에 다시 맞춘다(건너뛰지 않는다)',()=>{
  const {ctx,calls}=boardWindow();ctx.animPlaying=true;
  ctx.__boom=true;
  assert.throws(()=>ctx.renderInterp({orientation:'h'}),/boom/);
  ctx.renderInterp({orientation:'h'});
  assert.equal(calls.apply,2,'던진 프레임 뒤에도 같은 보기를 다시 맞춘다');
  ctx.renderInterp({orientation:'h'});assert.equal(calls.apply,2,'맞춘 뒤엔 건너뛴다');
});

test('워터마크 — 운동장 경계로 놓은 글자가 끝에 안 닿으면 층을 재지 않고, 닿으면 예전대로 판 경계로 다시',()=>{
  let marks=[[100,50],[1000,700]];
  const {ctx,calls}=boardWindow({marks:()=>marks});
  ctx.__psWmPlace();
  assert.equal(calls.place,1,'한 번');assert.deepEqual(calls.vb[0],[0,0,1110,740],'놓는 동안의 판 경계 = 운동장 경계');
  assert.deepEqual(ctx.__exportVB(),[-50,-50,1300,900],'워터마크 밖(내보내기 · 썸네일)은 진짜 판 경계');
  marks=[[2,50],[1000,700]];
  ctx.__psWmPlace();
  assert.equal(calls.place,3,'닿으면 한 번 더');assert.deepEqual(calls.vb[2],[-50,-50,1300,900],'두 번째는 진짜 판 경계');
  ctx.__psExportFit=1;ctx.__psWmPlace();assert.equal(calls.place,4);assert.deepEqual(calls.vb[3],[-50,-50,1300,900],'영상 맞춤 중엔 늘 예전 길');
  ctx.__psExportFit=0;ctx.BASEVB=null;ctx.__psWmPlace();assert.deepEqual(calls.vb[4],[-50,-50,1300,900],'운동장 경계가 아직 없으면 예전 길');
  assert.equal(ctx.PSBoardSmooth.diag.wmCheap,1);
});

test('배선 — board.html <script> 한 줄(잔디 · 격자 모듈보다 앞 — 워터마크 감싸기가 안쪽) · sw.js CORE · 브라우저 시험',()=>{
  const b=read('studio/board.html'),i=b.indexOf('<script src="board-smooth.js"></script>');
  assert.ok(i>0);assert.ok(i<b.indexOf('<script src="board-flat-turf.js">')&&i<b.indexOf('<script src="board-train-grid.js">'));
  assert.ok(i>b.indexOf('window.__psWmPlace=place'),'워터마크 자리 함수가 먼저 선다(읽히자마자 감싼다)');
  assert.match(read('sw.js'),/'\/studio\/board-smooth\.js'/);
  assert.match(read('tests/browser/run-critical.mjs'),/suites\.boardperf\.push\('board-smooth-3434'\)/);
  assert.doesNotMatch(SRC,/\beval\(|new Function/,'CSP 에 unsafe-eval 이 없다');
});

test('board.html — 피치 사진 표시는 바뀔 때만 쓰고, 글 편집 창은 다음 그림 직전에 한 번 재고 끝낼 때 밀린 것을 먼저 잰다',()=>{
  const b=read('studio/board.html');
  assert.ok(b.includes("document.body.classList.toggle('ps-custompitch',!0);"));
  assert.ok(b.includes("document.body.classList.toggle('ps-custompitch',!1);"),'remove 는 없어도 속성을 다시 써 body 감시자를 매 프레임 깨웠다');
  assert.ok(b.includes('ed.addEventListener("input",()=>{cancelAnimationFrame(ed._fw);ed._fw=requestAnimationFrame(fitW)});'));
  assert.ok(b.includes('if(closed)return;if(ed._fw){cancelAnimationFrame(ed._fw);fitW();}closed=true;'));
});

test('글꼴 조각 — prepare 는 새 조각을 실었는지 돌려주고, 글 편집 창은 그때만 다시 그린다',()=>{
  assert.match(read('studio/board-name-font.js'),/return changed;\s+\/\/ 3\.434/);
  assert.ok(read('studio/board-training-edit.js').includes('.then(function(loaded){if(loaded===true&&ed.isConnected&&draft.textFont===key)repaint();})'));
});

test('셸 저장 상태 줄 — 관찰자 신호는 0.12초에 한 번, 한 번 그릴 때 띠 · 설정 점이 같은 계산을 쓴다',()=>{
  const a=read('studio/app.html');
  assert.ok(a.includes("var _psRefreshT=0;function refreshPushStateSoon(){if(_psRefreshT)return;_psRefreshT=setTimeout(function(){_psRefreshT=0;refreshPushState();},120);}"));
  assert.ok(a.includes('PSAutosaveStatus.observeShell(window,refreshPushStateSoon)'));
  assert.ok(a.includes("window.__psAutosaveView=function(){return window.__psSaveViewNow||saveView();};"));
  assert.ok(a.includes('try{window.__psSaveViewNow=view;if(window.__psDrawAutosave)window.__psDrawAutosave();if(window.__psRefreshSaveDot)window.__psRefreshSaveDot();}catch(_){}finally{window.__psSaveViewNow=null;}'));
});

test('위쪽 막대 — body class 감시는 다음 그림 직전에 한 번(누름마다 강제 배치 없음) · 같은 글은 다시 쓰지 않는다',()=>{
  const t=read('studio/board-topbar.js');
  assert.match(t,/function later\(\) \{ if \(laterF\) return; laterF = win\.requestAnimationFrame\(function \(\) \{ laterF = 0; paintView\(\); try \{ clearSelCtl\(\); \} catch \(_\) \{\}/);
  assert.match(t,/later\(\); \}\)\.observe\(body, \{ attributes: true, attributeFilter: \['class'\] \}\)/);
});
