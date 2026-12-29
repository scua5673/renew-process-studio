import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {startFixture,openApp,root} from '../fixtures/team-app.mjs';

const require=createRequire(import.meta.url);
const T=require('../../studio/community-training.js');
const fx=await startFixture(),browsers={};
const mode=process.env.PS_BROWSER_ENGINE==='webkit'?'ipad':'desktop';
const out=process.env.PS_COMMUNITY_OUTPUT||path.join(root,'test-results/community-sessions');
fs.mkdirSync(out,{recursive:true});
try{
  const {page,context}=await openApp(fx,mode,{browsers,oneWindow:true,csp:true});
  await page.setViewportSize(mode==='ipad'?{width:1100,height:820}:{width:1440,height:900});
  page.setDefaultTimeout(13000);
  const official=T.catalog.posts[0];
  const fixture=require('../../studio/packs/03.json').drills[0];
  const row={id:official.id,owner:T.catalog.owner,title:'공간을 여는 지원 훈련',summary:'가상 훈련',cat:'bp',age:'성인',minutes:fixture.minutes,thumb:''};
  let offline=true;
  await context.route('**/rest/v1/ps_community**',r=>{
    const u=new URL(r.request().url());
    if(u.searchParams.get('id')?.startsWith('in.(')&&offline)return r.fulfill({status:503});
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
  async function play(v){
    const btns=v.locator('#commPlayControls button');
    const p=await v.evaluate(()=>[state.ball.x,state.ball.y]);
    await btns.first().click();
    await v.waitForFunction(p=>animPlaying&&Math.hypot(state.ball.x-p[0],state.ball.y-p[1])>2,p);
    await btns.nth(1).click();
    assert.equal(await v.evaluate(()=>animPlaying),false);
    await btns.nth(2).click();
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
  try{
    await c.click('#prTabLibrary');await c.click('#prTabTraining');
    await c.waitForSelector('.pt-empty button');
    offline=false;
    await c.click('.pt-empty button');
    await c.waitForSelector('.pt-training');
    await c.fill('#commSearch','찾을수없는가상문구');
    await c.waitForSelector('.pt-empty');
    await c.fill('#commSearch','');
    await c.click('.pt-training .field-open');
    await opened();
    await shot('process');
    await save(official.id);
    await c.locator('#ctCategory').selectOption('club');
    await c.fill('#commSearch','PS010');
    await c.click('.pt-club-card .field-open');
    const v=await opened();
    await play(v);await shot('club');
    await save('club-PS010');
    await c.click('#prTabIdeas');
    await c.fill('#commSearch','5v2 8v5');
    await c.click('.idea-practice .field-open');
    await opened();await shot('idea');
    const keep=await save('practice-002');
    assert.equal(keep.parts[0][0],13);
    assert.ok(keep.ids.length>=3);
    console.log(mode,'training retry, empty, group, club and idea saved',keep.ids.length);
    await c.fill('#commSearch','');await c.click('#prTabFifa');
    for(const id of ['006','007']){
      assert.equal(await c.locator('#practiceKinds').isVisible(),false);
      const m=require('../../studio/fifa-packs/'+id+'.json').drills[0],card=c.locator('[data-course-key="fifa-'+id+'"]');
      await card.locator('.field-open').click();
      await c.waitForSelector('#cvFrame[src*="fifa-'+id+'"]:not([aria-busy])');
      await c.waitForSelector('#prCvTabs button:nth-child(4)');
      const tabs=c.locator('#prCvTabs button');
      assert.equal(await tabs.count(),4);
      assert.match(await button.innerText(),/전체 4단계/);
      assert.equal(await c.locator('.ct-caption a').getAttribute('href'),m.fifa.url);
      for(let i=0;i<4;i++){
        const t=m.trainings[i];
        if(i){
          await c.click('#cd-tab-coaching');
          await tabs.nth(i-1).focus();await tabs.nth(i-1).press('ArrowRight');
          assert.equal(await c.evaluate(()=>document.activeElement?.getAttribute('aria-pressed')),'true');
          assert.equal(await c.locator('#cd-tab-coaching').getAttribute('aria-selected'),'true');
          await c.click('#cd-tab-description');
        }
        const f=await opened();
        assert.equal(await tabs.nth(i).getAttribute('aria-pressed'),'true');
        assert.deepEqual(await f.evaluate(()=>[state.players.length,anim.frames.length]),[t.snap.players.length,t.frames.length]);
        assert.ok((await c.locator('.ct-prep').innerText()).includes(t.setup.split('\n').at(-1)));
        assert.ok((await c.locator('#cd-panel-coaching').textContent()).includes(t.coaching.slice(0,12)));
        assert.equal(await c.locator('.cv-shell').evaluate(el=>el.scrollWidth<=el.clientWidth+2),true);
        await c.locator('.cv-shell').evaluate(el=>el.scrollTop=0);
        if(i===0)await page.waitForTimeout(1700);
        await shot(id+'-'+(i+1));
        await play(f);
        const slider=f.locator('#commPlayControls input');
        await slider.evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input'))});
        assert.ok((await c.locator('.ct-cue').textContent()).includes(t.frames.at(-1).cap));
        console.log(mode,id,i+1,t.snap.players.length,t.frames.length,'play pause stop');
      }
      const saved=await save('fifa-'+id);
      assert.ok(keep.ids.every(k=>saved.ids.includes(k)),'previous copies retained');
      assert.equal(saved.source.url,m.fifa.url);
      assert.deepEqual(saved.parts,m.trainings.map(t=>[t.snap.players.length,t.frames.length,t.minutes,true,true]));
    }
    const last=await c.locator('#prCvTabs button').last();
    await last.press('Home');
    await opened();
    assert.match(await c.locator('.ct-prep').innerText(),/9번/);
    console.log(mode,'all stages saved, source links and previous copies preserved');
    await context.route('**/studio/fifa-packs/008.json*',r=>r.fulfill({status:503}),{times:1});
    const next=c.locator('[data-course-key="fifa-008"]');
    await next.locator('.field-open').click();
    await next.locator('[role=status]').waitFor();
    await next.locator('.field-open').click();
    await c.waitForSelector('#cvFrame[src*="fifa-008"]:not([aria-busy])');
    await c.locator('#prCvTabs button').nth(1).click();
    await opened();
    assert.match(await c.locator('.ct-info').innerText(),/원문에 4부.*3단계/s);
    assert.match(await c.locator('.ct-info').innerText(),/반복 시간/);
    await shot('review');
    console.log(mode,'retry and source warning verified');
  }catch(e){await shot('error');throw e}
  await context.close();
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
