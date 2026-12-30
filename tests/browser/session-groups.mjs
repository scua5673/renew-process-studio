import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SIZES,SHOTS} from '../fixtures/team-app.mjs';
// Synthetic team only. Search, group allocation, transfers, persistence and scope isolation.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture({playerCount:12}),browsers={};
for(const s of Object.values(SIZES))s.engine=engine;
const NAME='다시 고칠 훈련 3395',SRC='src3395',SP='sp3395',results=[];
try{for(const size of ['desktop','ipad']){
  const {page,logs}=await openApp(fx,size,{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="design"]').click());
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&typeof boardPrivateCurrent==='function'&&boardPrivateCurrent(window._boardPrivateOwner),null,{timeout:30000});
  await page.waitForTimeout(600);
  // 가져올 카드(훈련 둘) · 세트피스 카드
  await f.evaluate(async([SRC,SP])=>{const lib=((await boardStore.get('cs_drill_lib_v1'))||[]).filter(d=>d.libId!==SRC&&d.libId!==SP);
    const sn=n=>({players:[{id:'p'+n,team:'red',num:String(n),x:300+n*40,y:300}],equipment:[],drawings:[],ball:{x:500,y:300},pitchTheme:'train'});
    lib.push({libId:SRC,name:'가져올 카드',type:'train',folder:'훈련/기본기',savedAt:Date.now()-9000,snap:sn(1),trainings:[{name:'3팀 론도',type:'train',snap:sn(1)},{name:'빌드업 연습',type:'train',snap:sn(2)}]});
    lib.push({libId:SP,name:'코너킥 약속',type:'setpiece',savedAt:Date.now()-8000,snap:sn(3)});
    await libWrite(lib);},[SRC,SP]);
  const tabs=()=>f.evaluate(()=>[...document.querySelectorAll('#trainingStrip .tr-tab')].map(b=>b.firstChild&&b.firstChild.textContent));
  const libBtn=()=>f.evaluate(()=>{const b=document.querySelector('#trainingStrip .tr-lib');if(!b)return {n:0};
    const before=b.getBoundingClientRect(),inView=before.width>0&&before.left>=0&&before.right<=innerWidth+.5&&before.top>=0&&before.bottom<=innerHeight+.5;
    b.scrollIntoView({block:'nearest',inline:'nearest'});const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {n:document.querySelectorAll('#trainingStrip .tr-lib').length,text:b.textContent.trim(),w:Math.round(r.width),h:Math.round(r.height),inView,reach:!!hit&&(hit===b||b.contains(hit))};});
  const openLib=async(id,ro)=>{await f.evaluate(([id,ro])=>openLibDrawEditor(id,ro),[id,ro]);await f.locator('body.editing #editorModal.on').waitFor();await page.waitForTimeout(500);};
  const close=async()=>{await f.evaluate(()=>closeEditor(false));await f.waitForFunction(()=>!document.body.classList.contains('editing'));await page.waitForTimeout(400);};
  const row={size,engine};

  if(size==='phone'){
    // ⑥ 폰 — 보관함 훈련은 보기 전용으로 열리고 단추가 없다
    await openLib(SRC,false);
    assert.equal(await f.evaluate(()=>editorReadOnly),true,'phone opens the stored training read-only');
    row.phone=await libBtn();assert.equal(row.phone.n,0,'no import button on a read-only phone editor');
    await page.screenshot({path:path.join(SHOTS,'session-groups-'+engine+'-phone.png')});
    await close();
  }else{
    if(size==='ipad')await page.setViewportSize({width:768,height:1024});
    // ① 새 훈련(마법사) — 예전 그대로 단추가 있다
    await f.locator('#dfNew').waitFor({state:'visible'});await f.locator('#dfNew').click();
    await f.locator('#vCreateChooser .vcc-item').filter({hasText:'훈련 설계'}).click();await f.locator('body.editing #editorModal.on').waitFor();
    row.wizard=await libBtn();assert.equal(row.wizard.n,1,'wizard keeps the import button '+JSON.stringify(row.wizard));
    // 마법사에서 불러오기 — 탭 줄이 바로 늘어난다(예전엔 _activateTraining 만이라 탭 줄이 «훈련 1» 그대로였다)
    await f.locator('#trainingStrip .tr-lib').click();await f.locator('#twImportOverlay').waitFor({state:'visible'});
    const search=f.locator('#twImportOverlay input');
    await search.fill('없는제목');assert.equal(await f.locator('#twImportOverlay button b:visible').count(),0);
    await search.fill('빌드 업');assert.ok((await f.locator('#twImportOverlay button b:visible').allTextContents()).includes('가져올 카드'));
    assert.equal(await f.locator('#twImportOverlay button.btn',{hasText:'가져올 카드'}).locator('small').last().textContent(),'훈련 2개 · 폴더: 훈련/기본기','the import list shows the full source folder path');
    await f.locator('#twImportOverlay button.btn',{hasText:'가져올 카드'}).click();await f.locator('#twImportOverlay').waitFor({state:'detached'});
    row.wizardTabs=await tabs();assert.deepEqual(row.wizardTabs.slice(1),['3팀 론도','빌드업 연습'],'wizard import redraws the tab strip '+JSON.stringify(row.wizardTabs));
    assert.equal(await f.evaluate(()=>[editorTrainIdx,document.querySelector('#trainingStrip .tr-tab.on')?.firstChild?.textContent].join()),'2,빌드업 연습','the copied training is the open tab');
    const openGroups=async()=>{
      await f.locator('.tr-groups').click();
      await f.locator('.ps-groups [data-apply]:enabled').waitFor({timeout:4000});
    };
    await f.evaluate(()=>{
      switchTraining(1);
    });
    await openGroups();
    const nums=f.locator('.ps-groups input[type=number]'),sizes=()=>f.locator('.pg-grid section').evaluateAll(xs=>xs.map(x=>x.querySelectorAll('[data-player]').length));
    await nums.first().fill('3');await f.locator('[data-auto]').click();
    await f.locator('[data-apply]:enabled').waitFor();assert.deepEqual(await sizes(),[4,4,4,0]);
    const a=f.locator('.pg-grid section').nth(0).locator('[data-player]').first(),b=f.locator('.pg-grid section').nth(1).locator('[data-player]').first();
    const before=await a.textContent();
    await a.click();await b.click();assert.equal(await b.textContent(),before);
    if(size==='desktop'){await b.dragTo(a);assert.equal(await a.textContent(),before)}
    await f.locator('.pg-head select').nth(1).selectOption('4');
    const day=await f.locator('.ps-groups input[type=date]').inputValue();
    await f.locator('[data-apply]').click();
    await f.evaluate(()=>switchTraining(2));await openGroups();await f.locator('[data-prev]').click();
    await f.locator('[data-apply]:enabled').waitFor();assert.deepEqual(await sizes(),[4,4,4,0]);
    await f.evaluate(()=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){
      const value=get.call(this,k);if(k!=='scout_tool_v1')return value;
      const raw=JSON.parse(value);raw.players.slice(0,2).forEach(p=>p.status='injury');return JSON.stringify(raw)
    }});
    await f.locator('[data-keep]').click();await f.locator('[data-apply]:enabled').waitFor();assert.deepEqual(await sizes(),[4,3,3,0]);
    await nums.last().fill('3');await f.locator('[data-apply]:enabled').waitFor();assert.deepEqual(await sizes(),[3,3,3,1]);
    await f.locator('[data-apply]').click();
    // ② 저장 → 보관함 «편집»으로 다시 열기
    await f.locator('#epNameTop').fill(NAME+' '+size);
    await f.locator('#editorDone').click();await f.waitForFunction(()=>!document.body.classList.contains('editing'));
    await f.waitForFunction(async n=>(await libGet()).some(d=>d.name===n),NAME+' '+size);
    const id=await f.evaluate(async n=>(await libGet()).find(d=>d.name===n).libId,NAME+' '+size);
    await openLib(id,false);
    await f.evaluate(()=>switchTraining(2));await openGroups();assert.deepEqual(await sizes(),[3,3,3,1]);
    assert.equal(await f.locator('.pg-head select').nth(1).inputValue(),'4');
    assert.equal(await f.locator('.ps-groups input[type=date]').inputValue(),day);
    assert.equal(await f.evaluate(()=>editorTrainings[1].draft.sessionGroups.groups.flat().length),12);
    assert.equal(await f.evaluate(()=>JSON.stringify(editorDraft.sessionGroups).includes('가상')),false);
    await f.locator('.ps-groups [data-close]').click();
    await f.evaluate(()=>{window.testPlan=editorDraft.sessionGroups;editorDraft.sessionGroups={...testPlan,scope:'other-team'}});
    await openGroups();assert.deepEqual(await sizes(),[5,5,0]);
    await f.locator('.ps-groups [data-close]').click();
    await f.evaluate(()=>{editorDraft.sessionGroups=testPlan});
    await f.evaluate(()=>switchTraining(0));

    assert.equal(await f.evaluate(()=>[editorReadOnly,__trainingWizardActive,editorLibId].join()),'false,false,'+id,'opened as an edit of the stored card, not the wizard');
    row.edit=await libBtn();
    assert.deepEqual([row.edit.n,row.edit.text,row.edit.reach],[1,'보관함에서 불러오기',true],'edit mode shows a reachable import button '+JSON.stringify(row.edit));
    assert.ok(row.edit.h>=28,'button height '+row.edit.h);
    const tabs0=await tabs();assert.equal(tabs0.length,3,'saved with the wizard import');
    await page.screenshot({path:path.join(SHOTS,'session-groups-'+engine+'-'+size+'-edit.png')});
    // ③ 목록 — 고치는 중인 카드 자신은 없다 · 다른 카드를 고르면 훈련이 복사된다
    await f.locator('#trainingStrip .tr-lib').click();await f.locator('#twImportOverlay').waitFor({state:'visible'});
    row.list=await f.evaluate(()=>[...document.querySelectorAll('#twImportOverlay button.btn b')].map(b=>b.textContent));
    assert.ok(row.list.includes('가져올 카드'),'other stored trainings are listed '+JSON.stringify(row.list));
    assert.equal(await f.locator('#twImportOverlay button.btn',{hasText:'가져올 카드'}).locator('small').last().textContent(),'훈련 2개 · 폴더: 훈련/기본기','the source folder stays visible when editing a stored training');
    assert.ok(!row.list.some(n=>n.startsWith(NAME)&&n.endsWith(size)),'the card being edited is not listed '+JSON.stringify(row.list));
    assert.ok(!row.list.includes('코너킥 약속'),'set pieces are not listed');
    await page.screenshot({path:path.join(SHOTS,'session-groups-'+engine+'-'+size+'-list.png')});
    await f.locator('#twImportOverlay button.btn',{hasText:'가져올 카드'}).click();await f.locator('#twImportOverlay').waitFor({state:'detached'});
    row.tabs=await tabs();
    assert.deepEqual(row.tabs.slice(3),['3팀 론도','빌드업 연습'],'two trainings copied after the existing three '+JSON.stringify(row.tabs));
    assert.equal(await f.evaluate(()=>editorTrainIdx),4,'the last copied training is open');
    assert.equal((await libBtn()).n,1,'the button stays after the import');
    // ④ 저장 — 이 카드는 훈련 셋, 가져온 카드는 그대로
    await f.locator('#editorDone').click();await f.waitForFunction(()=>!document.body.classList.contains('editing'));
    row.saved=await f.evaluate(async([id,SRC])=>{for(let i=0;i<30;i++){const l=await libGet(),d=l.find(x=>x.libId===id),s=l.find(x=>x.libId===SRC);
      if(d&&Array.isArray(d.trainings)&&d.trainings.length===5)return {mine:d.trainings.map(t=>t.name),src:s.trainings.map(t=>t.name)};await new Promise(r=>setTimeout(r,250));}return null;},[id,SRC]);
    assert.ok(row.saved,'saved with five trainings');
    assert.deepEqual(row.saved.mine.slice(1),['3팀 론도','빌드업 연습','3팀 론도','빌드업 연습']);assert.deepEqual(row.saved.src,['3팀 론도','빌드업 연습'],'the source card is unchanged');
    // ⑤ 보기 전용 · 세트피스 — 단추 없음
    await openLib(id,true);row.view=await libBtn();assert.equal(row.view.n,0,'view-only has no import button');await close();
    await openLib(SP,false);
    assert.equal(await f.evaluate(()=>editorDraft&&editorDraft.type),'setpiece');
    row.setpiece=await libBtn();assert.equal(row.setpiece.n,0,'set piece editor has no import button');await close();
  }
  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],JSON.stringify(errs));
  results.push(row);
  await page.context().close().catch(()=>{});
}
console.log(JSON.stringify({engine,passed:true,results}));
}finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
