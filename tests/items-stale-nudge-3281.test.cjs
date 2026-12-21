'use strict';
/* 3.281 — 선수 입력 보류 알림 띠 · «모두 해제» 단추의 규칙 */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const N=require('../studio/items-stale-nudge.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('need: 확인을 기다리는 보류일 때만 — 건수를 돌려준다',()=>{
  assert.equal(N.need({kind:'ask',reason:'items_stale_review',review:7}),7);
  assert.equal(N.need({kind:'ask',reason:'items_stale_review',review:7,itemsHeld:2}),2,'다른 검토 건을 선수 입력 보류로 세지 않는다');
  assert.equal(N.need({kind:'ask',reason:'items_stale_review'}),1,'건수를 몰라도 띠는 보인다');
  for(const s of [null,{kind:'ok'},{kind:'wait',reason:'items_stale_review',review:3},{kind:'busy',reason:'items_stale_review',review:3},{kind:'ask',reason:'other',review:3},{kind:'bad',reason:'items_stale_review',review:3}])assert.equal(N.need(s),0,JSON.stringify(s));
  assert.match(N.text(3),/선수 입력 3건이 확인을 기다려요/);
});
test('띠는 스스로 풀지 않는다 — 원래 «보관 내용 보기»를 열 뿐',()=>{
  const src=read('studio/items-stale-nudge.js');
  assert.match(src,/getElementById\('psAutosaveRecoveryOpen'\)/);
  assert.doesNotMatch(src,/resolveItemsReview|prepareItemsReview|storage\.set|localStorage\.setItem/,'저장 · 해제를 직접 하지 않는다');
  assert.match(src,/w\.top!==w/,'맨 위 창에서만');
});
test('«모두 해제»는 항목마다 원래 확인 길(read → prepare → resolve)을 지나고, 어긋난 항목은 남긴다',()=>{
  const src=read('studio/autosave-recovery.js'),i=src.indexOf("resolve-all-items"),part=src.slice(i,i+2600);
  assert.ok(i>0);
  assert.ok(part.indexOf('o.read(row)')<part.indexOf('o.prepareItemsReview(row,value,live)')&&part.indexOf('o.prepareItemsReview(row,value,live)')<part.indexOf('o.resolveItemsReview(row,value,prepared,live)'));
  assert.match(part,/exact\(row,value\)/,'원문 대조는 그대로');assert.match(part,/result\.resolved!==true/,'해제 확인이 없으면 실패로');assert.match(part,/catch\(function\(error\)\{\s*left\+\+;/,'실패한 항목은 보류로 남긴다');
  const {actionable}=require('../studio/autosave-recovery.js');
  const original={reason:'items-stale-device',itemsReview:'held'};
  assert.equal(actionable(original),true);
  for(const status of ['readonly','unknown','resolved',null,undefined])assert.equal(actionable({...original,itemsReview:status}),false);
  for(const reason of ['conflict','items-stale-resolved','concurrent-edit'])assert.equal(actionable({...original,reason}),false);
});
test('실린 곳: 셸이 싣고 설치 묶음에 있다',()=>{
  assert.match(read('studio/app.html'),/<script src="items-stale-nudge\.js"><\/script>/);assert.match(read('sw.js'),/'\/studio\/items-stale-nudge\.js'/);
});
test('일괄 해제는 실패 사유와 남은 수를 알리고, 원문과 오류를 제외한 묶음 결과만 한 번 기록한다',async()=>{
  const {create}=require('../studio/autosave-recovery.js');
  async function run(outcomes){
    let click,status,finish;
    const events=[],complete=new Promise(resolve=>{finish=resolve;});
    function element(){return {
      textContent:'',appendChild(child){this.textContent+=child.textContent;},insertBefore(){},replaceChildren(){},showModal(){},remove(){},
      setAttribute(k,v){if(v==='resolve-all-items')this.bulk=true;if(k==='role'&&v==='status')status=this;},
      addEventListener(k,f){if(this.bulk&&k==='click')click=f;}
    };}
    const window={document:{createElement:element,getElementById(){},head:element(),body:element()},addEventListener(){},setInterval(){},
      PSSync:{event(...args){events.push(args);},syncNow(){}}};
    const rows=outcomes.map((outcome,i)=>({id:'private-id-'+i,k:'private-key',at:i,reason:'items-stale-device',itemsReview:'held',outcome}));
    const ui=create({window,context:()=>'private-scope',list:()=>rows,read:r=>({metadata:r,localRaw:'private-body',remoteRaw:'private-device'}),
      prepareItemsReview:()=>({currentRaw:'private-current'}),resolveItemsReview:r=>{if(r.outcome)throw r.outcome;return {resolved:true};},
      afterItemsResolved:finish});
    await ui.open();assert.equal(events.length,0);click();await complete;
    assert.equal(events.length,1);assert.equal(events[0][0],'items_review');
    return {message:status.textContent,event:events[0][1]};
  }
  const partial=await run([null,Object.assign(Error('private-error'),{name:'QuotaExceededError'}),Object.assign(Error('private-key'),{psStage:'items_stale_changed'})]);
  assert.match(partial.message,/보류 1건을 해제했고 2건은.*안전 정리.*기기 사본.*지우지 말고.*앱 버전/);
  assert.deepEqual(partial.event,{feature:'sync',status:'error',error_code:'sync_storage',meta:{done:1,left:2,quota:1,changed:1}});
  const failed=await run([Error('private-error')]);
  assert.match(failed.message,/보류 1건의 해제를 확인하지 못했습니다.*원문.*지우지 말고/);
  assert.doesNotMatch(JSON.stringify(failed),/private-|안전 정리|기기 사본/);
  const done=await run([null,null]);
  assert.match(done.message,/보류 2건을 모두 해제/);
  assert.deepEqual(done.event,{feature:'sync',status:'ok',error_code:null,meta:{done:2,left:0,quota:0,changed:0}});
});
