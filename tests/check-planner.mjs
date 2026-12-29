// Exercise the actual shell, schedule and editor with an isolated, synthetic team.
// node tests/check-planner.mjs desktop | ipad | phone
import {startFixture,openApp,WT,SHOTS} from './fixtures/team-app.mjs';
import assert from 'node:assert/strict';
const fx=await startFixture(),browsers={},mode=process.argv[2]||'desktop';
const remote=key=>JSON.parse(fx.db.get(WT+'|'+key).v);
const tue=()=>remote('process_coach_v1').weeks[0][1];
// This drill tests rotation across both teams, so explicitly invite both.
const fixture=remote('process_coach_v1');
fixture.weeks[0][1].trainings[0].grp=['A팀','B팀'];
fx.db.get(WT+'|process_coach_v1').v=JSON.stringify(fixture);
const original=tue().trainings[0];
const scout=remote('scout_tool_v1').players;
const library=JSON.stringify([...fx.lib]);
const day=()=>page.locator('.pw-day[data-day="1"]');
const planner=()=>page.locator('#ps-drill-week');
const sheet=()=>page.frameLocator('#fProcess');
const record=()=>tue().board.trainData?.find(d=>d?.trainingPlan?.lineup)?.trainingPlan;
const wait=async check=>{
  for(let i=0;i<65;i++){
    if(check())return;
    await page.waitForTimeout(200);
  }
  throw Error('No matching schedule write in fixture');
};
let page,logs=[];
async function open(){
  const app=await openApp(fx,mode,{browsers,dark:mode==='ipad'});
  page=app.page;logs=app.logs;
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>console.warn('page error',e.message));
  await page.evaluate(()=>window.__psShowApp('process'));
  await show();
}
async function show(){
  await (await (await page.waitForSelector('#fProcess')).contentFrame()).evaluate(()=>{document.querySelector('#vtoggle [data-v=day]').click();focusScheduleDate(0,1);renderDay()});
  await sheet().locator('.ps-plan-link:visible').first().click();
  await day().click();
}
async function shot(name){
  await page.waitForTimeout(280);
  await page.screenshot({path:SHOTS+'/'+mode+'-'+name+'.png'});
}
const count=()=>planner().locator('[data-op=availability] b').innerText();
try{
  await open();
  assert.equal(await count(),'18');
  await planner().locator('[data-op=availability]').click();
  const roster=sheet().locator('#psSessionRoster select');
  await roster.first().waitFor();
  assert.equal(await roster.count(),18);
  for(const [id,state] of [['vp16','rest'],['vp17','injury'],['vp18','rehab']]){
    await sheet().locator('#psSessionRoster [data-player="'+id+'"]').selectOption(state);
  }
  await shot('availability');
  await sheet().locator('.wf-x').click();
  await wait(()=>tue().trainings[0]?.sessionPlan?.status?.vp18==='rehab');
  await show();
  assert.equal(await count(),'15');
  await shot('week');
  const board=page.frameLocator('#fBoard');
  if(mode==='desktop'){
    const drop=planner().locator('.pw-group[data-p="1"] .pw-drop');
    await planner().locator('#pw-cards .pw-card').first().dragTo(drop);
  }else{
    await planner().locator('[data-op=import]').click();
    await page.locator('[data-op=use-training]').click();
  }
  if(mode==='phone'){
    const panel=page.locator('.pw-pocket');
    await panel.locator('[data-player]').first().click();
    await panel.locator('[data-slot]').first().click();
    await panel.locator('[data-auto]').click();
    await shot('board');
    await panel.locator('[data-apply]').click();
  }else{
    await board.locator('#lk-panel').waitFor();
    assert.equal(await board.locator('#lk-panel [data-person]').count(),15);
    if(mode==='desktop'){
      await board.locator('#lk-panel [data-person="0"]').dragTo(board.locator('#tokenLayer .token[data-id]').first());
      await board.locator('#lk-panel [data-clear]').first().waitFor();
    }
    await board.locator('[data-cmd=fill]').click();
    await shot('board');
    await board.locator('[data-cmd=rotation]').click();
    await shot('rotation');
    await board.locator('#editorDone').click();
  }
  await planner().waitFor();
  await wait(()=>record());
  const {members,lineup}=record();
  assert.equal(members.length,15);
  assert.deepEqual(members,scout.slice(0,15).map(p=>p.id));
  assert.equal(lineup.sets.length,3);
  for(const set of lineup.sets){
    assert.equal(set.length,11);assert.equal(new Set(set).size,11);
    assert.ok(set.every(i=>Number.isInteger(i)&&i>=0&&i<15));
  }
  assert.equal(new Set(lineup.sets.flat()).size,15);
  assert.equal(tue().trainings[0].note,original.note);
  assert.equal(tue().trainings[0].slot,original.slot);
  // The existing roster loader fills in a derived posName on first launch.
  const profileRows=rows=>rows.map(({posName,...fields})=>fields);
  assert.deepEqual(profileRows(remote('scout_tool_v1').players),profileRows(scout));
  assert.equal(JSON.stringify([...fx.lib]),library);
  assert.equal(remote('process_coach_v1').weeks[0][3].trainings[0].note,'가상 훈련 목');
  await shot('saved');
  assert.equal(logs.filter(l=>l.type==='pageerror').length,0);
  console.log(mode,'server saved, 15 available, 11 unique players x 3 sets, roster and vault unchanged');
  await page.context().close();
  await open();
  assert.equal(await count(),'15');
  await planner().locator('.pw-item .pw-name').first().click();
  if(mode==='phone')await page.locator('.pw-pocket [data-apply]').click();
  else{
    await boardFor(page).locator('#lk-panel [data-cmd=rotation]').waitFor();
    await boardFor(page).locator('#editorCancel').click();
  }
  await planner().waitFor();
  assert.deepEqual(record().lineup,lineup);
  assert.equal(logs.filter(l=>l.type==='pageerror').length,0);
  console.log(mode,'new context restored');
  if(mode==='desktop'){
    await planner().locator('[data-op=session-add]').click();
    const single=sheet().locator('#psSessionRoster [data-player="vp01"]');
    await single.waitFor();
    assert.equal(await single.inputValue(),'ok');
    assert.equal(await sheet().locator('#psSessionRoster [data-player="vp18"]').count(),0,'B팀은 A팀 세션에 들어가지 않음');
    await single.selectOption('out');
    await sheet().locator('.wf-x').click();
    await wait(()=>tue().trainings.some(t=>t.slot!==original.slot&&t.sessionPlan?.status?.vp01==='out'));
    assert.deepEqual(tue().trainings.find(t=>t.slot===original.slot).sessionPlan.status,{vp16:'rest',vp17:'injury',vp18:'rehab'});
    assert.deepEqual(record().lineup,lineup);
    await show();
    assert.equal(await planner().locator('[data-op=session-select]').count(),2);
    await shot('sessions');
    console.log('two independent sessions on the same day');
  }
}catch(e){
  console.error(e.stack?.slice(0,750));
  if(page&&!page.isClosed()){
    console.error(await page.evaluate(()=>[document.querySelector('#pw-toast')?.innerText,document.body.dataset.psApp,window.PSSync?.state(),document.querySelector('#pw-sessions')?.innerText?.slice(0,100)]));
    await shot('error').catch(()=>{});
  }
  console.error('writes',fx.writes.slice(-6).map(w=>[w.m,w.k]),logs.filter(l=>l.type==='pageerror'||l.type==='error').slice(-2).map(s=>s.text?.slice(0,165)));process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close();
  await fx.close();
}
function boardFor(page){return page.frameLocator('#fBoard')}
