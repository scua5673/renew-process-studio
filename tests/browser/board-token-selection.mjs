import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const engine=process.env.PS_BROWSER_ENGINE||'chromium',base='https://board-3d-look-fixture.invalid';
const UID='11111111-1111-4111-8111-111111111111',WID='22222222-2222-4222-8222-222222222222';
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PS_CHROME_PATH?{executablePath:process.env.PS_CHROME_PATH}:{})});
try{
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'}),errors=[];
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());if(u.origin!==base)return route.abort();
    const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
    return route.fulfill({body:fs.readFileSync(file),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'}[path.extname(file)]||'application/octet-stream'});
  });
  await context.addInitScript(({UID,WID})=>{
    localStorage.setItem('ps_sync_session',JSON.stringify({uid:UID,at:'fixture',rt:'fixture'}));
    localStorage.setItem('ps_active_ws',WID);localStorage.setItem('ps_cache_owner_v1',JSON.stringify({uid:UID,wid:WID}));
    localStorage.setItem('ps_ws_list',JSON.stringify([{id:WID,kind:'personal',role:'owner',owner_id:UID}]));
    localStorage.setItem('cs_perms_v1',JSON.stringify({members:{[UID]:{role:'executive'}},defaultRole:'player'}));
    localStorage.setItem('cs_squad_v1',JSON.stringify({name:'프로세스 FC',players:[]}));
    window.PSSync={session:()=>({uid:UID}),activeWs:()=>WID,activeWsObj:()=>({id:WID,kind:'personal',role:'owner',owner_id:UID}),dataUnlocked:()=>true,keyReady:()=>true,act(){},ping(){},event(){}};
  },{UID,WID});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'/studio/board.html?fixture=3dlook');
  await page.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone);
  await page.evaluate(()=>{
    boardShowDefault();const s=captureSnap();
    const H=[[1,'GK',80,370],[2,'RB',260,160],[4,'RCB',240,300],[5,'LCB',240,440],[3,'LB',260,580],[6,'DM',400,370],[8,'RCM',470,250],[10,'LCM',470,490],[7,'RW',620,140],[9,'ST',650,370],[11,'LW',620,600]];
    const A=[[1,'GK',1030,370],[2,'RB',850,580],[4,'RCB',870,440],[5,'LCB',870,300],[3,'LB',850,160],[6,'DM',720,370],[8,'RCM',640,490],[10,'LCM',640,250],[7,'RW',500,600],[9,'ST',470,370],[11,'LW',500,140]];
    s.players=H.map(p=>({id:'h'+p[0],team:'blue',num:p[0],pos:p[1],name:'',x:p[2],y:p[3]})).concat(A.map(p=>({id:'a'+p[0],team:'red',num:p[0],pos:p[1],name:'',x:p[2],y:p[3]})));
    s.equipment=[];s.drawings=[];s.ball={x:560,y:300};loadSnap(s);
    window.__sleep=ms=>new Promise(r=>setTimeout(r,ms));
  });
  await page.evaluate(()=>__setTilt(true));
  await page.waitForFunction(()=>document.querySelectorAll('#board .ps-chip[data-shape="circle"]').length===22);
  assert.deepEqual(await page.evaluate(()=>[tokShape,captureSnap().useToken3d,PSBoardMotion.live]),['circle',true,false]);
  for(const shape of ['shirt','circle','shaper','person','circle']){
    const result=await page.evaluate(async shape=>{
      document.querySelector('#shapeSeg [data-s="'+shape+'"]').click();
      const snapshot=captureSnap();
      if(shape==="person")for(let i=0;i<50&&!PSBoardMotion.live&&!PSBoardMotion.fallback;i++)await __sleep(100);
      await __sleep(150);
      return [snapshot.useToken3d,PSBoardMotion.live||PSBoardMotion.fallback,
        document.querySelectorAll('#board .ps-chip[data-shape="'+shape+'"]').length];
    },shape);
    console.log(shape,result);
    assert.deepEqual(result,[shape!=='person',shape==='person',22]);
  }
  const restored=await page.evaluate(async()=>{
    const saved=JSON.parse(JSON.stringify(captureSnap()));
    document.querySelector('#shapeSeg [data-s="shirt"]').click();
    loadSnap(saved);
    await __sleep(1200);
    return [PSBoardMotion.live,document.querySelectorAll('#board .ps-chip[data-shape="circle"]').length];
  });
  assert.deepEqual(restored,[false,22]);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
