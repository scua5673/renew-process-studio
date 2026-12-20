import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pw,root} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH||pw.chromium.executablePath()}:{})});
const origin='https://dialogs.invalid';
try {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    const file=path.resolve(root,'.'+url.pathname);
    if(url.origin!==origin||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
    return route.fulfill({path:file});
  });
  for (const name of ['process','gamemodel','note']){
    const page=await context.newPage();
    await page.goto(origin+'/studio/'+name+'.html',{waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      window.answers=[];
      window.psConfirm('테스트 <문자>',()=>answers.push(true),()=>answers.push(false));
    });
    const dialog=page.getByRole('dialog',{name:'테스트 <문자>',exact:true});
    await dialog.getByRole('button',{name:'확인',exact:true}).click({timeout:5000});
    assert.equal(await dialog.count(),0);
    await page.setViewportSize({width:375,height:812});
    await page.evaluate(()=>{
      document.body.classList.add('fmdark');
      window.psPrompt('훈련 이름','기존 제목',v=>answers.push(v),()=>answers.push(false));
    });
    const input=page.getByRole('textbox',{name:'훈련 이름',exact:true});
    assert.equal(await input.inputValue({timeout:5000}),'기존 제목');
    await input.fill('패스 훈련');
    await input.press('Enter');
    await page.evaluate(()=>window.psConfirm('취소하기',()=>answers.push(true),()=>answers.push(false)));
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>answers),[true,'패스 훈련',false]);
    assert.equal(await page.getByRole('dialog',{name:'취소하기'}).count(),0);
    if(name==='process')assert.equal(await page.evaluate(()=>typeof __psShrinkImg==='function'&&typeof toast==='function'),true);
    await page.close();
    console.log(engine,name,'confirm/prompt ok');
  }
}finally{await browser.close();}
