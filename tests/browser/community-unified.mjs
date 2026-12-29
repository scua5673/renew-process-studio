import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {startFixture,openApp,root} from '../fixtures/team-app.mjs';

const require=createRequire(import.meta.url);
const T=require('../../studio/community-training.js');
const fx=await startFixture(),browsers={};
const mode=process.env.PS_PHONE?'phone':process.env.PS_BROWSER_ENGINE==='webkit'?'ipad':'desktop';
const out=process.env.PS_COMMUNITY_OUTPUT||path.join(root,'test-results/community-sessions');
fs.mkdirSync(out,{recursive:true});
try{
  const {page,context}=await openApp(fx,mode,{browsers,oneWindow:true,csp:true});
  await page.setViewportSize(mode==='phone'?{width:375,height:812}:mode==='ipad'?{width:1100,height:820}:{width:1440,height:900});
  page.setDefaultTimeout(13000);
  const official=T.catalog.posts[0];
  const fixture=require('../../studio/packs/03.json').drills[0];
  const row={id:official.id,owner:T.catalog.owner,title:'공간을 여는 지원 훈련',summary:'패스 훈련',cat:'bp',age:'성인',minutes:fixture.minutes,thumb:fs.readFileSync(path.join(root,'studio/packs/thumbs/03-1.svg'),'utf8')};

  await context.route('**/rest/v1/ps_community**',r=>{
    const u=new URL(r.request().url());

    return r.fulfill({json:u.searchParams.get('id')==='eq.'+row.id?[{item:fixture}]:u.searchParams.get('id')?.startsWith('in.(')?[row]:[]});
  });
  await page.evaluate(()=>window.__psShowApp('community'));
  const c=await(await page.waitForSelector('#fComm')).contentFrame();
  const shot=name=>page.screenshot({path:path.join(out,mode+'-'+name+'.jpg'),type:'jpeg',quality:91});
  const button=c.locator('#cdCopy');
  async function opened(){
    await c.waitForSelector('#cvMask.ct-reader.on #cvFrame[src]:not([aria-busy])');
    const v=await(await c.locator('#cvFrame').elementHandle()).contentFrame();
    await v.waitForSelector('body.comm-viewing #commPlayControls');
    return v;
  }
  async function save(id){
    await button.click();
    await c.waitForFunction(()=>document.querySelector('#cdCopy').textContent.includes('담겼어요'));
    const snapshot=await c.evaluate(async id=>{
      const lib=JSON.parse((await window.storage.get('cs_drill_lib_v1')).value);
      const d=lib.find(x=>x.srcComm?.id===id);
      return {ids:lib.map(x=>x.libId),source:d?.srcComm,parts:d?.trainings?.map(t=>[t.snap.players.length,t.frames?.length,t.minutes,t.method?.length>0,t.setup?.length>0])};
    },id);
    assert.ok(snapshot.source?.id,JSON.stringify(snapshot));
    return snapshot;
  }
  const errors=[];page.on('pageerror',e=>errors.push(e.message));

  await c.click('#prTabLibrary');
  await c.waitForSelector('[data-library-key="FIFA:fifa-006"]');
  await c.waitForSelector('[data-library-key="PROCESS:'+row.id+'"]');
  await c.waitForSelector('[data-library-key="IDEA:practice-002"]');
  console.log('loaded',await c.locator('#commCount').innerText());
  const keys=await c.locator('[data-library-key]').evaluateAll(nodes=>nodes.map(n=>n.dataset.libraryKey));
  assert.equal(keys.length,new Set(keys).size);
  assert.equal(await c.locator('#grid .lib-source').count(),keys.length);
  assert.equal(await c.locator('#grid .cc-coach').count(),0);
  assert.ok(await c.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#csCatalog').scrollWidth<=document.querySelector('#csCatalog').clientWidth+1));
  if(mode!=='phone')await opened();
  await shot('unified');
  await c.fill('#commSearch','패스');
  assert.deepEqual(new Set(await c.locator('#grid .lib-source').allTextContents()),new Set(['IDEA','PROCESS','FIFA']));
  console.log('pass',await c.locator('#commCount').innerText());
  await c.fill('#commSearch','');
  if(mode==='phone')await c.click('#commTopics summary');
  await c.selectOption('#libTime','20');
  assert.equal(await c.locator('[data-library-key="FIFA:fifa-006"]').count(),0);
  await c.click('#libReset');
  if(mode==='phone')await c.click('#commTopics summary');
  await c.fill('#commSearch','PS010');
  assert.equal(await c.locator('.field-card').count(),1);
  await c.fill('#commSearch','패스와 받기의 구조');
  await c.click('[data-course-key="fifa-006"] .field-open');
  await opened();
  assert.equal((await save('fifa-006')).parts.length,4);
  if(mode==='phone')await c.click('#csList');
  await c.click('#prTabFifa');
  if(mode==='phone')await c.click('#commTopics summary');
  assert.equal(await c.inputValue('#commSearch'),'패스와 받기의 구조');
  await c.click('#libReset');
  await c.click('#prTabLibrary');
  await c.selectOption('#libFormat','session');
  assert.equal(await c.locator('[data-library-key="IDEA:practice-002"]').count(),0);
  assert.ok(await c.locator('[data-library-key="FIFA:fifa-006"]').count());
  await c.selectOption('#libLevel','elite');
  assert.equal(await c.locator('[data-library-key^="PROCESS:"]').count(),0);
  await c.click('#libReset');
  await c.click('#prTabMember');
  assert.equal(await c.locator('[data-library-key]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('OK',mode);await context.close();
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
