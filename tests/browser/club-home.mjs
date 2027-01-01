import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require=createRequire(import.meta.url);
const playwright = require(process.env.PS_PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.PS_BROWSER_ENGINE || 'chromium';
assert.ok(['chromium','webkit'].includes(engine), 'supported test engine');
const browserType = playwright[engine];
const root=process.env.PS_TEST_REPO||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/idp-start');
const build=fs.readFileSync(path.join(root,'studio/app.html'),'utf8').match(/window\.PS_BUILD='([^']+)'/)[1];
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer((request,response)=>{
  let file;
  try{file=path.resolve(root,'.'+decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname));}
  catch{response.writeHead(400).end();return;}
  if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
  try{response.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});response.end(fs.readFileSync(file));}
  catch{response.writeHead(404).end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const base=`http://127.0.0.1:${server.address().port}`;
const UID='fixture-idp-player',WID='fixture-idp-team',KEY='cs_idp_v1_'+UID;
const TODAY='2026-09-12',NEXT='2026-09-13';
const STATEMENT='동료와 함께 기회를 만드는 선수';
const ACTION='공이 오기 전에 어깨 너머 공간을 확인한다';
const NEXT_ACTION='패스한 뒤 동료를 도울 공간으로 움직인다';
const MEMO='작은 경기에서 공을 받기 전에 뒤를 보고 빈 동료에게 패스했다.';

async function newContext(browser,spec){
  const context=await browser.newContext({locale:'ko-KR',viewport:{width:spec.width,height:spec.height},hasTouch:!!spec.touch,
    isMobile:!!spec.mobile,serviceWorkers:'block',timezoneId:'Asia/Seoul'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort('blockedbyclient'));
  // A fresh context and a fake session are used throughout. No real profile,
  // authentication service or remote origin is accessed.
  await context.addInitScript(({uid,wid})=>{
    if(!localStorage.getItem('fixture-idp-seeded')){
      localStorage.setItem('fixture-idp-seeded','1');
      localStorage.setItem('ps_sync_session',JSON.stringify({uid,at:'fixture-not-a-real-token'}));
      localStorage.setItem('ps_active_ws',wid);
      localStorage.setItem('ps_ws_list',JSON.stringify([{id:wid,kind:'team',role:'member',name:'가상 선수 팀'}]));
      localStorage.setItem('cs_perms_v1',JSON.stringify({v:1,defaultRole:'player',members:{[uid]:{role:'player'}}}));
      localStorage.setItem('cs_lang','ko');
      localStorage.setItem('cs_idp_v1_'+uid,JSON.stringify({v:1,profile:{name:'가상 선수',pos:'CM'},
        selfEval:{levels:{},strengths:'',improve:'',seasonGoal:''},trainings:[],log:{}}));
    }
    window.PSSync={session:()=>JSON.parse(localStorage.getItem('ps_sync_session')||'null'),dataUnlocked:()=>true,
      keyReady:()=>true,syncNow:()=>Promise.resolve({fixture:true}),act(){},ping(){}};
  },{uid:UID,wid:WID});
  return context;
}
async function ready(page){
  await page.locator('#layers button[data-l="goal"]').waitFor({state:'visible'});
  await page.waitForFunction(()=>!!window.PSIDPEvidence&&document.getElementById('wrap')?.children.length>0);
}
const results=[];let browser;
try{
  browser=await browserType.launch({headless:true,...(engine==='chromium'&&process.env.PS_CHROME_PATH?{executablePath:process.env.PS_CHROME_PATH}:{})});
 const context=await newContext(browser,{width:375,height:812,touch:true,mobile:true})
 const page=await context.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>console.error(e.message))
 await page.addInitScript(({uid,wid})=>{
   localStorage.setItem('ps_cache_owner_v1',JSON.stringify({uid,wid}))
   addEventListener('DOMContentLoaded',()=>{
     window.PSSync.clubBrand=async()=>({color:'#267846',emblem:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='})
   },true)
 },{uid:UID,wid:WID})
 for(const period of ['day','week','month']){
   await page.goto(base+'/studio/idp.html')
   await ready(page)
   await page.locator('.clubToday').waitFor()
   await page.evaluate(()=>{
     window.PSSchedule.view=()=>({weeks:{0:Array(7).fill({board:{sched:'훈련',theme:'가상 훈련',time:'16:00'}})}})
     window.PSSchedule.cellOf=()=>({wk:0,di:1})
     document.querySelector('#layers [data-l="goal"]').click()
     document.querySelector('#layers [data-l="home"]').click()
   })
   const card=page.locator('.clubToday')
   await card.waitFor()
   assert.equal(await card.locator('a').getAttribute('href'),'/start/install.html')
   await card.locator('img').waitFor()
   assert.equal(await card.evaluate(el=>el.style.getPropertyValue('--club')),'#267846')
   assert.match(await card.innerText(),/가상 훈련/)
   assert.ok(await card.evaluate(el=>el.getBoundingClientRect().right<=innerWidth))
   await card.locator('[data-period="'+period+'"]').click()
   await page.locator('#calSeg [data-v="'+period+'"].on').waitFor({state:'attached'})
 }
 await page.evaluate(()=>{
   localStorage.setItem('ps_cache_owner_v1',JSON.stringify({uid:'different',wid:'different'}))
   document.querySelector('#layers [data-l="home"]').click()
 })
 assert.equal(await page.locator('.clubToday').count(),0)
 console.log('club home OK')
}finally{await browser?.close();server.close()}
