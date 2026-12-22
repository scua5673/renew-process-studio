import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),engine=process.env.PS_BROWSER_ENGINE||'chromium';
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results',engine,'admin-content-play');
fs.mkdirSync(out,{recursive:true});
const base='https://admin-content-play.invalid';
const api=new URL(fs.readFileSync(path.join(root,'admin.html'),'utf8').match(/url:"(https:\/\/[^"]+)"/)[1]).origin;
const w='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',uid='99999999-9999-4999-8999-999999999999';
const snap=x=>({players:[{id:'p1',x,y:240,team:'red',num:'7',name:'특별',scale:1.4},{id:'p2',x:700,y:400,team:'blue',num:'4'}],
  ball:{id:'ball',team:'ball',x,y:290},equipment:[{id:'cone',team:'cone',x:540,y:360}],
  drawings:[{type:'arrow',pts:[{x:220,y:340},{x:570,y:460}],color:'#facc15'}],
  teamColors:{red:'#fe5671'},pitchTheme:'grass',orientation:'h',tokenScale:1.25});
const item={name:'전환 패턴',description:'공을 받기 전에 다음 패스 방향을 확인합니다.',
  pages:[{title:'측면 전환',anim:{frames:[{snap:snap(150),thumb:'<svg xmlns="http://www.w3.org/2000/svg"><text>옛 그림</text></svg>',dur:.8,curves:{p1:{mx:0,my:100}},hl:['p1']},
    {snap:snap(500),dur:.4,cap:'전환'},{snap:snap(900)}]}},
  {title:'세로 배치',snap:{...snap(160),orientation:'v',pitchTheme:'white'}},
  {title:'미팅 표지',cover:{v:1,blocks:[{text:'압박 훈련'}]},snap:snap(100)}]};
