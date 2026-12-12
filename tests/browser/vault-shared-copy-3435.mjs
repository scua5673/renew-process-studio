import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,WT,A} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={},B='22222222-2222-4222-8222-222222222222';
const originals=['train','board'].map((type,i)=>({libId:'foreign-copy-'+type,type,name:'공유 원본 '+type,folder:'',savedAt:Date.now()-i,createdBy:B,createdByName:'다른 코치',snap:{players:[],equipment:[],drawings:[]}}));
for(const item of originals)fx.lib.set(WT+'|'+item.libId,{workspace_id:WT,lib_id:item.libId,type:item.type,name:item.name,folder:'',tags:[],pin:false,item,saved_at:item.savedAt,deleted_at:null,owner_id:B,private:false});
try{
 SIZES.desktop={...SIZES.desktop,engine};
 const {page}=await openApp(fx,'desktop',{browsers});
 await page.waitForFunction(()=>window.PSSync?.dataUnlocked());
 await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
 const f=await(await page.waitForSelector('#fBoard')).contentFrame();
 await f.waitForFunction(async()=>{const l=await boardStore.get('cs_drill_lib_v1');return l?.some(x=>x.libId==='foreign-copy-board'&&x._teamOwner);});
 await f.evaluate(()=>{const b=[...document.querySelectorAll('.vx-nav button')].find(e=>/전체 자료/.test(e.textContent));b?.click();});
 for(const original of originals){
  const card=f.locator('.vx-items .vcard').filter({hasText:original.name}).first();await card.hover();await card.locator('.vc-more').click();
  await f.locator('#vMenu button').filter({hasText:/^복사$/}).click();
  await f.waitForFunction(async name=>(await boardStore.get('cs_drill_lib_v1'))?.some(x=>x.name===name+' 복사'),original.name);
 }
 const copies=await f.evaluate(async()=>((await boardStore.get('cs_drill_lib_v1'))||[]).filter(x=>x.name?.endsWith(' 복사')).map(x=>({id:x.libId,creator:x.createdBy,owner:x._teamOwner})));
 assert.equal(copies.length,2);assert.ok(copies.every(x=>x.creator===A&&x.owner!==B));
 await page.evaluate(()=>PSSync.syncNow('shared-copy-regression'));
 await page.waitForFunction(()=>!PSSync.pending().count&&PSSync.state().kind==='ok',null,{timeout:45000});
 for(const c of copies){const server=fx.lib.get(WT+'|'+c.id);assert.ok(server,'copy reaches the server');assert.equal(server.owner_id,A);}
 for(const original of originals)assert.equal(fx.lib.get(WT+'|'+original.libId).owner_id,B,'original owner is unchanged');
 await page.reload();await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
 const re=await(await page.waitForSelector('#fBoard')).contentFrame();
 await re.waitForFunction(async ids=>{const l=await boardStore.get('cs_drill_lib_v1');return ids.every(id=>l?.some(x=>x.libId===id&&x.createdBy));},copies.map(x=>x.id));
 console.log(JSON.stringify({engine,test:'vault-shared-copy-3435',passed:true,copies:copies.length}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
