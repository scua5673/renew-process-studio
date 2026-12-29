import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),serve=require('../fixtures/session-team-page.cjs')(root),engine=process.env.PS_BROWSER_ENGINE||'chromium';
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH||pw.chromium.executablePath()}:{})});
try{
 const context=await browser.newContext({serviceWorkers:'block'});await context.route('**/*',r=>{if(new URL(r.request().url()).origin!=='https://session-team.invalid')return r.abort();const data=serve(r.request().url());return r.fulfill(data||{status:404,body:''});});
 const page=await context.newPage();await page.goto('https://session-team.invalid/studio/process.html?mode=week',{waitUntil:'domcontentloaded'});
 const add=page.getByRole('button',{name:'＋ 세션 추가',exact:true});await add.first().waitFor();assert.equal(await page.getByText('조별 훈련 / OFF',{exact:true}).count(),0);
 page.setDefaultTimeout(4000);
 page.on('pageerror',err=>console.error(err.message));
 await add.nth(1).click();
 const panel=page.locator('.psc'),field=k=>panel.locator('[data-k="'+k+'"]');
 await field('people').fill('12');
 await field('topic').fill('전진 패스');
 await field('time').fill('09:00');
 for(const [name,m] of [['워밍업',15],['6v6',30],['4v4+2',20]]){
   await field('name').fill(name);await field('mins').fill(String(m));await panel.locator('form button').click();
 }
 await field('people').fill('10');
 assert.match(await panel.innerText(),/2명 부족/);
 await panel.locator('.psc-line').last().locator('button').first().click();
 await panel.locator('.psc-line input').first().fill('20');
 await panel.locator('.psc-tabs button').nth(1).click();
 assert.match(await panel.innerText(),/350 AU/);
 assert.match(await panel.innerText(),/잠금/);
 await panel.locator('.psc-save').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('process_coach_v1')).weeks[0][1].trainings.length===1);
 await page.reload({waitUntil:'domcontentloaded'});await add.first().waitFor();
 const read=()=>page.evaluate(()=>{const day=week[1],t=day.trainings[0];return [t.time,t.aims,t.availableCount,t.planMinutes,psSesMin(day,t),day.board.trains,week[0].trainings.length]});
 const expected=['09:00','전진 패스',10,90,70,['워밍업','4v4+2','6v6'],1];
 assert.deepEqual(await read(),expected);
 await add.nth(2).click();await panel.locator('.psc-copy').click();await panel.locator('.psc-picks button').first().click();
 await page.setViewportSize({width:1260,height:1020});
 await panel.locator('.psc-tabs button').first().click();
 await page.locator('#sheet').evaluate(el=>el.scrollTop=0);
 if(process.env.PS_PREVIEW)await page.screenshot({path:process.env.PS_PREVIEW});
 await panel.locator('.psc-line input').first().fill('10');await panel.locator('.psc-save').click();
 assert.deepEqual(await read(),expected);
 assert.equal(await page.evaluate(()=>psSesMin(week[2],week[2].trainings[0])),60);
 await add.nth(3).click();await panel.getByText('B팀',{exact:true}).click();await panel.getByText('A팀',{exact:true}).click();
 assert.equal(await panel.locator('.psc-picks button').count(),0);
 await page.evaluate(()=>{
   const user=JSON.parse(localStorage.getItem('ps_sync_session'));
   window.PSSync.session=()=>user;
   localStorage.setItem('cs_drill_lib_v1',JSON.stringify([{id:'example',type:'train',name:'패스',trainings:[{name:'패스 훈련',minutes:5,sets:3}]}]));
   psLibraryAuthChanged(true);
 });
 await panel.locator('.psc-tabs button').nth(1).click();
 await panel.locator('.psc-picks button').first().click();
 assert.match(await panel.innerText(),/총 15분/);
 await panel.locator('.psc-save').click();
 assert.equal(await page.evaluate(()=>week[3].board.trainData[0].fromLib),'example');
 await add.nth(4).click();
 await page.evaluate(()=>localStorage.setItem('ps_active_ws','other'));await panel.locator('.psc-save').click();
 assert.equal(await page.evaluate(()=>week[4].trainings.length),0);
 console.log('session composer passed');
}finally{await browser.close();}