const library=[{workspace_id:w,lib_id:'anim',name:item.name,type:'train',updated_at:new Date().toISOString()}];
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PS_CHROME_PATH?{executablePath:process.env.PS_CHROME_PATH}:{})});
try{
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),errors=[],blocked=[];
 page.setDefaultTimeout(15000);
 // WebKit can defer a resize notification when the board frame changes size.
 // As in board-drag-performance, distinguish only this exact browser diagnostic.
 let deferredResizes=0;
 page.on('pageerror',e=>{
   if(engine==='webkit'&&e.message==='ResizeObserver loop completed with undelivered notifications.')deferredResizes++;
   else errors.push(e.message);
 });
 let reads=0;
 await context.addInitScript(uid=>{if(top===self)localStorage.setItem('ps_sync_session',JSON.stringify({uid,at:'fixture',rt:'fixture',exp:Date.now()+86400000}));},uid);
 await context.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===api){
     const send=v=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'},json:v});
     if(req.method()==='OPTIONS')return send([]);
     const name=u.pathname.split('/').pop();
     if(name==='ps_whoami')return send([{uid,is_admin:true}]);
     if(name==='ps_admin_library_item'){reads++;return send([{...library[0],item}]);}
     if(u.searchParams.get('offset')>0)return send([]);
     if(name==='ps_admin_activity_ws')return send([{id:w,name:'프로세스 FC',kind:'team',member_count:3}]);
     if(name==='ps_admin_library')return send(library);
     if(name==='ps_admin_content_owners')return send([{workspace_id:w,lib_id:'anim',owner_name:'김코치'}]);
     return send([]);
   }
   if(u.origin!==base){blocked.push(u.origin);return r.abort();}
   const f=path.resolve(root,'.'+decodeURIComponent(u.pathname));
   if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return r.fulfill({status:404,body:''});
   return r.fulfill({body:fs.readFileSync(f),contentType:({'.html':'text/html; charset=utf-8','.css':'text/css','.woff2':'font/woff2','.js':'text/javascript'})[path.extname(f)]||'application/octet-stream'});
 });
 await page.goto(base+'/admin.html');
 await page.locator('[data-admin-tab="all"]').click();
 await page.locator('.ac-row').first().click();
 const play=page.locator('[data-ac-action="play"]'),ready=page.locator('iframe.ac-original.ready');
 async function assertSettled(){
   await ready.waitFor();
   const sizes=await ready.evaluate(async el=>{
     const sizes=[];
     for(let i=0;i<6;i++){
       await new Promise(requestAnimationFrame);
       const {width,height}=el.getBoundingClientRect();
       sizes.push([width,height]);
     }
     return sizes;
   });
   const [width,height]=sizes.at(-1);
   assert.ok(width>0&&height>0);
   assert.deepEqual(sizes.at(-2),[width,height]);
   assert.deepEqual(sizes.at(-3),[width,height]);
 }
 await assertSettled();
 const frame=await (await ready.elementHandle()).contentFrame();
 assert.equal(await frame.evaluate(()=>self.origin),'null');
 assert.equal(await frame.evaluate(()=>localStorage.getItem('ps_sync_session')),null);
 const token=frame.locator('#tokenLayer [data-id="p1"]');
 const before=await token.getAttribute('transform');
 // The embedded width must never shrink players or the ball to phone-editor size.
 const scaleFactors=()=>[phoneTokFactor(state.players[0]),phoneTokFactor(state.ball),commViewTok()||1];
 assert.deepEqual(await frame.evaluate(scaleFactors),[1,1,1]);
 assert.equal(await frame.locator('#tokenLayer [data-id="cone"]').count(),1);
 assert.equal(await frame.locator('.tok-hl-ring').count(),1);
 assert.ok(await frame.locator('#drawLayer path').count());
 assert.equal(await frame.evaluate(()=>document.documentElement.dataset.pitch),'grass');
 assert.equal(await frame.evaluate(()=>state.tokenScale),1.25);
 assert.match(await play.textContent(),/애니메이션 재생 · 3장면/);
 await page.waitForTimeout(350);
 await page.screenshot({path:path.join(out,'original.png')});
 await play.click();assert.equal(await play.textContent(),'■ 정지');
 const trace=await frame.evaluate(async()=>{const seen=[];for(let i=0;i<32;i++){seen.push(state.players[0].y);await new Promise(r=>setTimeout(r,50));}return seen;});
 assert.ok(Math.max(...trace)>300&&new Set(trace).size>4,'curved path is played by the board');
 await page.waitForFunction(()=>document.querySelector('[data-ac-action="play"]').getAttribute('aria-pressed')==='false',null,{timeout:8000});
 assert.equal(await token.getAttribute('transform'),before);
 await play.click();await page.waitForTimeout(300);await play.click();
 await page.waitForFunction(()=>document.querySelector('[data-ac-action="play"]').getAttribute('aria-pressed')==='false');
 assert.equal(await token.getAttribute('transform'),before);
 await play.click();await page.locator('[data-ac-action="page-next"]').click();await ready.waitFor();
 assert.ok(frame.isDetached());
 const second=await (await ready.elementHandle()).contentFrame();
 await page.waitForTimeout(400);
 assert.equal(await second.evaluate(()=>state.players[0].x),500);
 await page.setViewportSize({width:390,height:844});
 await page.locator('#acPage').selectOption('3');await ready.waitFor();
 const vertical=await (await ready.elementHandle()).contentFrame();
 await page.waitForTimeout(350);
 assert.equal(await vertical.evaluate(()=>state.orientation),'v');
 assert.equal(await vertical.evaluate(()=>document.documentElement.dataset.pitch),'white');
 assert.ok(await vertical.evaluate(()=>{const b=document.querySelector('#board').viewBox.baseVal;return b.height>b.width;}));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await assertSettled();
 await ready.scrollIntoViewIfNeeded();
 await page.screenshot({path:path.join(out,'portrait.png')});
 assert.deepEqual(await vertical.evaluate(scaleFactors),[1,1,1]);
 await page.locator('#acPage').selectOption('4');await ready.waitFor();
 const cover=await (await ready.elementHandle()).contentFrame();
 assert.ok(await cover.locator('#boardStage > img').isVisible());
 await page.setViewportSize({width:1600,height:1000});
 await page.locator('#acPage').selectOption('0');await ready.waitFor();
 await page.locator('[data-ac-action="focus"]').click();await ready.waitFor();
 await assertSettled();
 const wide=await (await ready.elementHandle()).contentFrame();
 assert.equal(await wide.locator('#tokenLayer [data-id="p1"]').getAttribute('transform'),before);
 await page.locator('[data-admin-tab="ws"]').click();assert.equal(await page.locator('.ac-original').count(),0);
 assert.equal(reads,1);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({engine,passed:true,deferredResizes,cases:['isolated','original','curve','stop','navigation','portrait','cover','scale','wide','deactivate']}));
}finally{await browser.close();}
