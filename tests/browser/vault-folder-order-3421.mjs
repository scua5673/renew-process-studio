import assert from 'node:assert/strict';
import {startFixture,openApp,WT,A} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const size=engine==='webkit'?'ipad':'desktop';
const fx=await startFixture(),browsers={};
try{
  const {page}=await openApp(fx,size,{browsers});
  const board=async()=>{
    const frame=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
    await frame.waitForFunction(()=>typeof boardStore==='object'&&typeof renderDrillFiles==='function');
    return frame;
  };
  let bf=await board();
  await bf.evaluate(async({A})=>{
    const now=Date.now();
    await boardStore.set('cs_vault_folders_v1',['드래그 원본','드래그 원본/하위','이동 대상']);
    await boardStore.set('cs_vault_folder_order_v1',{});
    localStorage.setItem('cs_vault_open_v1','{}');
    localStorage.setItem('cs_lib_rev',String(now));
    window.dispatchEvent(new StorageEvent('storage',{key:'cs_vault_folders_v1'}));
  },{A});
  await page.waitForTimeout(1200);
  await bf.evaluate(async A=>{await boardStore.set('cs_drill_lib_v1',[{libId:'Vqa_folder_drag',type:'train',name:'가상 훈련',folder:'드래그 원본',tags:[],savedAt:Date.now(),createdBy:A},{libId:'Vqa_folder_child',type:'train',name:'가상 하위 훈련',folder:'드래그 원본/하위',tags:[],savedAt:Date.now()-1,createdBy:A}]);localStorage.setItem('cs_lib_rev',String(Date.now()));},A);
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  bf=await board();
  await bf.evaluate(()=>{const all=[...document.querySelectorAll('.vx-nav button')].find(b=>/전체 자료/.test(b.textContent));if(all)all.click();});
  await bf.waitForTimeout(1000);
  const source=bf.locator('.vx-items [data-vault-folder="드래그 원본"]');
  const target=bf.locator('.vx-items [data-vault-folder="이동 대상"]');
  await source.waitFor({state:'visible'});
  if(!await target.isVisible().catch(()=>false)) console.log('vaultDebug',await bf.evaluate(()=>({body:document.body.innerText.slice(0,800),folders:[...document.querySelectorAll('[data-vault-folder]')].map(e=>e.getAttribute('data-vault-folder'))})));
  await target.waitFor({state:'visible',timeout:10000});
  assert.ok(await source.isVisible()&&await target.isVisible(),'source and peer folders are visible');
  await bf.evaluate(()=>{window.__folderOrderWriteCount=0;const f=window.psSaveSharedAsync;if(typeof f==='function')window.psSaveSharedAsync=function(k,v){if(k==='cs_vault_folder_order_v1')window.__folderOrderWriteCount++;return f.apply(this,arguments);};else{const set=boardStore.set.bind(boardStore);boardStore.set=function(k,v){if(k==='cs_vault_folder_order_v1')window.__folderOrderWriteCount++;return set(k,v);};}});
  await source.locator('.vc-more').click();
  await bf.locator('#vMenu button').filter({hasText:'폴더 이동'}).click();
  await bf.locator('#psFolderMoveOv [data-drag-path="드래그 원본"]').waitFor({state:'visible'});
  assert.equal(await bf.evaluate(()=>window.__folderOrderWriteCount),0,'opening the picker does not write');
  const orderHandle=bf.locator('#psFolderMoveOv [data-drag-path="드래그 원본"]'),orderTarget=bf.locator('#psFolderMoveOv [data-folder-path="이동 대상"]');
  const oh=await orderHandle.boundingBox(),ot=await orderTarget.boundingBox();assert.ok(oh&&ot,'every folder row exposes a drag handle');
  await page.mouse.move(oh.x+oh.width/2,oh.y+oh.height/2);await page.mouse.down();
  await page.mouse.move(ot.x+ot.width/2,ot.y+ot.height-4,{steps:5});
  await bf.waitForFunction(()=>document.querySelector('#psFolderMoveOv [data-folder-path="드래그 원본"]').style.position==='fixed');
  assert.equal(await bf.evaluate(()=>window.__folderOrderWriteCount),0,'dragging in the dialog does not write before drop');
  await page.mouse.up();
  await bf.locator('#psFolderMoveOv [data-folder-path="이동 대상"]').waitFor({state:'visible'});
  assert.equal(await bf.evaluate(()=>window.__folderOrderWriteCount),0,'drop previews order without saving');
  assert.deepEqual(await bf.locator('#psFolderMoveOv [data-folder-path]').evaluateAll(es=>es.map(e=>e.getAttribute('data-folder-path'))),['이동 대상','드래그 원본','드래그 원본/하위'],'the list previews the reordered folder');
  await bf.locator('#psFolderMoveOv button').filter({hasText:'확인'}).click();
  await bf.waitForFunction(async()=>{
    const lib=(await boardStore.get('cs_drill_lib_v1'))||[];
    const folders=(await boardStore.get('cs_vault_folders_v1'))||[];
    const order=(await boardStore.get('cs_vault_folder_order_v1'))||{};
    return lib.some(x=>x.libId==='Vqa_folder_drag'&&x.folder==='드래그 원본')&&folders.includes('드래그 원본')&&order['']?.join(',')==='이동 대상,드래그 원본';
  },null,{timeout:15000});
  assert.equal(await bf.evaluate(()=>window.__folderOrderWriteCount),1,'confirm saves the order once');
  assert.equal((await bf.evaluate(async()=>((await boardStore.get('cs_drill_lib_v1'))||[]).find(x=>x.libId==='Vqa_folder_drag').folder)),'드래그 원본','reordering does not move the folder contents');
  await bf.waitForFunction(()=>[...document.querySelectorAll('.vx-items [data-vault-folder]')].map(e=>e.getAttribute('data-vault-folder')).join(',')==='이동 대상,드래그 원본',null,{timeout:10000});
  assert.deepEqual(await bf.locator('.vx-items [data-vault-folder]').evaluateAll(es=>es.map(e=>e.getAttribute('data-vault-folder'))),['이동 대상','드래그 원본'],'the visible folder order changes after the selection');
  const current=bf.locator('.vx-items [data-vault-folder="드래그 원본"]');
  await current.locator('.vc-more').click();
  await bf.locator('#vMenu button').filter({hasText:'폴더 이동'}).click();
  async function dragBack(){
    const h=await bf.locator('#psFolderMoveOv [data-drag-path="드래그 원본"]').boundingBox(),t=await bf.locator('#psFolderMoveOv [data-folder-path="이동 대상"]').boundingBox();
    await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(t.x+t.width/2,t.y+4,{steps:8});await page.mouse.up();
  }
  await dragBack();
  assert.equal(await bf.evaluate(()=>window.__folderOrderWriteCount),1,'second drag stays unsaved');
  await bf.locator('#psFolderMoveOv button').filter({hasText:'취소'}).click();
  assert.deepEqual(await bf.locator('.vx-items [data-vault-folder]').evaluateAll(es=>es.map(e=>e.getAttribute('data-vault-folder'))),['이동 대상','드래그 원본'],'cancel preserves saved order');
  await current.locator('.vc-more').click();await bf.locator('#vMenu button').filter({hasText:'폴더 이동'}).click();
  await dragBack();
  await bf.locator('#psFolderMoveOv button').filter({hasText:'확인'}).click();
  await bf.waitForFunction(async()=>((await boardStore.get('cs_vault_folder_order_v1'))||{})['']?.join(',')==='드래그 원본,이동 대상');
  await current.locator('.vc-more').click();await bf.locator('#vMenu button').filter({hasText:'폴더 이동'}).click();
  const nestedHandle=bf.locator('#psFolderMoveOv [data-drag-path="드래그 원본"]');await nestedHandle.hover();await page.mouse.down();
  const nestBox=await bf.locator('#psFolderMoveOv [data-folder-path="이동 대상"]').boundingBox();
  await page.mouse.move(nestBox.x+nestBox.width/2,nestBox.y+nestBox.height/2,{steps:1});
  await bf.locator('.ps-folder-countdown').waitFor({state:'visible'});
  await bf.waitForTimeout(900);
  assert.equal(await bf.locator('#psFolderMoveOv .ps-folder-ready').count(),0,'a short hold does not nest');
  await bf.locator('#psFolderMoveOv .ps-folder-ready').waitFor({state:'attached'});await page.mouse.up();
  await bf.locator('#psFolderMoveOv [data-folder-path="이동 대상/드래그 원본"]').waitFor();
  await bf.locator('#psFolderMoveOv [data-folder-path="이동 대상/드래그 원본"] .ps-folder-return').click();
  await bf.locator('#psFolderMoveOv [data-folder-path="드래그 원본"]').waitFor();
  await bf.locator('#psFolderMoveOv button').filter({hasText:'취소'}).click();
  assert.equal(await bf.evaluate(async()=>((await boardStore.get('cs_drill_lib_v1'))||[]).find(x=>x.libId==='Vqa_folder_drag').folder),'드래그 원본','nested movement and return remain unsaved on cancel');
  console.log(JSON.stringify({engine,test:'vault-folder-order-3421',passed:true}));
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
