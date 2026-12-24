import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,WT,OUT,SIZES} from '../fixtures/team-app.mjs';

// Two devices edit the same training, one offline. Reordering the day must never
// redirect its recovery to the session now occupying the old position.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.scheduleRecovery={...SIZES.desktop,engine};
const fx=await startFixture(),browsers={},clients=[];
const key='process_coach_v1',row=fx.db.get(WT+'|'+key);
const doc=JSON.parse(row.v),day=doc.weeks[0][1];
const slot='SrestoreA',other='SkeepB';
day.trainings=[{slot,time:'15:00',grp:['A팀'],note:'A start',blocks:[]},
  {slot:other,time:'17:00',grp:['B팀'],note:'B untouched',blocks:[]}];
for(const [week,days] of Object.entries(doc.weeks))days.forEach((d,i)=>{if(d.board?.sched==='경기')d.mid='review-'+week+'-'+i;});
row.v=JSON.stringify(doc);
const sessions=()=>JSON.parse(row.v).weeks[0][1].trainings;
async function until(test,label){
  const end=Date.now()+30000;
  while(!await test()){if(Date.now()>end)throw Error(label);await new Promise(resolve=>setTimeout(resolve,100));}
}
const stable=c=>c.page.waitForFunction(()=>PSSync.state().kind==='ok'&&!PSSync.pending().count);
async function open(){
  const c=await openApp(fx,'scheduleRecovery',{browsers});clients.push(c);
  await c.page.locator('[data-team-hub="1"]:visible').click();
  await c.page.locator('[data-team-key="training"]:visible').click();
  c.frame=await (await c.page.waitForSelector('#fProcess')).contentFrame();
  await c.frame.waitForFunction(()=>typeof weeksMap==='object'&&PSSchedule.raw()!=null&&!window.__psSyncLocked);
  if(!await c.frame.locator('#weekView').isVisible())await c.frame.locator('#vtoggle [data-v="week"]:visible').click();
  await stable(c);return c;
}
async function edit(c,note){
  await c.frame.locator('button.wks-fill[onclick*="'+slot+'"]:visible').click();
  await c.frame.locator('#wfNote').fill(note);
  await c.frame.getByRole('button',{name:'완료',exact:true}).click();
}
let release;
const gate=new Promise(resolve=>{release=resolve;});
try{
  const a=await open(),b=await open();
  console.log('Both devices ready');
  let paused=true,waiting=false;
  await b.context.route(url=>url.origin===fx.base&&url.pathname==='/rest/v1/ps_kv',async route=>{
    if(paused){waiting=true;await gate;}
    await route.continue();
  });
  await edit(b,'A earlier');
  await until(()=>waiting,'delayed request');
  await b.frame.waitForFunction(()=>JSON.parse(PSSchedule.raw()).weeks[0][1].trainings[0].note==='A earlier');
  await edit(a,'A later');await until(()=>sessions()[0].note==='A later','other device saved');await stable(a);
  paused=false;release();
  await b.page.waitForFunction(()=>PSSync.merge.notes().some(n=>n.mine===JSON.stringify('A earlier')));
  await stable(b);
  const note=await b.page.evaluate(()=>PSSync.merge.notes().find(n=>n.mine===JSON.stringify('A earlier')));
  console.log('Recovery target',note.path);
  await b.frame.locator('b[title="시간 정하기"][onclick*="'+slot+'"]:visible').click();
  await b.frame.locator('#sesFree').fill('19:30');
  await b.frame.getByRole('button',{name:'적용',exact:true}).click();
  await until(()=>sessions()[1]?.slot===slot&&sessions()[1].time==='19:30','reordered session saved');
  await stable(b);
  const before=sessions();
  console.log('Reordered',before.map(s=>s.slot));
  assert.equal(before[0].slot,other);assert.equal(before[1].note,'A later');
  await b.page.locator('#gearBtn').click();
  await b.page.getByRole('tab',{name:'데이터',exact:true}).click();
  await b.page.locator('.gp-grp-adv').click();
  const choose=b.page.locator('#psMergePick');
  if(await choose.isVisible())await choose.selectOption(note.id);
  await b.page.waitForFunction(id=>document.querySelector('#psMergeBar').dataset.id===id,note.id);
  console.log('Attempting recovery');
  await b.page.locator('#psMergeMine').click();
  await b.page.waitForFunction(()=>!document.querySelector('#psMergeMine').disabled);
  assert.equal(await b.page.evaluate(id=>PSSync.merge.notes().some(n=>n.id===id),note.id),false,'recovery did not commit');
  await until(()=>sessions()[1]?.note==='A earlier','restored note saved to team');await stable(b);
  const expected=structuredClone(before);expected[1].note='A earlier';
  assert.deepEqual(sessions(),expected);
  console.log('Team accepted recovery');
  await a.context.close();await b.context.close();
  const c=await open();
  await c.frame.waitForFunction(()=>weeksMap[0]?.[1]?.trainings?.[1]?.note==='A earlier');
  assert.deepEqual(await c.frame.evaluate(()=>JSON.parse(PSSchedule.raw()).weeks[0][1].trainings),expected);
  await c.page.screenshot({path:path.join(OUT,'reopened.png'),animations:'disabled'});
  for(const client of clients)assert.deepEqual(client.logs.filter(l=>l.type==='pageerror'),[]);
  console.log(JSON.stringify({passed:true,engine,order:sessions().map(s=>s.slot),fresh:true}));
}catch(error){
  console.error('Last schedule',sessions().map(s=>[s.slot,s.note,s.time]));
  for(const c of clients)if(!c.page.isClosed())console.error(await c.page.evaluate(()=>({
    state:PSSync.state(),notes:PSSync.merge.notes(),schedule:JSON.parse(localStorage.getItem('process_coach_v1'))?.weeks[0][1]?.trainings,
    diag:PSSync.diagLog?.().slice(-4)
  })).catch(()=>null));
  throw error;
}finally{
  release();for(const b of Object.values(browsers))await b.close();
  await fx.close();
}
