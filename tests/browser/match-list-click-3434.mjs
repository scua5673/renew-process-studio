/* 3.434 — 경기 목록 줄을 누르는 사이(mousedown ↔ mouseup)에 목록이 다시 그려지면 누름이 사라졌다.
   renderMatchList 가 그릴 때마다 innerHTML 을 통째로 바꿔 끼워, 뗀 순간의 click 이 누른 단추가 아니라
   공통 조상에 떨어졌다(3.351 · 3.352 · 3.416 과 같은 뿌리). PR #1103 의 웹킷 CI
   `match-mirror-quota-recovery` 가 «.match-shell.in-one 이 안 보임»으로 두 번 연속 떨어진 자리.
   같은 글이면 목록을 그대로 두고, 글이 바뀌면 예전처럼 다시 그린다. 합성 팀 fixture 에서만 돈다. */
import assert from 'node:assert/strict';
import {startFixture,openApp,WT,A,ready} from '../fixtures/team-app.mjs';
const KEY='cs_team_matches_v1',MID='mt_qa_list_click',MID2='mt_qa_list_other';
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const fx=await startFixture(),browsers={};
const base={competition:'가상 목록 리그',date:'',time:'15:00',venue:'가상 구장',homeAway:'home',kind:'official',squad:{start:[],res:[]},createdAt:1700000000000,updatedAt:1700000000000};
fx.db.set(WT+'|'+KEY,{workspace_id:WT,k:KEY,v:JSON.stringify({version:1,matches:[{...base,id:MID,opponent:'가상 누름 FC'},{...base,id:MID2,opponent:'가상 다른 FC'}]}),cupd:1000,updated_by:A});
let stage='boot';
try{
  const {page,logs}=await openApp(fx,size,{browsers});
  await ready(page);
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator('#teamNav [data-team-key="match"]:visible, #teamBottom [data-tb="match"]:visible').first().click();
  await page.waitForFunction(()=>{const f=document.getElementById('fScout');return f&&f.__psTeamViewTarget==='match'&&!f.__psTeamViewPending&&!f.__psTeamViewLag;});
  const scout=await (await page.waitForSelector('#fScout')).contentFrame();
  await scout.waitForFunction(()=>!scoutBootPending&&scoutDataLoaded);
  await scout.waitForFunction(ids=>!matchDocPending()&&matchCanEdit()&&ids.every(id=>matchLoad().matches.some(m=>m.id===id)),[MID,MID2]);
  const hit=scout.locator('.mr-hit[data-mid="'+MID+'"]');
  await hit.waitFor({state:'visible'});
  // Let the match-open round (setView → syncMatchFromCloud) settle first.
  await scout.waitForFunction(()=>!matchSyncing,null,{timeout:30000});
  await page.waitForTimeout(500);

  stage='same-render';
  const same=await scout.evaluate(()=>{const a=document.querySelector('.mr-hit'),f=document.getElementById('matchList').firstChild;renderMatchList();return {node:a===document.querySelector('.mr-hit'),first:f===document.getElementById('matchList').firstChild};});
  assert.deepEqual(same,{node:true,first:true},'an unchanged list keeps its nodes');

  stage='click-during-render';
  const box=await hit.boundingBox();
  assert.ok(box,'the row is on screen');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await scout.evaluate(()=>renderMatchList());
  await page.mouse.up();
  await scout.waitForFunction(mid=>matchNav==='one'&&matchCurrent===mid&&document.querySelector('.match-shell.in-one'),MID,{timeout:5000})
    .catch(async()=>{throw new Error('a re-render between press and release lost the click '+JSON.stringify(await scout.evaluate(()=>({nav:matchNav,cur:matchCurrent}))));});

  stage='changed-render';
  await scout.evaluate(()=>matchBackToList());
  await scout.locator('.mr-hit[data-mid="'+MID2+'"]').waitFor({state:'visible'});
  const changed=await scout.evaluate(()=>{const ids=()=>[...document.querySelectorAll('#matchList .mr-hit')].map(b=>b.dataset.mid).sort(),all=ids(),f=document.getElementById('matchList').firstChild;matchListQ='가상 다른';renderMatchList();
    const r={replaced:f!==document.getElementById('matchList').firstChild,ids:[...document.querySelectorAll('#matchList .mr-hit')].map(b=>b.dataset.mid)};
    matchListQ='';renderMatchList();r.all=all;r.back=ids();return r;});
  assert.equal(changed.replaced,true,'a changed list is drawn again');
  assert.deepEqual(changed.ids,[MID2],'the filtered list shows only the matching row');
  assert.ok(changed.all.includes(MID)&&changed.all.includes(MID2),'both synthetic rows were listed');
  assert.deepEqual(changed.back,changed.all,'clearing the filter draws every row again');

  stage='done';
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'),[],'no page errors');
  console.log(JSON.stringify({engine,test:'match-list-click-3434',size,passed:true}));
}catch(e){console.error('[match-list-click-3434] '+stage);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
