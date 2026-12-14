import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
// 3.440 — 한 장뿐인 작업 보드의 그 장에 선수만 놓여 있을 때 여러 페이지 자료를 «보드 가져오기»로 가져오면 그 첫 장이 사라졌다.
//  book.append 는 패턴북의 «빈 첫 시퀀스»를 걷는데 그 기준(_bkBlank)이 선수를 세지 않는다 — 패턴북의 새 시퀀스는 선수가 놓인 채 시작하기 때문이다.
//  작업 보드에서는 선수만 놓은 장도 코치가 만든 것이고, 걷히면 되돌릴 길도 없었다(가져오기가 기록을 비운다).
//  이제: 지킬 것이 있는 첫 장(선수 · 장비 · 그림 · 장면 둘 이상)은 남는다. 정말 빈 장은 예전처럼 걷힌다(가져온 것이 1번).
// 합성 팀 fixture 에서만 돈다. WebKit 은 아이패드 폭, Chromium 은 데스크톱 폭.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const browsers={};
async function run(prepare,check){
  const fx=await startFixture();
  try{
    const {page,logs}=await openApp(fx,size,{browsers});
    await page.waitForTimeout(1500);
    const f=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
    await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&typeof _boardPrivateLoaded!=='undefined'&&_boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner)&&window.__psImportSafe&&openBoardImport.__psSafe,null,{timeout:30000});
    // 보관함: 세 페이지 자료(페이지마다 선수 여섯)
    await f.evaluate(async()=>{const lib=await libGet();
      const sn=x=>({players:Array.from({length:6},(_,i)=>({id:'m'+x+'_'+i,team:i%2?'blue':'red',num:String(i+1),x:120+i*95,y:90+x*120})),equipment:[],drawings:[],ball:null,pitchN:1});
      lib.unshift({libId:'VKEEP1',type:'board',name:'여러 장 자료',folder:'',thumb:'',tags:[],savedAt:Date.now(),snap:sn(1),pages:[{snap:sn(1),name:'가',thumb:''},{snap:sn(2),name:'나',thumb:''},{snap:sn(3),name:'다',thumb:''}]});
      await libWrite(lib);try{libTouch();}catch(_){}});
    const info=()=>f.evaluate(()=>{const pg=window.__psPages.pg();
      return {n:pg?pg.length:1,idx:window.__psPages.book.idx(),now:state.players.map(p=>p.id),firsts:pg?pg.map(p=>((p.snap&&p.snap.players&&p.snap.players[0])||{}).id||''):null};});
    assert.deepEqual(await info(),{n:1,idx:0,now:[],firsts:null},'새 작업 보드는 빈 한 장');
    await prepare(f);
    await f.evaluate(()=>document.getElementById('bpImportBoard').click());
    await f.waitForFunction(()=>{const o=document.getElementById('bdImportOverlay');return o&&[...o.querySelectorAll('button')].some(b=>b.textContent.includes('여러 장 자료')&&b.onclick&&b.onclick.__psSafe);},null,{timeout:12000});
    await f.evaluate(()=>[...document.getElementById('bdImportOverlay').querySelectorAll('button')].find(b=>b.textContent.includes('여러 장 자료')).click());
    await page.waitForTimeout(700);
    await check(f,info,page);
    const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
    assert.deepEqual(errs,[],JSON.stringify(errs));
  }finally{ await fx.close?.(); }
}
try{
  // 1) 선수만 놓인 첫 장 — 남는다. 가져온 세 장은 그 뒤에, 첫 번째로 가져온 장을 연다
  await run(async f=>{
    await f.evaluate(()=>{pushUndo();state.players=[{id:'w1',team:'red',num:'7',x:400,y:320},{id:'w2',team:'blue',num:'5',x:520,y:340}];renderTokens();});
  },async(f,info,page)=>{
    let s=await info();
    assert.deepEqual([s.n,s.idx],[4,1],'원래 장 + 가져온 세 장 '+JSON.stringify(s));
    assert.deepEqual(s.firsts,['w1','m1_0','m2_0','m3_0'],'첫 장은 그대로 맨 앞 '+JSON.stringify(s));
    assert.equal(s.now[0],'m1_0','첫 번째로 가져온 장을 연다');
    // 첫 장으로 돌아가면 놓아 둔 선수 둘이 그대로
    await f.evaluate(()=>document.querySelectorAll('#boardPageStrip .bp-tab')[0].click());await page.waitForTimeout(500);
    s=await info();assert.deepEqual([s.idx,s.now],[0,['w1','w2']],'놓아 둔 선수 그대로 '+JSON.stringify(s));
    // 새로고침 전 저장 사본에도 네 장
    assert.equal(await f.evaluate(()=>{const v=window.__psPages.liveVal();return v&&v.pages?v.pages.length:0;}),4);
  });
  // 2) 정말 빈 한 장 — 예전처럼 걷힌다(가져온 것이 1번)
  await run(async()=>{},async(f,info)=>{
    const s=await info();
    assert.deepEqual([s.n,s.idx],[3,0],'빈 장은 걷는다 '+JSON.stringify(s));
    assert.deepEqual(s.firsts,['m1_0','m2_0','m3_0']);
  });
  console.log(JSON.stringify({ok:true,engine,size}));
}finally{ for(const b of Object.values(browsers))await b.close().catch(()=>{}); }
