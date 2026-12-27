import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES,WT,WP} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
const touch=engine==='webkit';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:touch?1100:1512,height:touch?820:934},hasTouch:touch,deviceScaleFactor:1};
try{
  const team=fx.db.get(WT+'|scout_tool_v1'),data=JSON.parse(team.v);
  const positions=['GK','LB','LCB','RCB','RB','DM','CM','AM','LW','RW','CF'];
  data.players=Array.from({length:56},(_,i)=>{
    const id='vp'+String(i+1).padStart(2,'0'),k='sq:'+id;
    const p={id,name:'선수 '+(i+1),num:String(i+1),schoolYear:i%3+1,grp:i<27?'A팀':'B팀',type:'ours',
      posId:'pos_'+positions[i%11],status:i<54?'ok':i===54?'rehab':'out',levels:{},profile:{}};
    fx.db.set(WT+'|'+k,{...team,k,v:JSON.stringify(p)});
    return p;
  });
  team.v=JSON.stringify(data);
  const {page,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true,dark:touch});
  page.setDefaultTimeout(10000);
  await page.goto(new URL('?worktabs=1',page.url()).href);
  const press=btn=>touch?btn.tap():btn.click();
  async function board(){
    await page.locator('#psWorkTabs .workDoc').waitFor();
    const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
    await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner));
    return f;
  }
  let f=await board();
  const original=await f.evaluate(()=>localStorage.getItem('scout_tool_v1'));
  await f.evaluate(()=>{
    applyFormationTo('blue','433');applyFormationTo('red','442');
    const snap=captureSnap();
    __psPages.restoreContext({pages:[{name:'작전판',snap},{name:'원본',snap:JSON.parse(JSON.stringify(snap))}],idx:0});
    ensureAnimMode(true);document.getElementById('animAdd').click();
  });
  await f.waitForFunction(()=>anim.frames.length>=2);
  await f.evaluate(()=>{state.players[0].x+=40;renderTokens();autoSaveAnimFrame();});
  const panel=f.locator('#boardTools'),tab=panel.locator('[data-bt-tab=available]'),root=panel.locator('#training-pool');
  const cards=root.locator('.cards button'),search=root.locator('input[type=search]');
  const summary=()=>root.locator('.summary').textContent();
  const players=()=>f.evaluate(()=>state.players.map(p=>[p.id,p.team,p.name||'',p.num,p.x,p.y]));
  const scenes=()=>f.evaluate(()=>anim.frames.map(x=>x.snap.players.map(p=>[p.name||'',p.x,p.y])));
  const shot=async(name,el=panel)=>{
    if(el===page)await f.locator('#cs-ftoast[aria-hidden=false]').waitFor({state:'detached'});
    await page.mouse.move(40,40);await el.screenshot({path:SHOTS+'/'+name+'.png',animations:'disabled'});
  };
  const before=await players(),motion=await scenes();
  assert.equal(before.length,22);
  await press(tab);
  await cards.first().waitFor();
  assert.equal(await summary(),'배치 0명 · 미배치 54명 · 제외 2명');
  assert.deepEqual(await root.locator('[data-side]').allTextContents(),['팀 1','팀 2','팀 3','팀 4']);
  assert.equal(await root.locator('[data-grids]:visible').count(),0);
  assert.equal((await root.locator('header').textContent()).split(' ')[0],await f.evaluate(()=>todayStr()));
  await press(root.locator('[data-by=pos]'));
  assert.equal(await root.locator('.list>.row').count(),11);
  await press(root.locator('[data-by=year]'));
  assert.deepEqual(await root.locator('.pool-year strong').allTextContents(),['1학년 · 18명','2학년 · 18명','3학년 · 18명']);
  await press(root.locator('[data-grade="2"]'));
  assert.equal(await root.locator('.pool-year .position-players button').count(),18);
  await shot('year');
  await press(root.locator('[data-by=club]'));
  assert.deepEqual(await root.locator('.pool-club strong').allTextContents(),['A팀 · 27명','B팀 · 27명']);
  assert.equal(await root.locator('.pool-club').first().locator('.position-row').count(),11);
  await shot('board',page);
  await shot('club');
  assert.ok(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight>el.clientHeight));
  await root.evaluate(el=>el.scrollTop+=445);
  const head=await root.locator('.pool-club .row').first().boundingBox();
  const gap=head.y-(await root.boundingBox()).y;
  assert.ok(Math.abs(gap)<2,'sticky group header gap '+gap);
  await shot('positions');
  await root.evaluate(el=>el.scrollTop=0);
  for(const [i,team] of ['green','yellow','red'].entries()){
    await press(root.locator('[data-side='+team+']'));
    assert.equal(await root.locator('.batch').first().textContent(),'팀 '+(4-i)+' 빈자리 채우기');
  }
  await search.fill('선수 54');await search.blur();
  assert.equal(await cards.count(),1);
  const box=await f.locator('#boardStage > svg.board').boundingBox();
  const empty=()=>{
    const x=box.x+box.width*.51,y=box.y+box.height*.33;
    return touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  };
  await press(cards.first());await empty();
  assert.deepEqual((await players()).at(-1).slice(1,3),['red','선수 54']);
  assert.equal(await cards.first().isDisabled(),true);
  await search.fill('선수 53');await search.blur();
  const target=f.locator('#tokenLayer .token[data-id="'+before[0][0]+'"]');
  if(touch){
    await press(cards.first());await press(target);
  }else{
    await cards.first().scrollIntoViewIfNeeded();
    const a=await cards.first().boundingBox(),b=await target.boundingBox();
    await page.mouse.move(a.x+15,a.y+15);await page.mouse.down();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:14});await page.mouse.up();
  }
  const replaced=await players();
  assert.equal(replaced.length,23);
  assert.deepEqual(replaced[0].slice(0,3),[before[0][0],'blue','선수 53']);
  assert.deepEqual(replaced[0].slice(4),before[0].slice(4));
  const after=await scenes();
  assert.ok(after.every(s=>s[0][0]==='선수 53'&&s.at(-1)[0]==='선수 54'));
  assert.deepEqual(after.map(s=>s[0].slice(1)),motion.map(s=>s[0].slice(1)));
  const history=key=>f.evaluate(id=>document.getElementById(id+'Btn').click(),key);
  await history('undo');await history('undo');
  assert.deepEqual(await players(),before);assert.deepEqual(await scenes(),motion);
  await history('redo');await history('redo');
  assert.deepEqual(await players(),replaced);
  await search.fill('');await search.blur();
  await press(root.locator('[data-side=blue]'));
  assert.equal(await root.locator('.batch').first().textContent(),'팀 1 빈자리 채우기');
  await press(root.locator('.batch').first());
  const filled=await players();
  assert.equal(filled.filter(p=>p[1]==='blue'&&p[2]).length,11);
  assert.deepEqual(filled[0],replaced[0]);
  assert.deepEqual(filled.slice(11),replaced.slice(11));
  // The existing 4-3-3 left back slot gets a left back and keeps its coordinates.
  assert.equal(filled[1][2],'선수 2');
  assert.deepEqual(filled.map(p=>p.slice(4)),replaced.map(p=>p.slice(4)));
  await press(root.locator('input[type=checkbox]'));
  assert.equal(await cards.count(),42);
  await shot('filled',page);
  await press(cards.first());
  const pages=f.locator('#boardPageStrip .bp-tab');
  await press(pages.nth(1));
  await f.waitForFunction(()=>__psPages.book.idx()===1);
  await empty();
  assert.equal((await players()).length,22);
  assert.ok((await players()).every(p=>!p[2]));
  await press(pages.first());
  await f.waitForFunction(()=>__psPages.book.idx()===0);
  assert.deepEqual(await players(),filled);
  assert.equal(await f.evaluate(()=>__boardSaveExplicit({quiet:true,noLink:true})),true);
  await page.reload();f=await board();
  assert.deepEqual(await players(),filled);
  assert.equal(await f.evaluate(()=>localStorage.getItem('scout_tool_v1')),original);
  const available=f.locator('#boardTools [data-bt-tab=available]');
  await press(available);
  const roster=f.locator('#boardTools #training-pool');
  await roster.locator('.cards button').first().waitFor();
  assert.equal(await roster.locator('.summary').textContent(),'배치 12명 · 미배치 42명 · 제외 2명');
  await press(f.locator('#boardTools [aria-controls=boardTools]'));
  assert.equal(await roster.count(),0);
  await press(f.locator('#boardToolsToggle'));await press(available);
  await roster.locator('.cards button').first().waitFor();
  await f.evaluate(()=>{state.boardLocked=true;});
  await roster.locator('.cards').first().waitFor({state:'detached'});
  await f.evaluate(()=>{state.boardLocked=false;});
  await press(available);await roster.locator('.cards button').first().waitFor();
  await page.evaluate(wid=>{PSSync.switchWorkspace(wid);},WP);
  await page.waitForFunction(wid=>window.PSSync?.activeWs()===wid&&PSSync.dataUnlocked(),WP,{timeout:30000});
  f=await board();
  await press(f.locator('#boardTools [data-bt-tab=available]'));
  const personal=f.locator('#boardTools #training-pool');
  await personal.locator('header').filter({hasText:'팀 선수단'}).waitFor();
  assert.equal(await personal.locator('.cards button').count(),0);
  assert.equal(fx.db.has(WP+'|scout_tool_v1'),false);
  assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,125)),[]);
  console.log(engine,'board availability, grouping, team placement, swap, undo/redo, scenes, pages, reload and workspace isolation passed');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
