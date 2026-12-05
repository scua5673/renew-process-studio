// 보관함 «＋ 만들기» 영상 공통 틀 — runVault({name,title,pick,target,body}). 실행은 training.mjs 와 같은 환경 변수 · DBG=1 단계 화면.
import path from 'node:path';import fs from 'node:fs';
import {startFixture,openApp,SIZES} from '../../tests/fixtures/team-app.mjs';
import {recorder,build,W,H} from './rec.mjs';
export async function runVault({name,title,pick,target=27,body}){
  const out=path.resolve(process.argv[2]||'howto-'+name+'.mp4'),tmp=out.replace(/\.mp4$/,'')+'-frames',DBG=process.env.DBG;
  SIZES.desktop.ctx={viewport:{width:W,height:H},deviceScaleFactor:1};
  const fx=await startFixture(),browsers={};let code=0;
  try{const {page}=await openApp(fx,'desktop',{browsers}),origin=new URL(page.url()).origin;
    await page.evaluate(()=>document.querySelector('#appSeg [data-app="design"]').click());
    const f=await(await page.waitForSelector('#fBoard')).contentFrame();
    await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded,null,{timeout:30000});
    await page.waitForTimeout(1500);
    const shot=n=>DBG?page.screenshot({path:path.join(path.dirname(out),'dbg-'+name+'-'+n+'.png')}):0;
    const dump=async(sel)=>{if(DBG)console.log(await f.evaluate(s=>[...document.querySelectorAll(s||'button,input,select,textarea')].filter(e=>e.offsetParent&&e.getBoundingClientRect().width>0).map(e=>(e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+String(e.className).split(' ').join('.'))+':'+(e.textContent||e.placeholder||e.title||'').trim().slice(0,14)).join(' | '),sel));};
    const R=await recorder(page,tmp);
    R.cap('보관함에서 «＋ 만들기» › «'+pick+'»');await R.wait(700);
    await R.clickOn(f.locator('#dfNew'),700);await R.wait(500);
    await R.clickOn(f.locator('#vCreateChooser .vcc-item').filter({has:f.locator('.vcc-nm',{hasText:new RegExp('^'+pick+'$')})}),600);await R.wait(1200);
    // 저장 창(#pssName) — 이름을 적고 «보관함에 저장»
    const save=async(nm)=>{await R.clickOn(f.locator('#vCreateSave'));await R.wait(900);await f.locator('#pssName').waitFor();await page.keyboard.press('Control+A');await R.type(nm);await R.wait(300);
      await R.clickOn(f.locator('button:visible',{hasText:/^보관함에 저장$/}).last(),600);await R.wait(2800);await shot('saved');};
    await body({page,f,R,shot,dump,save,...R});
    const rec=await R.stop();
    const r=await build(page,rec,{out,title,target,origin});
    console.log(JSON.stringify({out,...r,real:rec.end/1000,size:fs.statSync(out).size}));
    if(!DBG)fs.rmSync(tmp,{recursive:true,force:true});
  }catch(e){console.error(e);code=1;}finally{for(const b of Object.values(browsers))await b.close();process.exit(code);}
}
