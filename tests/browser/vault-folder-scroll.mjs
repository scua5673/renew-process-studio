import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,A} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
try{
 SIZES.desktop={...SIZES.desktop,engine};
 const {page}=await openApp(fx,'desktop',{browsers});
 await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
 const f=await(await page.waitForSelector('#fBoard')).contentFrame();
 await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&typeof renderDrillFiles==='function');
 await f.evaluate(async A=>{
  const folders=Array.from({length:60},(_,i)=>'폴더 '+String(i+1).padStart(2,'0'));
  await boardStore.set('cs_vault_folders_v1',folders);
  localStorage.setItem('cs_vault_folder_meta_v1',JSON.stringify(Object.fromEntries(folders.map(n=>[n,{by:A}]))));
  window.dispatchEvent(new StorageEvent('storage',{key:'cs_vault_folders_v1'}));
  renderDrillFiles();
 },A);
 await f.waitForFunction(()=>document.querySelectorAll('.vx-tree .vx-folder').length===60);
 const tree=f.locator('.vx-tree');
 const bounds=await tree.evaluate(e=>({height:e.clientHeight,scroll:e.scrollHeight,bottom:e.getBoundingClientRect().bottom,viewport:innerHeight}));
 assert.ok(bounds.scroll>bounds.height,'folder panel has its own scroll range');
 assert.ok(bounds.bottom<=bounds.viewport,'folder panel fits inside viewport');
 await tree.hover();await page.mouse.wheel(0,1800);
 await f.waitForFunction(()=>document.querySelector('.vx-tree').scrollTop>300);
 await tree.evaluate(e=>{e.scrollTop=e.scrollHeight;});
 const last=tree.locator('.vx-folder').filter({hasText:'폴더 60'});
 await last.click();
 await f.waitForFunction(()=>document.querySelector('.vx-folder.on .vx-folder-name')?.textContent==='폴더 60');
 console.log(JSON.stringify({engine,test:'vault-folder-scroll',passed:true}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
