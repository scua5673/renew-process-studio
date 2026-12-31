import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const pw=createRequire(import.meta.url)(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH}:{});
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const out=process.env.PREVIEW;
async function scenario(mode,width){
 const page=await browser.newPage({viewport:{width,height:540},serviceWorkers:'block'});
 page.setDefaultTimeout(10000);
 let n=0;
 await page.addInitScript(({uid,mode})=>localStorage.setItem('ps_sync_session',JSON.stringify({uid,at:'fake',rt:'fake',exp:mode==='expired'?1:Date.now()+3600000})),{uid,mode});
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='local.invalid'){
   const file=path.resolve('.'+u.pathname);
   if(file.startsWith(process.cwd()+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});
   return r.abort();
  }
  if(u.pathname.endsWith('/token'))return r.fulfill({status:400,json:{error_code:'session_expired'}});
  if(!u.pathname.endsWith('/ps_whoami'))return r.fulfill({json:[]});
  n++;
  if(mode==='network')return r.abort('failed');
  if(mode==='denied')return r.fulfill({status:403,json:{}});
  if(mode==='recover'&&n===2)return r.fulfill({json:[{uid,is_admin:true}]});
  return r.fulfill({status:503,json:{}});
 });
 await page.goto('https://local.invalid/admin.html',{waitUntil:'domcontentloaded'});
 async function shot(name){
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(out)await page.screenshot({path:out+'/'+name+'.png'});
 }
 if(mode==='network'||mode==='switch'){
  await page.locator('#adminRetry').waitFor();
  if(mode==='switch')await page.evaluate(()=>localStorage.removeItem('ps_sync_session'));
  else await shot('retry');
 }
 const target=mode==='expired'?'#gateLogin':mode==='recover'?'#app':'#adminSessionLock';
 await page.locator(target).waitFor();
 if(mode!=='recover')assert.equal(await page.locator('#app').isVisible(),false);
 assert.equal(n,({expired:0,recover:2,denied:1,switch:1})[mode]??3);
 if(mode==='expired')assert.match(await page.locator(target).innerText(),/만료/);
 if(mode==='server')assert.match(await page.locator(target).innerText(),/503/);
 if(mode==='network')assert.match(await page.locator(target).innerText(),/연결 오류/);
 if(mode!=='recover'&&mode!=='switch')await shot(mode);
 console.log(engine,mode,n,'PASS');await page.close();
}
try{await Promise.all(['network','server','expired','recover','denied','switch'].map(m=>scenario(m,m==='network'||m==='recover'?800:390)))}finally{await browser.close()}
