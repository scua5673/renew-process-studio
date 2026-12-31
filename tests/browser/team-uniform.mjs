import assert from 'node:assert/strict';
import {startFixture,openApp,WT,A,COACH,SIZES,OUT} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',browsers={};
SIZES.sharedKit={...SIZES.desktop,engine};
const fx=await startFixture({secondCoach:true,members:[
  {user_id:A,name:'가상 팀장',email:'a@example.invalid',role:'owner'},
  {user_id:COACH,name:'가상 코치',email:'coach@example.invalid',role:'member'}
]});
const row=k=>fx.db.get(WT+'|'+k),doc=k=>JSON.parse(row(k).v);
const players=()=>[...fx.db.values()].filter(r=>r.workspace_id===WT&&r.k.startsWith('sq:')).map(r=>JSON.parse(r.v));
async function open(secondCoach,team){
  const {page,context}=await openApp(fx,'sharedKit',{browsers,secondCoach,tilt3d:false});
  await page.waitForFunction(()=>PSSync.state().kind==='ok'&&!PSSync.pending().count);
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await (await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__psKitOpen&&window.__boardReady&&window.__boardRestoreDone&&(!boardPrivateOwner()||(window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner))));
  assert.equal(await page.evaluate(()=>PSSync.session().uid),secondCoach?COACH:A);
  await f.evaluate(team=>window.__psKitOpen({team}),team);
  await f.waitForSelector('#psKitEd .ke-publish');
  return {page,f,context};
}
let phase='prepare',active;
try{
  const perms=doc('cs_perms_v1');
  perms.members[COACH]={role:'staff',scopes:['board','schedule','team','scout','gamemodel','terms']};
  perms.rosterEdit='staff';
  row('cs_perms_v1').v=JSON.stringify(perms);
  const roster=doc('scout_tool_v1');
  roster.meta.headline='공유 전 팀 문구';
  delete roster.meta.kit;
  row('scout_tool_v1').v=JSON.stringify(roster);
  const owner=await open(false,'red'),coach=await open(true,'blue');
  active=coach;
  const original=players();
  const untouched=()=>owner.f.evaluate(()=>[__getTeamStyle('blue'),__getGkStyle('blue'),state.players,state.drawings]);
  const before=await untouched();
  phase='edit and share pair';
  const {f,page}=coach;
  await f.click('#psKitEd [data-combo="0"]');
  await f.click('#psKitEd [data-pat="check"]');
  await f.click('#psKitEd [data-collar="polo"]');
  await f.click('#psKitEd [data-gk="1"]');
  await f.click('#psKitEd [data-combo="3"]');
  const expected=await f.evaluate(()=>PSTeamUniform.pair({...state.teamKit.blue,...__getTeamStyle('blue')},{...state.teamKit['gk:blue'],...__getGkStyle('blue')}));
  assert.equal(expected.field.pat,'check');
  assert.equal(expected.field.collar,'polo');
  assert.equal(doc('scout_tool_v1').meta.kit,undefined);
  page.removeAllListeners('dialog');
  page.once('dialog',d=>d.dismiss());
  await f.click('#psKitEd .ke-publish');
  assert.equal(doc('scout_tool_v1').meta.kit,undefined);
  page.once('dialog',d=>d.accept());
  await f.click('#psKitEd .ke-publish');
  await f.waitForFunction(()=>!document.querySelector('.ke-publish').disabled);
  assert.match(await f.locator('.ke-msg').innerText(),/공유했습니다/);
  const saved=doc('scout_tool_v1').meta;
  assert.ok(saved.kit.homeUniformAt);
  assert.deepEqual(saved.kit,{homeUniformAt:saved.kit.homeUniformAt,main:expected.field.main,gk:expected.gk.main,uniformV1:expected});
  assert.equal(saved.headline,roster.meta.headline);
  phase='second account reads, then applies to red only';
  active=owner;
  await owner.page.evaluate(()=>PSSync.syncNow('synthetic-kit-read'));
  await owner.f.waitForSelector('#psKitEd .ke-load');
  assert.notEqual(await owner.f.evaluate(()=>__getTeamStyle('red').pat),'check');
  await owner.f.click('#psKitEd .ke-load');
  const got=await owner.f.evaluate(()=>PSTeamUniform.pair({...state.teamKit.red,...__getTeamStyle('red')},{...state.teamKit['gk:red'],...__getGkStyle('red')}));
  assert.deepEqual(got,expected);
  assert.deepEqual(await untouched(),before);
  assert.deepEqual(players(),original);
  // No explicit save of private drawings. Applying the shared uniform is a separate preference.
  for(const [client,side] of [[owner,'red'],[coach,'blue']]){
    active=client;phase='restart '+side;
    if(client===coach)client.page.on('dialog',d=>d.type()==='beforeunload'?d.accept():d.dismiss());
    await client.page.reload();
    // Startup sync can reopen the shell. Wait on the current frame before keeping its handle.
    await client.page.waitForFunction(()=>window.PSSync?.dataUnlocked()&&PSSync.state().kind==='ok'&&!PSSync.pending().count);
    await client.page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
    await client.page.waitForFunction(s=>{
      const b=document.getElementById('fBoard')?.contentWindow;
      return window.PSSync?.dataUnlocked()&&!document.body.classList.contains('ps-booting')&&
        b?.__psKitOpen&&b.__boardReadySent&&!b.__boardRestoring&&
        (!b.boardPrivateOwner()||(b._boardPrivateLoaded&&b.boardPrivateCurrent(b._boardPrivateOwner)))&&
        b.__getTeamStyle(s).pat==='check';
    },side);
    await client.page.locator('body > div[style*="2147483646"]').filter({hasText:'PROCESSSTUDIO'}).waitFor({state:'detached'});
    const board=await (await client.page.waitForSelector('#fBoard')).contentFrame();
    client.f=board;
    const pair=await board.evaluate(s=>PSTeamUniform.pair({...state.teamKit?.[s],...__getTeamStyle(s)},{...state.teamKit?.['gk:'+s],...__getGkStyle(s)}),side);
    if(side==='red'){
      await board.evaluate(()=>window.__psKitOpen({team:'red'}));
      await board.waitForSelector('#psKitEd .ke-load');
      await board.locator('#psKitEd').screenshot({path:OUT+'/kit-after-restart.png',animations:'disabled'});
    }
    assert.deepEqual(pair,expected,'field + GK after restart on '+side);
    assert.notEqual(await board.evaluate(s=>__getTeamStyle(s==='red'?'blue':'red').pat,side),'check');
  }
  phase='publish away, preserve home, apply either kit to either side';
  const board=owner.f;
  await board.click('#psKitEd [data-team="blue"]');
  const awayCard=board.locator('[data-slot=away]');
  assert.equal(await awayCard.locator('.ke-load').isVisible(),false);
  await board.click('#psKitEd [data-combo="2"]');
  owner.page.removeAllListeners('dialog');
  owner.page.once('dialog',dialog=>dialog.accept());
  await awayCard.locator('.ke-publish').click();
  await board.waitForFunction(()=>!document.querySelector('.ke-publish').disabled);
  const away=doc('scout_tool_v1').meta.kit.awayUniformV1;
  assert.ok(away);
  if(process.env.PREVIEW)await board.locator('#psKitEd').screenshot({path:process.env.PREVIEW+'/kit.png'});
  assert.notEqual(away.field.main,expected.field.main);
  assert.deepEqual(doc('scout_tool_v1').meta.kit.uniformV1,expected);
  await awayCard.locator('[data-kit-action=save]').click();
  assert.match(await awayCard.locator('small').innerText(),/이 기기/);
  await awayCard.locator('.ke-switch').click();
  assert.match(await awayCard.locator('small').innerText(),/팀 공유/);
  for(const [side,slot,kit] of [['red','away',away],['blue','home',expected]]){
    await board.click('#psKitEd [data-team="'+side+'"]');
    await board.click('[data-slot='+slot+'] .ke-load');
    assert.equal(await board.evaluate(s=>__getTeamStyle(s).main,side),kit.field.main);
    assert.equal(await board.evaluate(s=>__getGkStyle(s).main,side),kit.gk.main);
  }
  assert.deepEqual(await board.evaluate(()=>{
    const restored={};
    PSTeamUniform.restore(window,restored,window._boardPrivateBase?.cupd);
    return restored.teamColors;
  }),{blue:expected.field.main,red:away.field.main});
  console.log(JSON.stringify({engine,passed:true,field:got.field.pat,collar:got.field.collar,gk:got.gk.main,players:original.length}));
}catch(e){
  console.error(phase,await active?.page.evaluate(()=>window.PSSync?.state()).catch(()=>null),await active?.f.locator('.ke-msg').allTextContents().catch(()=>null));
  throw e;
}finally{
  for(const browser of Object.values(browsers))await browser.close();
  await fx.close();
}
