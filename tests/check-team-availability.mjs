import assert from 'node:assert/strict';
import {startFixture,openApp,WT,WP,COACH} from './fixtures/team-app.mjs';
const fx=await startFixture({secondCoach:true}),browsers={};
const row=k=>fx.db.get(WT+'|'+k),read=k=>JSON.parse(row(k).v);
const perms=read('cs_perms_v1');
perms.members[COACH]={role:'staff',scopes:['team','schedule']};
row('cs_perms_v1').v=JSON.stringify(perms);
const main='scout_tool_v1',doc=read(main);
doc.players[0].status='injury';doc.players[1].status='rehab';row('sq:vp02').v=JSON.stringify(doc.players[1]);
row(main).v=JSON.stringify(doc);row('sq:vp01').v=JSON.stringify(doc.players[0]);
async function open(secondCoach){
  const {page}=await openApp(fx,'desktop',{browsers,secondCoach});
  page.setDefaultTimeout(15000);
  await page.locator('#appSeg [data-team-hub]').click();
  const f=await(await page.waitForSelector('#fScout')).contentFrame();
  await f.waitForFunction(()=>typeof avTeamEnabled==='function'&&avTeamEnabled()&&avCanEdit()&&!scoutBootPending);
  await f.evaluate(()=>setView('avail'));
  await f.locator('[data-av-st="vp01"]').first().waitFor();
  return f;
}
async function change(f,status){
  await f.locator('[data-av-start]').click();
  const original=row(main).v;
  await f.locator('[data-multi]').click();
  for(const id of ['vp01','vp02'])await f.locator('[data-av-st="'+id+'"]').click();
  await f.locator('[data-bulk="'+(status==='ok'?0:4)+'"]').click();
  assert.equal(row(main).v,original);
  const before=read(main).players[0].status;
  assert.notEqual(before,status);
  await f.page().locator('[data-team-key="players"][data-tn-grp="squad"]:visible').first().click();
  await f.getByRole('button',{name:'계속 수정'}).click();
  assert.equal(read(main).players[0].status,before);
  await f.locator('[data-av-team-save]').click();
  await f.waitForFunction(()=>!avSending);
  console.log('save',await f.evaluate(()=>[avMessage,avUiNotice?.text]),read(main).players[0].status,read('sq:vp01').status);
  assert.match(await f.locator('#availRoot').innerText(),/팀 공유 완료/);
  assert.equal(read(main).players.find(p=>p.id==='vp01').status,status);
  assert.equal(read('sq:vp01').status,status);
  assert.equal(read('sq:vp02').status,status);
}
async function check(f,status){
  await f.evaluate(()=>{setView('team');setView('avail');});
  await f.waitForFunction(s=>data.players.find(p=>p.id==='vp01').status===s&&document.querySelector('[data-av-st="vp01"]').classList.contains(s),status);
  console.log('received',status);
}
try{
  const a=await open(false),b=await open(true);
  await change(b,'ok');
  await a.page().bringToFront();
  await a.waitForFunction(()=>data.players.find(p=>p.id==='vp01').status==='ok'&&document.querySelector('[data-av-st="vp01"]').classList.contains('ok'),null,{timeout:100000});
  console.log('received ok on already open availability screen');
  await change(a,'out');await check(b,'out');
  await b.waitForFunction(()=>data.players.find(p=>p.id==='vp02').status==='out');
  await b.locator('[data-av-start]').click();
  await b.locator('[data-av-status="vp01"][data-state="ok"]').click();
  const navigation=b.page().locator('#teamNav [data-team-key="training"]:visible').first();
  await navigation.click();
  await b.getByRole('button',{name:'저장하지 않고 나가기'}).click();
  await b.page().waitForFunction(()=>document.body.dataset.psApp==='process');
  assert.equal(read(main).players[0].status,'out');
  assert.equal(fx.db.has(WP+'|'+main),false);
  console.log('PASS two-way team sync');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
