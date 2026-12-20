/* 3.430 — 훈련 함께 고치기(제보 8ed2660f · 목업 A안 «폴더째 함께 고치기»).
   합성 서버에 다른 코치(B)가 만든 훈련을 «12월 훈련»(공유 + 코치도 고치기) 폴더에 둔다. 이 계정(A · 임원)이:
   ① 보관함 줄에 «함께 고침» · 고치기 문은 열림(canEditItem(d,1)) · 삭제/이름 문은 닫힘(canEditItem(d)) · ⋯ 메뉴에 «편집»은 있고 «제목 변경»은 없음
   ② 편집기 머리 «함께 고치는 훈련» ③ 여는 사이 B 가 서버에서 둘째 블록을 고침 → 동기화 → 노란 띠(이름 · 바뀐 블록) · 화면 안 · 단추 40px
   ④ 나는 셋째 블록을 고침 → «합쳐서 저장» → 기기 사본 = 둘 다(10 · 20 · 25) · 만든 사람 B 그대로 · 마지막 수정 A · tid
   ⑤ 동기화 → 서버 줄 owner_id B · private false · 같은 내용 ⑥ 줄에 «마지막 수정» ⑦ 스위치 없는 공유 폴더 · 작전판은 고치기 문이 닫힘 ⑧ 폴더 메뉴 «코치도 고치기 끄기»
   PS_SIZE desktop(1280) · ipad(768) · phone(375 — 작전판 보기 전용: ① ⑦ 과 줄 넘침만). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {startFixture,openApp,SIZES,WT,A} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||'desktop',out=process.env.PS_TEST_OUTPUT||'/tmp/ps-train-coedit-3430';
fs.mkdirSync(out,{recursive:true});
const VP={desktop:{viewport:{width:1280,height:860},deviceScaleFactor:1},ipad:{viewport:{width:768,height:1024},deviceScaleFactor:1,hasTouch:true},phone:{...SIZES.phone.ctx}}[size];
assert.ok(VP,'PS_SIZE desktop · ipad · phone');
SIZES.ce={engine,ctx:VP};
const B='22222222-2222-4222-8222-222222222222',T0=Date.now()-3600e3;
const blk=(name,min,x)=>({type:'train',name,overview:'공을 돌린다.\n압박을 피해 전진한다. <훈련>',minutes:min,sets:1,snap:{players:[{id:1,team:'blue',num:x,x:300+x*10,y:300}],equipment:[],drawings:[]},thumb:''});
const item=(id,name,folder,type,trs)=>({libId:id,type,name,folder,createdBy:B,createdByName:'감독',savedAt:T0,editedAt:T0,tags:[],
  ...(type==='train'?{trainings:trs,snap:trs[0].snap,thumb:'',minutes:trs.reduce((a,t)=>a+t.minutes,0)}:{snap:{players:[],equipment:[],drawings:[]},thumb:''})});
const fx=await startFixture();
const put=(k,v)=>fx.db.set(WT+'|'+k,{workspace_id:WT,k,v:JSON.stringify(v),cupd:1000,updated_by:B});
put('cs_vault_folder_meta_v1',{'12월 훈련':{shared:true,coEdit:true,by:B},'세트피스':{shared:true,by:B}});
put('cs_vault_folders_v1',['12월 훈련','세트피스']);
const row=it=>fx.lib.set(WT+'|'+it.libId,{workspace_id:WT,lib_id:it.libId,type:it.type,name:it.name,folder:it.folder,tags:[],pin:false,item:it,saved_at:it.savedAt,deleted_at:null,owner_id:B,private:false,updated_at:new Date(T0).toISOString()});
const animated=blk('웜업',10,1);
animated.frames=[0,1].map(i=>({snap:{...animated.snap,players:[{...animated.snap.players[0],x:310+i*180}]},dur:4}));
animated.animOn=false;
row(item('co1','12월 1주 훈련','12월 훈련','train',[animated,blk('론도 4대2',15,2),{...blk('게임',20,3),overview:''}]));
row(item('co2','코너킥 훈련','세트피스','train',[blk('코너',10,4)]));
row(item('co3','12월 작전판','12월 훈련','board'));
const browsers={};
/* 1.532 «팀 공유» 폴더로 모으기는 새 기기에서 한 번 — 폴더 정보가 오기 전에 돌면 시험 자료를 옮긴다(실사용 기기는 이미 표시가 있다) */
const {page}=await openApp(fx,'ce',{browsers,init:{fn:()=>{try{localStorage.setItem('cs_vault_share_mig_v1','1');}catch(e){}},arg:null}});
let step='boot';
try{
  await page.waitForFunction(()=>{const w=document.getElementById('fBoard')?.contentWindow;return window.PSSync&&PSSync.dataUnlocked()&&!document.body.classList.contains('ps-booting')&&w&&w.__boardReady===true&&w.__boardRestoreDone===true&&w._boardPrivateLoaded===true;},null,{timeout:60000});
  const f=await (await page.$('#fBoard')).contentFrame();
  step='pulled';
  await f.waitForFunction(async()=>{const l=(await libGet())||[];return ['co1','co2','co3'].every(id=>l.some(x=>x&&x.libId===id&&x._teamSource==='team'));},null,{timeout:40000,polling:500});
  await f.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')['12월 훈련'].coEdit===true;}catch(_){return false;}},null,{timeout:20000});
  const gates=()=>f.evaluate(async()=>{const l=(await libGet())||[],g=id=>l.find(x=>x.libId===id);return ['co1','co2','co3'].map(id=>[id,canEditItem(g(id)),canEditItem(g(id),1)]);});
  // ① · ⑦ 문
  step='gates';
  const gs=await gates();
  const phone=size==='phone';
  assert.deepEqual(gs,[['co1',false,!phone||gs[0][2]],['co2',false,false],['co3',false,false]],'함께 고치기 폴더의 훈련만 고치기 문이 열린다 '+JSON.stringify(gs));
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  await f.waitForFunction(()=>window.__csView==='session'&&document.getElementById('dfNew'),null,{timeout:20000});
  await f.evaluate(()=>{libFilter.folder='__all';renderDrillFiles();});
  await f.waitForFunction(()=>[...document.querySelectorAll('#drillFiles .vcard')].filter(c=>/^co/.test(c.__libId||'')).length===3,null,{timeout:20000});
  const card=id=>f.evaluate(id=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.__libId===id);c.scrollIntoView({block:'center'});const r=c.getBoundingClientRect(),pl=c.querySelector('.pce-pill'),pr=pl&&pl.getBoundingClientRect();
    return {pill:!!pl&&pr.width>0&&pr.right<=r.right+1,mt:(c.querySelector('.vc-mt')||{}).textContent||'',edit:!!c.querySelector('.vc-act.edit'),l:Math.round(r.left),r:Math.round(r.right),w:innerWidth,doc:document.documentElement.scrollWidth};},id);
  const c1=await card('co1'),c2=await card('co2');
  assert.ok(c1.pill&&!c2.pill,'«함께 고침»은 스위치 켠 폴더의 훈련에만 '+JSON.stringify({c1,c2}));
  /* 768 폭 보관함 문서는 예전부터 19px 넘친다(3.425 기록 691 > 672) — 줄 자체와 «함께 고침»이 화면 안인지만 본다 */
  assert.ok(c1.r<=c1.w+1&&c1.pill,'줄이 화면 안 '+JSON.stringify(c1));
  await page.screenshot({path:out+'/card-'+size+'.png'});
  // 보기에서는 실제 입력 대신 텍스트를 읽고, 훈련을 바꿔도 내용이 갱신된다.
  step='read-view';
  await f.evaluate(()=>openLibDrawEditor('co1',true));
  await f.waitForSelector('#editorModal.ep-ro.on');
  assert.equal(await f.locator('#epName').isVisible(),false);
  assert.equal(await f.locator('#epName + .ep-view-text').textContent(),'웜업');
  assert.equal(await f.locator('#boardToolbar').isVisible(),false);
  assert.equal(await f.locator('#trainingStrip .trdup').count(),0);
  assert.equal(await f.locator('#cmd-tool-row').isVisible(),false);
  assert.equal(await f.locator('#ps-command-dock').isVisible(),false);
  assert.equal(await f.locator('#psPhoneBoardNotice').isVisible(),phone,'휴대폰에서만 읽기 전용 안내를 표시한다');
  assert.equal(await f.locator('#psPhoneBoardNotice [data-play]').isVisible(),false);
  assert.equal(await f.locator('#epSquadRow').isVisible(),false);
  assert.equal(await f.locator('#epFields textarea').first().isVisible(),false);
  assert.ok((await f.locator('#epFields .ep-view-text').allTextContents()).includes('공을 돌린다.\n압박을 피해 전진한다. <훈련>'));
  const beforeDrag=await f.evaluate(()=>JSON.stringify(state.players));
  const token=await f.evaluate(()=>{const p=state.players[0],pt=document.getElementById('board').createSVGPoint();pt.x=p.x;pt.y=p.y;const q=pt.matrixTransform(document.getElementById('board').getScreenCTM());return {x:q.x,y:q.y};});
  const frameBox=await page.locator('#fBoard').boundingBox();
  await page.mouse.move(frameBox.x+token.x,frameBox.y+token.y);
  await page.mouse.down();await page.mouse.move(frameBox.x+token.x+70,frameBox.y+token.y+40,{steps:5});await page.mouse.up();
  assert.equal(await f.evaluate(()=>JSON.stringify(state.players)),beforeDrag,'보기에서는 선수 드래그로 내용을 바꾸지 않는다');
  await f.locator('#epViewPlayback [data-play]').click();
  await f.waitForFunction(()=>animPlaying&&!!animPauseState);
  await f.locator('#epViewPlayback [data-play]').click();
  await f.waitForFunction(()=>window.__psAnimPause.held());
  await f.locator('#epViewPlayback [data-play]').click();
  await f.waitForFunction(()=>animPlaying);
  await f.locator('#epViewPlayback [data-stop]').click();
  await f.waitForFunction(()=>!animPlaying&&!window.__psAnimPause.held());
  await page.screenshot({path:out+'/read-play-'+size+'.png'});
  await f.evaluate(()=>switchTraining(1));
  assert.equal(await f.locator('#epViewPlayback').count(),0);

  assert.equal(await f.locator('#epName + .ep-view-text').textContent(),'론도 4대2');
  await page.screenshot({path:out+'/read-view-'+size+'.png'});
  await f.evaluate(()=>switchTraining(2));
  assert.equal(await f.locator('#epRoNoMemo').count(),1);
  await f.evaluate(()=>switchTraining(1));
  assert.equal(await f.locator('#epRoNoMemo').count(),0);
  await f.evaluate(()=>closeEditor(false));
  if(phone){console.log(JSON.stringify({ok:true,size,engine,gs,c1}));process.exit(0);}
  assert.ok(c1.edit&&!c2.edit,'줄의 «편집» 단추 '+JSON.stringify({c1,c2}));
  step='menu';
  await f.evaluate(()=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.__libId==='co1');c.querySelector('.vc-more').click();});
  await f.waitForSelector('#vMenu');
  const mn=await f.evaluate(()=>[...document.querySelectorAll('#vMenu button')].map(b=>b.textContent));
  assert.ok(mn.includes('편집')&&!mn.includes('제목 변경')&&!mn.some(t=>/공유 끄기|팀과 공유|^삭제|폴더 이동/.test(t)),'메뉴: 편집만 열린다 '+JSON.stringify(mn));
  await f.evaluate(()=>{try{closeVMenu();}catch(_){document.getElementById('vMenu')?.remove();}});
  // ② 편집기
  step='open';
  await f.evaluate(async()=>{const d=((await libGet())||[]).find(x=>x.libId==='co1');window.__psVaultOpenItem(d,false);});
  await f.waitForFunction(()=>document.body.classList.contains('editing')&&document.getElementById('modalTitle').textContent==='함께 고치는 훈련'&&editorTrainings&&editorTrainings.length===3,null,{timeout:20000});
  assert.equal(await f.locator('#epName').isVisible(),true);
  assert.equal(await f.locator('.ep-view-text').count(),0);
  // ③ 그 사이 B 가 서버에서 고친다
  step='their-edit';
  const r1=fx.lib.get(WT+'|co1'),now1=Date.now(),it1=JSON.parse(JSON.stringify(r1.item));
  it1.trainings[1].minutes=20;it1.trainings[1].snap.players[0].x=520;it1._editBy=B;it1._editByName='박코치';it1._editAt=now1;it1.editedAt=now1;it1.savedAt=now1;
  Object.assign(r1,{item:it1,saved_at:now1,updated_at:new Date().toISOString()});
  await page.evaluate(()=>PSSync.syncNow('coedit-their'));
  await f.waitForFunction(async()=>{const d=((await libGet())||[]).find(x=>x.libId==='co1');return d&&d._editBy&&d.trainings[1].minutes===20;},null,{timeout:30000,polling:400});
  await f.waitForSelector('#pceBand',{timeout:15000});
  const band=await f.evaluate(()=>{const b=document.getElementById('pceBand'),r=b.getBoundingClientRect();return {t:b.textContent,l:r.left,r:r.right,top:r.top,b:r.bottom,w:innerWidth,h:innerHeight,btn:[...b.querySelectorAll('button')].map(x=>{const q=x.getBoundingClientRect();return [x.textContent,Math.round(q.height)];})};});
  assert.ok(/연 뒤에 박코치이\(가\) 이 훈련을 고쳤습니다/.test(band.t)&&/론도 4대2/.test(band.t),'띠 글 '+band.t);
  assert.ok(band.l>=0&&band.r<=band.w&&band.top>=0&&band.b<=band.h,'띠가 화면 안 '+JSON.stringify(band));
  assert.deepEqual(band.btn.map(x=>x[0]),['바뀐 곳 보기','합쳐서 저장']);assert.ok(band.btn.every(x=>x[1]>=40),'단추 40px '+JSON.stringify(band.btn));
  await page.screenshot({path:out+'/band-'+size+'.png'});
  // ④ 나는 셋째 블록을 고치고 합쳐 저장
  step='mine';
  await f.evaluate(()=>{editorTrainings[2].draft.minutes=25;});
  const p=await f.evaluate(()=>{const e=document.querySelector('#pceBand [data-pce=save]'),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);return {x,y,ok:top===e||e.contains(top)};});
  assert.ok(p.ok,'«합쳐서 저장»이 가려져 있다');
  // A previous vault write can still own the queue when the editor closes.
  // Run the normal watch tick before the queued save gets to read the library.
  await f.evaluate(()=>{
    const wait=new Promise(resolve=>{window.__releaseCoEditQueue=resolve;});
    libTurn(()=>wait);
  });
  await f.locator('#pceBand [data-pce=save]').click();
  await f.waitForFunction(()=>!document.body.classList.contains('editing'),null,{timeout:20000});
  await f.evaluate(async()=>{
    PSCoEdit.watch();
    window.__releaseCoEditQueue();delete window.__releaseCoEditQueue;
    await libTurn(()=>{}); // wait for the actual queued libWrite to finish
  });
  await f.waitForFunction(async()=>{const d=((await libGet())||[]).find(x=>x.libId==='co1');return !!(d&&d._editBy===psMyUid());},null,{timeout:20000,polling:400});
  const loc=await f.evaluate(async()=>{const d=((await libGet())||[]).find(x=>x.libId==='co1');return {min:d.trainings.map(t=>t.minutes),names:d.trainings.map(t=>t.name),tid:d.trainings.every(t=>t.tid),by:d.createdBy,band:!!document.getElementById('pceBand')};});
  assert.deepEqual(loc,{min:[10,20,25],names:['웜업','론도 4대2','게임'],tid:true,by:B,band:false},'블록마다 합쳤다 '+JSON.stringify(loc));
  // ⑤ 서버
  step='server';
  await page.evaluate(()=>PSSync.syncNow('coedit-mine'));
  const t0=Date.now();let sr=null;
  while(Date.now()-t0<30000){const r=fx.lib.get(WT+'|co1');if(r&&r.item&&r.item._editBy===A){sr=r;break;}await page.waitForTimeout(400);}
  assert.ok(sr,'서버에 올라갔다');
  assert.deepEqual({o:sr.owner_id,p:sr.private,min:sr.item.trainings.map(t=>t.minutes),by:sr.item.createdBy},{o:B,p:false,min:[10,20,25],by:B},'주인 그대로 공개 줄');
  // ⑥ 줄의 마지막 수정
  step='last';
  await f.evaluate(()=>{libFilter.folder='__all';renderDrillFiles();});
  await f.waitForFunction(()=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.__libId==='co1');if(c&&/마지막 수정 나 · 방금/.test((c.querySelector('.vc-mt')||c).textContent||''))return true;try{renderDrillFiles();}catch(_){}return false;},null,{timeout:15000,polling:700});
  // ⑧ 폴더 메뉴
  step='folder-menu';
  const fm=await f.evaluate(()=>{const got=[];PSCoEdit.menu('12월 훈련',(l)=>got.push(l),()=>{},p=>(JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')[p]||{}),null);
    const got2=[];PSCoEdit.menu('세트피스',(l)=>got2.push(l),()=>{},p=>(JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')[p]||{}),null);return [got,got2];});
  assert.deepEqual(fm,[['✎ 코치도 고치기 끄기'],['✎ 코치도 고치기']]);
  await page.screenshot({path:out+'/after-'+size+'.png'});
  console.log(JSON.stringify({ok:true,size,engine,loc,band:band.t}));
}catch(e){
  try{await page.screenshot({path:out+'/fail-'+step+'-'+size+'.png'});}catch(_){}
  console.error('FAIL at',step);try{const f=await (await page.$('#fBoard')).contentFrame();console.error('ED',await f.evaluate(()=>JSON.stringify({ed:document.body.classList.contains('editing'),title:(document.getElementById('modalTitle')||{}).textContent,n:typeof editorTrainings!=='undefined'&&editorTrainings&&editorTrainings.length,fail:String(PSCoEdit.state.fail||''),base:!!PSCoEdit.state.base,band:!!document.getElementById('pceBand')})));console.error('ROW',await f.evaluate(async()=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.__libId==='co1');const d=((await libGet())||[]).find(x=>x.libId==='co1');return JSON.stringify({mt:c&&c.textContent,last:PSCoEdit.last(d),eb:d._editBy,at:d._editAt,cb:d.createdBy});}));}catch(_){}throw e;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
