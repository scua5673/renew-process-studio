import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,ready,SHOTS} from '../fixtures/team-app.mjs';
// 3.440 — 사용자(12/13) «작업 보드에서 보드 가져오기 하면 토큰이 너무 크게 나와 — 보관함에서 볼 때와 똑같이 보이게».
//  예전(3.017): 가져오기는 내용만 — 지금 보드의 설정(토큰 크기 · 모양 · 표시)을 입혔다. 토큰을 줄여 만든 자료를 가져오면 서로 겹쳤다.
//  이제: 가져온 페이지는 그 자료의 설정 그대로(보관함에서 열었을 때와 같다) · 원래 있던 페이지는 그대로 → 한 작업물 안의 «설정 묶음».
//        묶음 안에서는 3.017 그대로(한 페이지에서 바꾸면 같은 묶음이 함께 · 넘겨도 안 바뀜). ＋ 페이지는 보던 묶음을 잇는다.
//        한 페이지 자료는 ⌘Z 로 되돌리면 설정 · 묶음도 돌아간다. 새로고침해도 그대로.
// 합성 팀 fixture 에서만 돈다. WebKit 은 아이패드 폭, Chromium 은 데스크톱 폭.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,size,{browsers});
  await page.waitForTimeout(1500);
  const boardFrame=async()=>{const f=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
    await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&typeof _boardPrivateLoaded!=='undefined'&&_boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner)&&window.__psImportSafe&&openBoardImport.__psSafe&&window.PSLookGroup,null,{timeout:30000});return f;};
  let f=await boardFrame();
  const shot=n=>page.screenshot({path:path.join(SHOTS,`board-import-own-look-${engine}-${size}-${n}.png`)});
  const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<0.006,msg+' '+a+' vs '+b);
  // 보관함: 작은 토큰 · 원형 · 그리드 없음으로 만든 세 페이지 자료 + 유니폼 모양 한 페이지 자료
  const L=await f.evaluate(()=>tokScaleLevels());
  const SMALL=L[0],ONE=Math.round(L[4]*100)/100;   // 사다리 [4] — 아래에서 쓰는 다른 크기([1] · [2] · [3])와 겹치지 않게
  await f.evaluate(async([SMALL,ONE])=>{ const lib=await libGet();
    const sn=(x,n,o)=>Object.assign({players:Array.from({length:n},(_,i)=>({id:'m'+x+'_'+i,team:i%2?'blue':'red',num:String(i+1),x:120+(i%8)*95,y:90+Math.floor(i/8)*120})),equipment:[],drawings:[],ball:null,pitchN:1,tokenScale:SMALL,tokV:2,tokShape:'circle',label:'num',lines:true,gridType:'off'},o||{});
    lib.unshift({libId:'VOWNM',type:'board',name:'작은 여러 장',folder:'',thumb:'',tags:[],savedAt:Date.now(),snap:sn(1,24),pages:[{snap:sn(1,24),name:'전체선수',thumb:''},{snap:sn(2,30),name:'신입생',thumb:''},{snap:sn(3,16),name:'압박',thumb:''}]});
    lib.unshift({libId:'VOWNS',type:'board',name:'유니폼 한 장',folder:'',thumb:'',tags:[],savedAt:Date.now()-1000,snap:sn(9,20,{tokenScale:ONE,tokShape:'shirt'})});
    await libWrite(lib); try{libTouch();}catch(_){} },[SMALL,ONE]);
  // 작업 보드 1페이지: 선수 둘 · 콘 하나, 토큰 세 칸 크게
  await f.evaluate(()=>{pushUndo();state.players=[{id:'w1',team:'red',num:'7',x:400,y:320},{id:'w2',team:'blue',num:'5',x:520,y:340}];state.equipment=[{id:'e1',team:'cone',x:300,y:300}];renderTokens();for(let i=0;i<3;i++)scaleAll(1.25);});
  const BIG=await f.evaluate(()=>state.tokenScale);assert.ok(ONE>BIG&&BIG>SMALL,JSON.stringify([ONE,BIG,SMALL]));
  const now=()=>f.evaluate(()=>{const pg=window.__psPages.pg(),pi=window.__psPages.pageInfo(),lk=window.__lookNow();
    return {ts:state.tokenScale,shape:lk.tokShape,grid:lk.gridType,idx:pi?pi.idx:0,n:pg?pg.length:1,g:pg?pg.map(p=>p.lookG||''):null,first:state.players[0]?state.players[0].id:'',tok:state.players[0]?_tokScaleOf(state.players[0]):0}; });
  const tab=async i=>{await f.evaluate(i=>document.querySelectorAll('#boardPageStrip .bp-tab')[i].click(),i);await page.waitForTimeout(500);};
  const imp=async name=>{await f.evaluate(()=>document.getElementById('bpImportBoard').click());
    await f.waitForFunction(n=>{const o=document.getElementById('bdImportOverlay');return o&&[...o.querySelectorAll('button')].some(b=>b.textContent.includes(n)&&b.onclick&&b.onclick.__psSafe);},name,{timeout:12000});
    await f.evaluate(n=>[...document.getElementById('bdImportOverlay').querySelectorAll('button')].find(b=>b.textContent.includes(n)).click(),name);await page.waitForTimeout(700);};
  const base=await now();
  await shot('1-work-board');

  // 1) 여러 페이지 자료 가져오기 → 새 페이지 셋, 그 자료의 설정 그대로
  await imp('작은 여러 장');
  let s=await now();
  assert.deepEqual([s.n,s.idx,s.first],[4,1,'m1_0'],JSON.stringify(s));
  near(s.ts,SMALL,'가져온 페이지는 그 자료의 토큰 크기');
  assert.deepEqual([s.shape,s.grid],['circle','off'],'모양 · 그리드도 그 자료 것');
  assert.equal(s.g[1],s.g[2]);assert.equal(s.g[2],s.g[3]);assert.notEqual(s.g[0],s.g[1],'가져온 셋이 한 묶음, 원래 페이지는 다른 묶음 '+JSON.stringify(s.g));
  const imported={look:await f.evaluate(()=>JSON.stringify(window.__lookNow())),tok:s.tok};
  await shot('2-imported');
  // 원래 페이지는 그대로
  await tab(0);s=await now();
  near(s.ts,BIG,'원래 페이지 크기 그대로');assert.deepEqual([s.shape,s.grid,s.first],[base.shape,base.grid,'w1']);
  await tab(2);s=await now();near(s.ts,SMALL,'가져온 다른 페이지도');assert.equal(s.first,'m2_0');

  // 2) 묶음 안에서는 3.017 그대로 — 가져온 페이지에서 키우면 가져온 페이지들만 함께
  await f.evaluate(()=>scaleAll(1.25));const MID=await f.evaluate(()=>state.tokenScale);assert.ok(MID>SMALL&&MID<BIG);
  await tab(3);near((await now()).ts,MID,'같은 묶음은 함께');
  await tab(0);near((await now()).ts,BIG,'다른 묶음은 그대로');
  await f.evaluate(()=>scaleAll(0.8));const BASE2=await f.evaluate(()=>state.tokenScale);assert.ok(BASE2<BIG);
  await tab(1);near((await now()).ts,MID,'원래 페이지에서 줄여도 가져온 페이지는 그대로');

  // 3) 가져온 페이지에서 «＋ 페이지» → 보던 묶음을 잇는다
  await f.evaluate(()=>[...document.getElementById('boardPageStrip').querySelectorAll('button.bp-add')].find(b=>/^＋/.test(b.textContent.trim())).click());await page.waitForTimeout(400);
  s=await now();assert.deepEqual([s.n,s.idx],[5,2]);near(s.ts,MID,'새 페이지는 보던 크기');assert.equal(s.g[2],s.g[1],'새 페이지는 보던 묶음');

  // 4) 한 페이지 자료 — 내용 있는 페이지에서 가져오면 새 페이지에, 그 자료의 설정으로. ⌘Z · 다시 실행
  await tab(0);
  await imp('유니폼 한 장');
  s=await now();
  assert.deepEqual([s.n,s.idx,s.first,s.shape],[6,1,'m9_0','shirt'],JSON.stringify(s));near(s.ts,ONE,'한 페이지 자료도 제 크기');
  assert.ok(s.g[1]&&s.g.filter(x=>x===s.g[1]).length===1,'이 페이지만 새 묶음 '+JSON.stringify(s.g));
  const gOne=s.g[1];
  await f.evaluate(()=>undoLast());await page.waitForTimeout(300);s=await now();
  assert.equal(s.first,'','되돌리면 빈 페이지');near(s.ts,BASE2,'설정도 가져오기 전(보던 페이지) 것');assert.equal(s.shape,base.shape);assert.equal(s.g[1],s.g[0],'묶음도 돌아간다');
  await f.evaluate(()=>redoLast());await page.waitForTimeout(300);s=await now();
  assert.deepEqual([s.first,s.shape,s.g[1]],['m9_0','shirt',gOne]);near(s.ts,ONE,'다시 실행');
  await tab(0);near((await now()).ts,BASE2,'원래 페이지는 여전히 그대로');
  await shot('3-pages');

  // 5) 새로고침해도 — 페이지마다 제 묶음의 크기
  await f.evaluate(()=>window.__boardSaveExplicit());await page.waitForTimeout(800);
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);await page.waitForTimeout(1500);
  f=await boardFrame();await page.waitForTimeout(1200);
  s=await now();assert.equal(s.n,6,'여섯 페이지 '+JSON.stringify(s));
  for(const [i,want,msg] of [[0,BASE2,'원래 페이지'],[1,ONE,'유니폼 한 장'],[2,MID,'가져온 여러 장'],[4,MID,'가져온 여러 장 끝'],[3,MID,'가져온 페이지에서 만든 새 페이지']]){
    if((await now()).idx!==i)await tab(i);near((await now()).ts,want,'새로고침 뒤 '+msg);}

  // 6) «보관함에서 볼 때와 똑같이» — 보관함에서 그 자료를 열었을 때의 설정 · 토큰 배율이 가져왔을 때와 같다
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  await f.waitForFunction(()=>window.__csView==='session'&&document.getElementById('dfNew'),null,{timeout:20000});await page.waitForTimeout(700);
  await f.evaluate(()=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.textContent.includes('작은 여러 장'));[...c.querySelectorAll('button')].find(b=>b.textContent.trim()==='편집').click();});
  await f.waitForFunction(()=>!!window.__vaultEdit&&state.players.length===24,null,{timeout:20000});await page.waitForTimeout(1200);
  const vault=await f.evaluate(()=>({look:JSON.stringify(window.__lookNow()),tok:_tokScaleOf(state.players[0])}));
  assert.equal(imported.look,vault.look,'가져온 직후의 보드 설정 = 보관함에서 연 설정');
  assert.equal(imported.tok,vault.tok,'토큰 배율도 같다');
  await shot('4-vault');

  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],JSON.stringify(errs));
  console.log(JSON.stringify({ok:true,engine,size,SMALL,ONE,MID,BASE2,BIG}));
}finally{ for(const b of Object.values(browsers))await b.close().catch(()=>{}); await fx.close?.(); }
