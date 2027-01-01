import assert from 'node:assert/strict';
import {startFixture,openApp,A,WT} from '../fixtures/team-app.mjs';

// Synthetic team only. The old quick-view folder is displayed as unfiled, never rewritten.
const fx=await startFixture(),browsers={},stamp=Date.now()-60000;
try{
  const key=WT+'|vault-meta',row={workspace_id:WT,lib_id:'vault-meta',owner_id:A,private:true,
    saved_at:stamp,updated_at:new Date(stamp).toISOString(),deleted_at:null,pin:false,folder:'__fav',
    item:{type:'train',createdBy:A,name:'Synthetic pin',folder:'__fav',pin:false,savedAt:stamp,editedAt:stamp,trainings:[]}};
  fx.lib.set(key,row);
  const meeting={...row,lib_id:'vault-link',folder:'',item:{libId:'vault-link',type:'meeting',name:'Synthetic meeting',folder:'',createdBy:A,savedAt:stamp,slides:[{title:'Original'}]}};
  fx.lib.set(WT+'|vault-link',meeting);
  const {page}=await openApp(fx,process.env.PS_BROWSER_ENGINE==='webkit'?'ipad':'desktop',{browsers});
  await page.waitForFunction(()=>window.PSSync&&PSSync.dataUnlocked()&&!document.body.classList.contains('ps-booting'));
  await page.evaluate(()=>PSSync.syncNow('vault-meta'));
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  const board=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await board.waitForFunction(()=>Array.from(document.querySelectorAll('.vcard')).some(el=>el.__libId==='vault-meta'));
  const local=()=>board.evaluate(async()=>(await libGet()).find(d=>d.libId==='vault-meta'));
  const writes=()=>fx.writes.filter(w=>w.k==='ps_library:vault-meta');
  assert.equal((await local()).folder,'__fav');assert.deepEqual(writes(),[]);
  for(const pin of [true,false]){
    await board.evaluate(()=>Array.from(document.querySelectorAll('.vcard')).find(el=>el.__libId==='vault-meta').querySelector('.vc-pin').click());
    await board.waitForFunction(async pin=>(await libGet()).find(d=>d.libId==='vault-meta').pin===pin,pin);
    await board.waitForFunction(pin=>Array.from(document.querySelectorAll('.vcard')).find(el=>el.__libId==='vault-meta')?.querySelector('.vc-pin').classList.contains('off')===!pin,pin);
    for(let i=0;i<20&&row.pin!==pin;i++){
      await page.evaluate(()=>PSSync.syncNow('vault-meta'));
      await page.waitForTimeout(350);
    }
    const item=await local();
    assert.equal(row.pin,pin);assert.equal(row.item.pin,pin);
    assert.equal(row.saved_at,item._vaultMetaAt);assert.equal(row.item.editedAt,stamp);
    assert.equal(row.item.savedAt,stamp);assert.equal(row.item.folder,'__fav');
    assert.equal(item.folder,'__fav');assert.equal(row.item.createdBy,A);assert.equal(row.private,true);
    assert.ok(!('_vaultFields' in row.item));
  }
  assert.deepEqual(writes().map(w=>w.m),['PATCH','PATCH']);
  for(const mid of ['match-A','match-B',null]){
    const linked=await board.evaluate(mid=>window.__meetingSetMatch('vault-link',mid?{mid,date:'2026-12-31',opp:'Test'}:null),mid);
    assert.equal(linked.ok,true);
    for(let i=0;i<20&&(meeting.item.matchRef?.mid||null)!==mid;i++){
      await page.evaluate(()=>PSSync.syncNow('vault-meta'));
      await page.waitForTimeout(350);
    }
    assert.equal(meeting.item.matchRef?.mid||null,mid);
    assert.equal(meeting.item.savedAt,stamp);
    assert.deepEqual(meeting.item.slides,[{title:'Original'}]);
    assert.equal(meeting.private,true);
  }
  assert.deepEqual(fx.writes.filter(w=>w.k==='ps_library:vault-link').map(w=>w.m),['PATCH','PATCH','PATCH']);
  console.log('vault-meta-edits ok');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
