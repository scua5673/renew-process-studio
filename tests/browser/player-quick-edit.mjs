import assert from 'node:assert/strict';
import {openApp,startFixture,SIZES} from '../fixtures/team-app.mjs';

const fx=await startFixture(), browsers={};
SIZES.phone.engine=process.env.PS_BROWSER_ENGINE||'chromium';
try {
  const {page}=await openApp(fx,'phone',{browsers});
  async function roster(){
    await page.locator('#appSeg [data-team-hub]').tap();
    await page.locator('#teamBottom [data-tb="players"]').tap();
    const frame=await (await page.waitForSelector('#fScout')).contentFrame();
    await frame.getByRole('button',{name:'명단',exact:true}).tap();
    return frame;
  }
  let frame=await roster();
  const playerButton=()=>frame.getByRole('button',{name:/^가상 선수 1 (GK|RB)(?: · 2학년)?$/});
  const choices=[['plGrpChips','B팀'],['plYearChips','2학년'],['plFootChoices','왼발'],['plPosChips','RB']];
  const choice=(id,name)=>frame.locator('#'+id).getByRole('button',{name,exact:true});
  await frame.evaluate(()=>{window.testTouchCount=0;document.addEventListener('touchstart',()=>window.testTouchCount++,true);});
  await playerButton().tap();
  for(const [id,name] of choices){
    const button=choice(id,name);
    assert.ok(!(await button.getAttribute('class')||'').split(' ').includes('on'));
    await button.tap();
    await frame.waitForFunction(([id,name])=>[...document.querySelectorAll('#'+id+' button.on')].some(b=>b.textContent===name),[id,name]);
  }
  assert.equal(await frame.evaluate(()=>window.testTouchCount),5);
  assert.ok(await frame.locator('#plEditCard').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await frame.locator('#plClose').tap();
  assert.equal(await frame.evaluate(()=>window.testTouchCount),6);
  await frame.getByRole('button',{name:'가상 선수 2 GK',exact:true}).tap();
  assert.equal(await frame.evaluate(()=>window.testTouchCount),7);
  assert.equal(await frame.locator('#plName').inputValue(),'가상 선수 2');
  await page.reload();
  frame=await roster();

  await playerButton().tap();
  for(const [id,name] of choices)assert.ok((await choice(id,name).getAttribute('class')).split(' ').includes('on'));
  assert.equal(await frame.locator('#plNum').inputValue(),'1');
  console.log(SIZES.phone.engine,'375x812: open 1, group/year/foot/pitch 4, close 1, next player 1; all four values restored after reload');
} finally {
  for(const browser of Object.values(browsers))await browser.close();
  await fx.close();
}
