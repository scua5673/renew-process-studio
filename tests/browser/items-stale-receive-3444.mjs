import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp,A,COACH,WT,OUT,SIZES} from '../fixtures/team-app.mjs';

// 3.444 — 선수 입력 보류가 «받는 쪽»까지 통째로 막던 것(제보 babc20db: 한 코치 맥의 보류 1건 때문에 다른 코치가 바꾼 선수 번호가 열하루 동안 그 기기에 안 보였다).
// 보관된 행은 items-stale-held 와 같은 방법으로 만든다(실제 PSItems · IDB CAS · 기기 묶음). 그 뒤 서버에서 «다른 코치»가 다른 선수(vp02)의 번호를,
// 보류된 선수(vp01)의 번호도 바꾼다 → 회차 뒤 선수단 화면에 vp02 는 새 번호 · vp01 은 화면 값 그대로 · 보관 원문 그대로 · 동기화 상태는 여전히 보류.
// 고치기 전 코드는 «vp02 새 번호»에서 떨어진다(itemsApply 가 r.pending 으로 통째로 돌아갔다).
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.itemsReceive={...SIZES.desktop,engine};
const KEY='sq:vp01',OTHER='sq:vp02';
const fx=await startFixture({secondCoach:true,members:[
  {user_id:A,name:'가상 임원',email:'a@example.invalid',role:'owner'},
  {user_id:COACH,name:'가상 코치',email:'coach@example.invalid',role:'member'}
]}),browsers={};
const permissions=fx.db.get(WT+'|cs_perms_v1'),perms=JSON.parse(permissions.v);
perms.members[COACH]={role:'staff'};permissions.v=JSON.stringify(perms);
const save=(name,value)=>fs.writeFileSync(path.join(OUT,name),JSON.stringify(value,null,2)+'\n');
let page,context,team,logs=[];const proof={engine,synthetic:true,steps:[]};
async function poll(read,label,timeout=35000){
  const end=Date.now()+timeout;
  while(Date.now()<end){const v=await read();if(v)return v;await new Promise(r=>setTimeout(r,100));}
  throw Error('Synthetic condition timed out: '+label);
}
async function archives(){return page.evaluate(async()=>{
  const keys=(await storage.keys()).filter(k=>k.startsWith(PSAutoSaveJournal.PREFIX)),rows=[];
  for(const key of keys){const raw=(await storage.get(key))?.value;let doc;try{doc=JSON.parse(raw);}catch{}if(doc?.kind==='archive'&&doc.reason==='items-stale-device')rows.push({key,raw});}
  return rows;
});}
const screen=()=>team.evaluate(()=>{const f=id=>{const p=(data.players||[]).find(p=>p.id===id);return p?{num:String(p.num??''),memo:p.memo||''}:null;};return {vp01:f('vp01'),vp02:f('vp02')};});
function serverEdit(k,change){const row=fx.db.get(WT+'|'+k),p=JSON.parse(row.v);change(p);row.v=JSON.stringify(p);row.cupd=(+row.cupd||0)+1;row.updated_at=new Date().toISOString();row.updated_by='synthetic-other-coach';return row.v;}
try{
  ({page,context,logs}=await openApp(fx,'itemsReceive',{browsers}));
  await page.locator('[data-team-hub="1"]:visible').click();
  await page.locator('[data-team-key="players"][data-tn-grp="squad"]:visible').click();
  team=await (await page.waitForSelector('#fScout')).contentFrame();
  await team.waitForFunction(()=>typeof scoutBootPending!=='undefined'&&!scoutBootPending&&typeof rosterSaveRows==='function'&&typeof rosterOutbox==='function');
  await page.waitForFunction(()=>window.PSSync?.dataUnlocked()&&window.PSItems?.active()&&PSSync.state().kind==='ok'&&!PSSync.pending().count);
  const baseline=await poll(()=>page.evaluate(async()=>{const item=(await storage.get('sq:vp01'))?.value??null;if(!item||PSSync.state().kind!=='ok'||PSSync.pending().count)return false;return {item};}),'normal initial sync');
  const before=await screen();assert.ok(before.vp01&&before.vp02,'합성 선수 둘이 화면에 있다');
  // 1) 옛 입력 CAS 실패 → 배경 회차가 보관(items-stale-held 와 같은 방법)
  const queued=await page.evaluate(async({key,baselineItem})=>{
    const original=storage.get;let finishRead;const readDone=new Promise(resolve=>{finishRead=resolve;});let capture=false;
    storage.get=function(k){const observe=capture&&k===key,work=original.apply(this,arguments);return observe?Promise.resolve(work).then(v=>{finishRead(v?.value??null);return v;}):work;};
    try{
      const doc=JSON.parse(localStorage.getItem('scout_tool_v1')),edited=JSON.parse(JSON.stringify(doc.players)),p=edited.find(p=>p.id==='vp01');p.memo='SYNTHETIC QUEUED A';
      const scout=document.getElementById('fScout').contentWindow;
      const receipt=scout.rosterOutbox().stage({players:edited,basePlayers:doc.players,changedIds:['vp01'],deletedIds:[]});
      capture=true;window.__heldQueued=PSItems.write(edited,{intent:receipt});capture=false;
      const preimage=await readDone;if(preimage!==baselineItem)throw Error('Queued job did not capture actual baseline');
      const other=JSON.parse(preimage);other.memo='SYNTHETIC OTHER WRITER B';
      return {changed:await storage.replaceIfValue(key,preimage,JSON.stringify(other)),receipt};
    }finally{capture=false;storage.get=original;}
  },{key:KEY,baselineItem:baseline.item});
  assert.equal(queued.changed,true);
  const first=await page.evaluate(async()=>{try{await PSItems.flush();return '';}catch(e){return e.psStage;}});
  assert.equal(first,'items_write_stale_job');
  for(let n=1;n<=2;n++)await page.evaluate(n=>PSSync.syncNow('items-receive-round-'+n),n);
  const kept=await poll(async()=>{const k=await archives();return k.length===1?k:false;},'stale row archived once');
  assert.equal(await team.evaluate(receipt=>rosterSaveRows([],{},receipt),queued.receipt),true);
  await poll(()=>page.evaluate(()=>PSSync.state().reason==='items_stale_review'),'sync state shows the hold');
  const heldScreen=await screen();proof.steps.push({step:'held',screen:heldScreen});
  // 2) 다른 코치가 서버에서 다른 선수(vp02)와 보류된 선수(vp01)의 번호를 바꾼다
  const conf=()=>team.evaluate(async()=>{const r=await itemsPI().readAll();return r?{nconf:Object.keys(r.confirmed).length,pending:r.pending,rows:r.rows}:null;});
  proof.steps.push({step:'held-read',read:await conf()});const callsAt=fx.calls.length,editAt=Date.now(),rounds=[];
  const until=await team.evaluate(()=>stAddDays(stYmd(),7));
  serverEdit(OTHER,p=>{p.num='77';p.status='injury';p.statusUntil=until;});
  serverEdit(KEY,p=>{p.num='88';});
  for(let n=3;n<=5;n++){const t=Date.now(),r=await page.evaluate(n=>Promise.resolve(PSSync.syncNow('items-receive-round-'+n)).then(v=>String(v),e=>'ERR '+(e&&(e.psStage||e.message))),n);rounds.push({n,ms:Date.now()-t,r,read:await conf()});}
  const got=await poll(async()=>{const s=await screen();return s.vp02&&s.vp02.num==='77'?s:false;},'the other player change reaches the roster screen while a hold exists',20000)
    .catch(async e=>{const s=await screen(),st=await page.evaluate(async()=>({state:PSSync.state(),row:(await storage.get('sq:vp02'))?.value}));st.diag=await team.evaluate(async()=>{const r=await itemsPI().readAll();return {rows:r&&r.rows,pending:r&&r.pending,held:r&&r.held,conf02:r&&r.confirmed['sq:vp02'],nconf:r&&Object.keys(r.confirmed).length,p02:r&&r.players.find(p=>p.id==='vp02')?.num,ready:typeof scoutDataLoaded==='undefined'?null:scoutDataLoaded,boot:scoutBootPending,mig:typeof scMainMigrationPending==='undefined'?null:scMainMigrationPending,applied:await itemsApply('probe').catch(e=>String(e)),now:(data.players.find(p=>p.id==='vp02')||{}).num};});st.rounds=rounds;st.held=proof.steps.find(x=>x.step==='held-read');st.calls=fx.calls.slice(callsAt).map(c=>(c.t-editAt)+' '+c.m+' '+c.p.split('/').pop()+' '+(c.q||'').slice(0,70));st.sync=await page.evaluate(()=>(PSSync.diagLog?PSSync.diagLog():[]).slice(-12));st.srv=fx.db.get(WT+'|'+OTHER).cupd;st.logs=logs.slice(-12);save('receive-failure.json',{screen:s,st});throw Error(e.message+' '+JSON.stringify({screen:s,st}));});
  proof.steps.push({step:'received',screen:got});save('received.json',got);
  assert.equal(got.vp02.num,'77','보류 중에도 다른 선수의 변경은 화면에 올라온다');
  const availability=frame=>frame.evaluate(()=>{
    const p=data.players.find(x=>x.id==='vp02');
    return [avResolve(p,stYmd()).s,p.statusUntil||''];
  });
  assert.deepEqual(await availability(team),['injury',until]);
  assert.equal(got.vp01.num,heldScreen.vp01.num,'보류된 선수는 서버 값(88)으로 자동 교체하지 않는다');assert.notEqual(got.vp01.num,'88');
  assert.equal(got.vp01.memo,'SYNTHETIC QUEUED A','보류된 선수는 이 기기가 입력한 내용(기기 묶음)을 그대로 보인다');
  const after=await page.evaluate(()=>({state:PSSync.state()}));
  assert.equal(after.state.reason,'items_stale_review','동기화 상태는 여전히 보류(«저장됨» 아님)');
  assert.equal((await archives()).length,1,'보관이 늘지 않는다');
  assert.equal((await archives())[0].raw,kept[0].raw,'보관 원문 그대로');
  assert.equal(JSON.parse(fx.db.get(WT+'|'+OTHER).v).num,'77','서버의 다른 코치 변경을 되덮지 않는다');
  assert.equal(JSON.parse(fx.db.get(WT+'|'+KEY).v).num,'88','보류된 선수의 서버 값도 건드리지 않는다');
  // 3) 새로고침 뒤에도 같은 모습
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.PSSync?.dataUnlocked()&&window.PSItems?.active());
  await page.locator('[data-team-hub="1"]:visible').click();
  await page.locator('[data-team-key="players"][data-tn-grp="squad"]:visible').click();
  team=await (await page.waitForSelector('#fScout')).contentFrame();
  await team.waitForFunction(()=>typeof scoutBootPending!=='undefined'&&!scoutBootPending);
  await page.evaluate(()=>PSSync.syncNow('items-receive-after-reload'));
  const re=await poll(async()=>{const s=await screen();return s.vp02&&s.vp02.num==='77'?s:false;},'still shown after reload');
  proof.steps.push({step:'reload',screen:re});assert.notEqual(re.vp01.num,'88','새로고침 뒤에도 보류된 선수는 서버 값으로 바뀌지 않는다');
  assert.equal((await archives()).length,1);
  await page.screenshot({path:path.join(OUT,engine+'-items-stale-receive.png'),animations:'disabled'});
  // A restart replays a single outbox containing both the held row and an independent edit.
  // The old row must never turn an unrelated player's number into another review.
  const mixed=await team.evaluate(()=>{
    const box=rosterOutbox(),base=rosterSnapshot(data.players),players=rosterSnapshot(base);
    players.find(p=>p.id==='vp03').num='93';
    box.stage({players,basePlayers:base,changedIds:['vp03'],deletedIds:[]});
    const ids=box.read().rows.map(r=>r.id).sort();
    data.players=box.overlay(data.players);
    return {ids,resumed:rosterResumeRows(true)};
  });
  assert.deepEqual(mixed,{ids:['vp01','vp03'],resumed:true});
  const writeStage=await team.evaluate(()=>teamSaves.ready(false).then(()=>'ready',e=>e.psStage||'failed'));
  for(let i=0;i<3;i++)await page.evaluate(()=>PSSync.syncNow('mixed-roster-replay'));
  const remaining=await team.evaluate(()=>rosterOutbox().read().rows.map(r=>r.id));
  const received=JSON.parse(fx.db.get(WT+'|sq:vp03').v).num;
  proof.steps.push({step:'mixed-replay',writeStage,remaining,received,archives:(await archives()).length});
  assert.equal(received,'93','an independent edit must reach the team even during a held replay');
  assert.equal(writeStage,'ready');
  assert.deepEqual(remaining,['vp01'],'only the original held sources stay pending');
  assert.deepEqual(await archives(),kept,'no new hold for the other player and no change to the original');
  assert.equal(JSON.parse(fx.db.get(WT+'|'+KEY).v).num,'88');
  assert.equal(JSON.parse(fx.db.get(WT+'|'+OTHER).v).num,'77');
  assert.equal((await screen()).vp01.memo,'SYNTHETIC QUEUED A');
  // Read from an independent, read-only staff account with no device cache.
  const peer=await openApp(fx,'itemsReceive',{browsers,secondCoach:true});
  assert.deepEqual(await peer.page.evaluate(()=>[PSSync.session().uid,PSPerms.role(),PSPerms.canEdit('team')]),[COACH,'staff',false]);
  await peer.page.locator('[data-team-hub="1"]:visible').click();
  await peer.page.locator('[data-team-key="players"][data-tn-grp="squad"]:visible').click();
  const roster=await (await peer.page.waitForSelector('#fScout')).contentFrame();
  await roster.waitForFunction(()=>typeof scoutBootPending!=='undefined'&&!scoutBootPending);
  await roster.getByRole('button',{name:'명단',exact:true}).click();
  const numbers=roster.locator('#pwTeam .pw-table .pw-avatar:visible');
  await numbers.filter({hasText:/^93$/}).waitFor({timeout:15000});
  const visible=await roster.evaluate(()=>['vp01','vp02','vp03'].map(id=>{
    const player=data.players.find(p=>p.id===id);
    const field=Array.from(document.querySelectorAll('#pwTeam .pw-table .pw-person')).find(el=>el.getClientRects().length&&el.querySelector('strong')?.textContent===player.name);
    return {num:field.querySelector('.pw-avatar').innerText.trim(),memo:player.memo||''};
  }));
  proof.steps.push({step:'other-coach',visible});
  assert.deepEqual(visible,[{num:'88',memo:''},{num:'77',memo:''},{num:'93',memo:''}]);
  assert.deepEqual(await availability(roster),['injury',until]);
  // An open player form used to keep pointing at the old player after a sync.
  await team.evaluate(()=>openPlayer('vp02'));
  await roster.evaluate(()=>openPlayer('vp02'));
  serverEdit(OTHER,p=>{p.status='ok';delete p.statusUntil;p.profile={...p.profile,strengths:'Synthetic pass'};});
  for(const client of [page,peer.page])await client.evaluate(()=>PSSync.syncNow('synthetic-player-return'));
  for(const frame of [team,roster])await frame.waitForFunction(()=>{
    const p=data.players.find(x=>x.id==='vp02');
    return plStatusOf(p)==='ok'&&!p.statusUntil&&avResolve(p,stYmd()).s!=='injury';
  },null,{timeout:15000});
  assert.deepEqual(await availability(team),await availability(roster));
  for(const frame of [team,roster]){
    assert.equal(await frame.evaluate(()=>player('vp02').profile.strengths),'Synthetic pass');
    assert.equal(await frame.locator('#plStrengths').inputValue(),'Synthetic pass','open profile follows the confirmed player');
  }
  // A second edit from the rebound form must write the current row and reach
  // another coach without re-opening, importing, or reloading either form.
  const field=team.locator('#plStrengths');
  await field.fill('Synthetic press');
  assert.equal(await team.evaluate(()=>player('vp02').profile.strengths),'Synthetic press');
  await field.blur();
  await poll(async()=>{
    await page.evaluate(()=>PSSync.syncNow('profile-form-write'));
    return JSON.parse(fx.db.get(WT+'|'+OTHER).v).profile?.strengths==='Synthetic press';
  },'the profile form writes a team row despite an unrelated hold',15000);
  await peer.page.evaluate(()=>PSSync.syncNow('profile-form-receive'));
  await roster.waitForFunction(()=>document.querySelector('#plStrengths').value==='Synthetic press',null,{timeout:15000});
  assert.equal(await roster.evaluate(()=>player('vp02').num),'77');
  for(const frame of [team,roster])await frame.evaluate(()=>closePlayer());
  assert.equal((await screen()).vp01.memo,'SYNTHETIC QUEUED A');
  await numbers.filter({hasText:/^93$/}).scrollIntoViewIfNeeded();
  await peer.page.screenshot({path:path.join(OUT,engine+'-other-coach.png'),animations:'disabled'});
  assert.deepEqual(peer.logs.filter(x=>x.type==='pageerror'),[]);
  assert.deepEqual(await archives(),kept);
  // One held player's keystrokes must not delay another player's first confirmed update.
  const typed='Progressive pass';
  await team.evaluate(()=>openPlayer('vp01'));
  await field.pressSequentially(typed);
  await field.blur();
  await team.evaluate(()=>{closePlayer();openPlayer('vp02');});
  serverEdit(OTHER,p=>{p.profile.strengths='New team value';});
  await page.evaluate(()=>PSSync.syncNow('held-typing-receive'));
  await team.waitForFunction(()=>document.querySelector('#plStrengths').value==='New team value',null,{timeout:5000});
  assert.equal(await team.evaluate(()=>player('vp01').profile.strengths),typed);
  const batch=await archives();
  const originals=batch.filter(r=>r.key!==kept[0].key).map(r=>{
    const payload=JSON.parse(JSON.parse(r.raw).localRaw);
    return JSON.parse(payload.authored.vp01).profile.strengths;
  });
  assert.deepEqual(originals.sort(),Array.from(typed,(_,i)=>typed.slice(0,i+1)),'every input is archived in the first round');
  assert.equal(batch.find(r=>r.key===kept[0].key)?.raw,kept[0].raw);
  await page.evaluate(()=>PSAutosaveRecovery.open());
  const dialog=page.locator('#psAutosaveRecoveryDialog'),release=dialog.locator('[data-psar-action="resolve-all-items"]');
  await dialog.locator('details summary').click();
  assert.equal(await dialog.locator('details textarea').inputValue(),typed,'the preview is the final text');
  const restore=dialog.locator('[data-psar-action="restore-note"]');
  assert.equal(await restore.isVisible(),false,'release remains separate from sending a note');
  await release.click();
  await release.waitFor({state:'detached',timeout:5000});
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  for(let i=0;i<2;i++)await page.evaluate(()=>PSSync.syncNow('held-typing-recheck'));
  assert.notEqual(await page.evaluate(()=>PSSync.state().reason),'items_stale_review');
  assert.equal(await team.evaluate(()=>rosterOutbox().pending()),false);
  assert.deepEqual(await archives(),batch,'no new holds and all original bytes remain after release');
  assert.equal(JSON.parse(fx.db.get(WT+'|'+KEY).v).profile?.strengths||'','','release alone never posts the note');
  await page.evaluate(()=>PSAutosaveRecovery.open());
  await dialog.locator('details summary').click();
  await roster.evaluate(()=>openPlayer('vp01'));
  await restore.click();
  await dialog.getByText('팀에 이 글이 저장된 것을 확인했습니다.').waitFor({timeout:12000});
  const recovered=JSON.parse(fx.db.get(WT+'|'+KEY).v);
  assert.equal(recovered.profile.strengths,typed);
  assert.equal(recovered.num,'88','the other coach’s change must survive note recovery');
  await peer.page.evaluate(()=>PSSync.syncNow('confirmed-note-receive'));
  await roster.waitForFunction(text=>document.querySelector('#plStrengths').value===text,typed,{timeout:9000});
  await page.evaluate(()=>PSAutosaveRecovery.open());
  await dialog.locator('details summary').click();
  serverEdit(KEY,p=>{p.profile.strengths='Newer coach edit';});
  await restore.click();
  await dialog.getByText('팀에 다른 글이 있어 그대로 두었습니다.',{exact:false}).waitFor({timeout:9000});
  assert.equal(JSON.parse(fx.db.get(WT+'|'+KEY).v).profile.strengths,'Newer coach edit');
  assert.deepEqual(await archives(),batch,'recovery also keeps all originals');
  assert.deepEqual(peer.logs.filter(x=>x.type==='pageerror'),[]);
  assert.deepEqual(logs.filter(x=>x.type==='pageerror'),[]);
  proof.passed=true;save('results.json',proof);console.log(JSON.stringify({passed:true,engine,output:OUT}));
}catch(error){
  proof.error={name:error.name,message:error.message,stack:error.stack};save('results.json',proof);console.error(error);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close?.();
}
