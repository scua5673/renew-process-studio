import assert from 'node:assert/strict';
import {startFixture,openApp,WT,SIZES} from '../fixtures/team-app.mjs';

// Local loopback team. Pull another writer's row while the form retains focus.
// Exercise normal form handlers, durable receipts, IDB, sync and projection.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
const fx=await startFixture(),browsers={};
const row=id=>fx.db.get(WT+'|sq:'+id);
function edit(id,change){
  const record=row(id),player=JSON.parse(record.v);change(player);
  record.v=JSON.stringify(player);record.cupd=Math.max(Date.now(),record.cupd+1);
  record.updated_by='synthetic-other-coach';
}
try{
  const {page,logs}=await openApp(fx,'desktop',{browsers});
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator('#teamNav [data-team-key="players"]').click();
  const f=await (await page.waitForSelector('#fScout')).contentFrame();
  await f.waitForFunction(()=>typeof scoutBootPending!=='undefined'&&!scoutBootPending&&typeof rosterSaveRows==='function');
  await page.waitForFunction(()=>PSSync.state().kind==='ok'&&!PSSync.pending().count);
  const sync=()=>page.evaluate(()=>PSSync.syncNow('synthetic-roster-writer'));
  const read=id=>page.evaluate(async id=>JSON.parse((await storage.get('sq:'+id)).value),id);
  const holds=()=>page.evaluate(async()=>{
    const keys=await storage.keys(PSAutoSaveJournal.PREFIX),out=[];
    for(const k of keys.filter(k=>k.startsWith(PSAutoSaveJournal.PREFIX))){
      const doc=JSON.parse((await storage.get(k)).value);
      if(doc.reason==='items-stale-device')out.push(JSON.parse(doc.localRaw).ids);
    }
    return out;
  });
  async function settle(){
    for(let i=0;i<5;i++){
      await sync();
      await page.waitForTimeout(180);
      if(i>0&&(await holds()).length)break;
      if(i>0&&await f.evaluate(()=>!teamSaves.hasPending()&&!rosterOutbox().pending()))break;
    }
  }
  const field=f.locator('#plStrengths');
  // The roster view can already have a filled-in position label while the
  // individual player row still has just the position ID.
  await f.evaluate(()=>openPlayer('vp04'));
  await field.focus();
  edit('vp04',p=>{delete p.posName;});
  await sync();
  const original=await read('vp04');
  const shown=await f.evaluate(()=>rosterEditBase.players.find(p=>p.id==='vp04'));
  assert.ok(shown.posName);
  assert.equal(original.posName,undefined);
  const {posName,...plain}=shown;
  assert.deepEqual(plain,original);
  await f.locator('#plYearChips button',{hasText:'2학년'}).evaluate(b=>b.click());
  await settle();
  assert.deepEqual(await holds(),[],'a derived position label must not hold the school year');
  const saved=JSON.parse(row('vp04').v);
  assert.equal(saved.schoolYear,'2');assert.equal(saved.posId,original.posId);
  assert.equal(await f.evaluate(()=>rosterOutbox().pending()),false);
  await f.evaluate(()=>closePlayer());
  await f.evaluate(()=>openPlayer('vp01'));
  await field.focus();
  edit('vp01',p=>{p.num='88';p.profile.develop='Timing';});
  await sync();
  assert.equal((await read('vp01')).num,'88');
  assert.equal(await f.evaluate(()=>player('vp01').num),'1','focused form must still contain the old number');
  await field.pressSequentially('Pass');
  await settle();
  const result=JSON.parse(row('vp01').v);
  console.log(JSON.stringify({engine,held:await holds(),num:result.num,profile:result.profile}));
  assert.deepEqual(await holds(),[],'independent number and text edits must not create any review');
  assert.equal(result.num,'88');assert.equal(result.profile.develop,'Timing');assert.equal(result.profile.strengths,'Pass');
  assert.equal(await f.evaluate(()=>rosterOutbox().pending()),false);
  await field.blur();
  await f.waitForFunction(()=>player('vp01').num==='88'&&player('vp01').profile.strengths==='Pass',null,{timeout:9000});
  await settle();
  for(const key of ['scout_tool_v1','cs_squad_v1','cs_team_attrs_v1']){
    const doc=JSON.parse(fx.db.get(WT+'|'+key).v);
    const p=(doc.players||doc.roster).find(p=>p.id==='vp01');
    assert.equal(p.num,'88',key+' should retain the new number after leaving the editor');
    if(key==='scout_tool_v1')assert.equal(p.profile.strengths,'Pass');
  }
  await f.evaluate(()=>{closePlayer();openPlayer('vp03');});
  const number=f.locator('#plNum');
  await number.focus();
  edit('vp03',p=>{p.profile.strengths='New note';p.status='injury';});
  await sync();
  assert.equal((await read('vp03')).profile.strengths,'New note');
  await number.fill('67');
  await number.blur();
  await settle();
  const third=JSON.parse(row('vp03').v);
  assert.deepEqual([third.num,third.profile.strengths,third.status],['67','New note','injury']);
  assert.deepEqual(await holds(),[]);
  await f.evaluate(()=>{closePlayer();openPlayer('vp02');});
  await field.focus();
  edit('vp02',p=>{p.profile.strengths='Other text';});
  await sync();
  assert.equal((await read('vp02')).profile.strengths,'Other text');
  await field.fill('My text');
  await settle();
  assert.deepEqual(await holds(),[['vp02']],'conflicting edits to the same text must still go to review');
  assert.equal((await read('vp02')).profile.strengths,'Other text');
  assert.equal(JSON.parse(row('vp02').v).profile.strengths,'Other text');
  assert.equal(await f.evaluate(()=>rosterOutbox().read().rows.find(x=>x.id==='vp02').player.profile.strengths),'My text');
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'),[]);
  console.log(JSON.stringify({passed:true,engine}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
