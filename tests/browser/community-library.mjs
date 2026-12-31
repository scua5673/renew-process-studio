import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp,root} from '../fixtures/team-app.mjs';

// The real bundled catalogs in the real shell, using synthetic auth and a local API.
const out=process.env.PS_COMMUNITY_OUTPUT||path.join(root,'test-results/community-library');
fs.mkdirSync(out,{recursive:true});
const index=JSON.parse(fs.readFileSync(path.join(root,'studio/letters/index.json'),'utf8'));
const fx=await startFixture(),browsers={},report=[];
try{
  for(const mode of [{size:'desktop',width:1280,height:900,dark:true},{size:'ipad',width:1100,height:820,dark:false},{size:'phone',width:320,height:812,dark:false},{size:'phone',width:375,height:812,dark:false},{size:'phone',width:393,height:852,dark:true}]){
    const {page,context,logs}=await openApp(fx,mode.size,{dark:mode.dark,browsers});
    await page.setViewportSize({width:mode.width,height:mode.height});
    await page.locator('#appSeg button[data-app="community"]').click();
    const c=await (await page.waitForSelector('#fComm',{state:'attached'})).contentFrame();
    await c.click('#prTabRead');await c.click('#readingLibrary #more');await c.click('#prTabProc');
    await c.waitForSelector('.pl-row');
    assert.equal(await c.locator('.pl-row').count(),index.issues.length,'every prepared letter is shown');
    const geometry=await c.evaluate(()=>{
      const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const q=document.getElementById('commSearch'),st=getComputedStyle(q);
      return {vw:innerWidth,doc:document.documentElement.scrollWidth,grid:box('#grid'),card:box('.pl-row'),tabs:box('#prSeg'),search:box('#commSearch'),sourceButtons:[...document.querySelectorAll('#prSeg button')].map(e=>{const r=e.getBoundingClientRect();const b=getComputedStyle(e,'::before'),g=document.createRange();g.selectNodeContents(e);const q=g.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,height:r.height,width:r.width,hit:r.width-(parseFloat(b.left)||0)-(parseFloat(b.right)||0),text:[q.left,q.right],overflow:(q.right-q.left)>e.clientWidth+1};}),title:box('#clTitle'),font:st.fontSize,columns:getComputedStyle(document.querySelector('.pl-list')).gridTemplateColumns.split(' ').length};
    });
    assert.equal(geometry.doc,geometry.vw,'no horizontal document overflow');
    assert.ok(geometry.tabs.left>=0&&geometry.tabs.right<=geometry.vw+1,'source tabs fit');
    assert.ok(geometry.search.top>=geometry.tabs.bottom,'search follows the five tabs');
    assert.equal(geometry.sourceButtons.length,5);
    for(const button of geometry.sourceButtons)assert.ok(button.left>=0&&button.right<=geometry.vw&&button.hit>=43.9&&button.height>=44&&!button.overflow,'every source remains readable and tappable: '+JSON.stringify(button));
    assert.equal(new Set(geometry.sourceButtons.map(b=>b.top)).size,1,'all five tabs fit in one row');
    assert.ok(geometry.card.width>=Math.max(220,geometry.grid.width-1),'letter cards retain enough width for natural titles');
    assert.equal(geometry.columns,1,'one vertical catalog beside the reader');
    if(mode.size==='phone')assert.equal(geometry.font,'16px','phone input does not trigger Safari zoom');
    await c.locator('[data-letter="30"]').evaluate(card=>card.scrollIntoView({block:'start'}));
    await c.waitForFunction(()=>document.getElementById('csCatalog').scrollTop>300);
    const pinned=await c.evaluate(()=>{
      const header=document.getElementById('commHeader');
      const tab=document.getElementById('prTabField');
      const box=tab.getBoundingClientRect();
      const hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
      return {top:header.getBoundingClientRect().top,bottom:header.getBoundingClientRect().bottom,title:document.getElementById('clTitle').getBoundingClientRect().top,
        target:document.querySelector('[data-letter="30"]').getBoundingClientRect().top,canSwitch:tab.contains(hit),search:document.getElementById('commSearch').getBoundingClientRect().bottom};
    });
    assert.ok(Math.abs(pinned.top)<1&&pinned.title>=0&&pinned.canSwitch,'the community title and tabs stay above the scrolled content');
    assert.ok(pinned.target>=pinned.bottom-1,'jumped-to content clears the header');
    assert.ok(pinned.search<pinned.top,'the search and submenus leave room for reading');
    await c.evaluate(()=>document.getElementById('csCatalog').scrollTop=0);
    await page.screenshot({path:path.join(out,`${mode.size}-${mode.width}-${mode.dark?'dark':'light'}.png`)});
    await c.locator('#commSearch').fill('__없는_훈련_검증__');
    await c.waitForSelector('#grid .pl-status');
    assert.equal(await c.locator('.pl-row').count(),0,'search actually filters the catalog');
    await c.locator('#commSearch').fill('');
    await c.waitForSelector('.pl-row');
    assert.equal(await c.locator('.pl-row').count(),index.issues.length,'clearing search restores catalog');
    await c.locator('#plOrder').selectOption('old');
    assert.equal(await c.locator('.pl-row').first().getAttribute('data-letter'),'1');
    await c.locator('[data-letter="3"]').click();await c.waitForSelector('[data-letter-reader="3"]');
    assert.equal(await c.evaluate(()=>document.documentElement.scrollWidth),geometry.vw,'reader does not overflow');
    const area=await c.evaluate(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      return {list:rect('csCatalog').right,detail:rect('csPane').left,width:rect('csPane').width,buttons:document.querySelectorAll('.cs-films-nav button').length};
    });
    assert.equal(area.buttons,3);
    assert.match(await c.locator('#csDetail video').getAttribute('src'),/\/media\/issue-03\/ex1\.mp4$/);
    if(mode.size==='phone'){
      assert.ok(area.list===0&&area.width>=geometry.vw-22);
      await c.click('#csList');
      assert.equal(await c.locator('#csCatalog').isVisible(),true);
      await c.click('[data-letter="3"]');
    }else{
      assert.ok(area.detail>area.list && area.width>area.list,'catalog stays on the left');
      await c.click('#csNext');await c.waitForSelector('[data-letter-reader="4"]');
      assert.equal(await c.locator('.pl-row[aria-current=true]').getAttribute('data-letter'),'4');
      await c.click('#csPrev');await c.waitForSelector('[data-letter-reader="3"]');
    }
    await c.click('.cs-films-nav button:nth-child(2)');
    assert.match(await c.locator('#csDetail video').getAttribute('src'),/\/ex2\.mp4$/);
    await page.screenshot({path:path.join(out,`reader-${mode.size}-${mode.width}-${mode.dark?'dark':'light'}.png`)});
    await c.locator('[data-letter-jump="pl-training"]').click();
    assert.equal(await c.locator('.pl-play').count(),3);
    await page.screenshot({path:path.join(out,`training-${mode.size}-${mode.width}-${mode.dark?'dark':'light'}.png`)});
    await c.locator('[data-letter-back]').first().click();await c.waitForSelector('[data-letter="3"] .pl-read');
    assert.equal(await c.locator('[data-letter="1"] .pl-read').count(),0);
    assert.equal(await c.evaluate(()=>document.documentElement.scrollWidth),geometry.vw,'read badges fit at every size');
    await page.screenshot({path:path.join(out,`read-${mode.size}-${mode.width}-${mode.dark?'dark':'light'}.png`)});
    await c.locator('#prTabField').click();
    const sources=await c.locator('#commFieldSource button').evaluateAll(buttons=>buttons.map(button=>{
      const box=button.getBoundingClientRect();
      return {width:box.width,height:box.height,left:box.left,right:box.right,bottom:box.bottom};
    }));
    const fieldSearch=await c.locator('#commSearch').evaluate(input=>input.getBoundingClientRect().top);
    assert.equal(sources.length,2,'the sources are directly accessible');
    for(const source of sources)assert.ok(source.width>=44&&source.height>=44&&source.left>=0&&source.right<=geometry.vw+1&&source.bottom<=fieldSearch,'source fits above search: '+JSON.stringify(source));
    await c.locator('#upBtn').click();
    await c.waitForSelector('#upMenu:not([hidden])');
    const menu=await c.locator('#upMenu').evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,vw:innerWidth,vh:innerHeight};});
    assert.ok(menu.left>=0&&menu.right<=menu.vw&&menu.top>=0&&menu.bottom<=menu.vh,'sharing menu stays inside the viewport: '+JSON.stringify({mode,menu}));
    await c.locator('#upBtn').click();
    if(mode.size==='phone'){
      await c.click('#prTabLibrary');await c.click('#prTabFifa');await c.locator('.fi-card').first().waitFor();
      assert.equal(await c.locator('#commTopics').evaluate(e=>e.open),false,'phone topic filters start collapsed');
      await c.locator('#commTopics summary').click();
      assert.equal(await c.locator('#txBar').isVisible(),true,'topic filters remain available');
      await c.locator('#commTopics summary').click();
      await c.locator('#prTabField').click();
      await c.locator('#commFiltBtn').click();await c.locator('#commFiltSheet:not([hidden])').waitFor();
      await c.locator('#commFiltSheet .ps-fsheet-x').click();
      await page.setViewportSize({width:1100,height:mode.height});
      await c.waitForFunction(()=>!document.getElementById('commFiltBtn'));
      assert.equal(await c.locator('#commSearch').evaluate(e=>e.parentElement.id),'csSearch','search stays in the catalog after widening');
      assert.equal(await c.locator('#commTopics').evaluate(e=>e.open),false,'topic controls leave room for the list');
    }
    const errors=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
    assert.deepEqual(errors,[],'no page errors');
    report.push({...mode,...geometry,menu});
    await context.close();
  }
  fs.writeFileSync(path.join(out,'responsive-report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:true,widths:report.map(r=>r.width),letters:index.issues.length,report}));
}catch(e){console.error(e);throw e;}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
