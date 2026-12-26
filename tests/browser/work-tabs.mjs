import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
const fx=await startFixture(), browsers={};
try{
  const {page,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true});
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.waitForFunction(()=>typeof window.__psShowApp==='function'&&!document.body.classList.contains('ps-booting'));
  await page.evaluate(()=>window.__psShowApp('design'));
  page.setDefaultTimeout(8500);
  const plus=async kind=>{
    await page.click('.addWork');
    await page.click('#psWorkMenu button:nth-child('+kind+')');
    const f=await page.locator('[data-work-slot]').last().elementHandle();
    return f.contentFrame();
  };
  const a=await plus(1);
  await a.click('#bpAddPage');
  await a.waitForFunction(()=>__psPages.exportList()?.length===2);
  const b=await plus(1);
  await b.waitForSelector('#vCreateBar');
  assert.equal(await b.evaluate(()=>__psPages.exportList()?.length||1),1);
  const c=await plus(2);
  await c.fill('#epNameTop','가상 훈련');
  await page.click('.workDoc:nth-child(2) button');
  assert.equal(await a.evaluate(()=>__psPages.exportList()?.length),2);
  await a.evaluate(()=>{state.players=[{id:901,team:'blue',num:7,x:300,y:370}];renderTokens();});
  await a.click('#vCreateSave');
  await a.fill('#pssName','가상 탭 저장');
  await a.click('#pssOk');
  await a.waitForFunction(()=>!_vaultBoardContext);
  await page.click('.workDoc:nth-child(4) button');
  assert.equal(await c.inputValue('#epNameTop'),'가상 훈련');
  await page.click('#psWorkTabs button:text-is("불러오기")');
  const vault=await (await page.locator('[data-work-slot]').last().elementHandle()).contentFrame();
  await vault.locator('.vcard').filter({hasText:'가상 탭 저장'}).first().waitFor();
  console.log('tabs, pages, training, vault save and lookup passed',logs.filter(x=>x.type==='pageerror').map(x=>x.text?.slice(0,100)));
  await page.evaluate(()=>localStorage.setItem('ps_active_ws','other'));
  await page.waitForFunction(()=>!document.querySelector('[data-work-slot]'));
}finally{
  for(const b of Object.values(browsers))await b.close();
  await fx.close();
}
