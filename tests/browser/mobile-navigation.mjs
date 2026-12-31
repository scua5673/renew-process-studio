import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,OUT,SHOTS,A,WT,WP} from '../fixtures/team-app.mjs';

// Exercise the real shell against synthetic data, with every external request blocked.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.phone.engine=engine;
SIZES.phone.ctx={...SIZES.phone.ctx,viewport:{width:390,height:844},deviceScaleFactor:1};
const fx=await startFixture(),browsers={},results=[];
// The coach home is first. Quick boards remain accessible in the classic layout.
const expected=['홈','보드','보관함','커뮤니티','팀 운영','더보기'];
let app;
async function bar(page){
  return page.locator('#appSeg button').evaluateAll(es=>es.filter(e=>e.getClientRects().length&&getComputedStyle(e).display!=='none').map(e=>{
    const r=e.getBoundingClientRect(),s=e.querySelector('span');
    return {label:s.textContent.trim(),x:r.x,y:r.y,width:r.width,height:r.height,labelFits:s.scrollWidth<=s.clientWidth+1};
  }));
}
async function verifyBar(page,label){
  await page.waitForFunction(size=>innerWidth===size.width&&innerHeight===size.height,page.viewportSize());
  const buttons=await bar(page),size=page.viewportSize();
  assert.deepEqual(buttons.map(b=>b.label),expected,label+' destinations and keyboard order');
  for(const b of buttons){
    assert.ok(b.width>=44&&b.height>=44,label+' touch target '+JSON.stringify(b));
    assert.ok(b.labelFits,label+' complete label '+b.label);
    assert.ok(b.x>=0&&b.x+b.width<=size.width+1&&b.y>size.height-110&&b.y+b.height<=size.height,label+' bottom placement '+JSON.stringify(b));
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' no horizontal overflow');
  results.push({label,buttons});
}
try{
  app=await openApp(fx,'phone',{browsers,phoneStart:true,dark:engine==='webkit'});
  const {page,logs}=app;
  assert.equal(app.browser.browserType().name(),engine);
  // Navigation measurements start after the candidate key's initial read.
  await page.waitForFunction(()=>PSSync.keyReady('cs_scout_targets_v1',PSSync.activeWs())&&PSSync.state().kind==='ok'&&!PSSync.pending().count,null,{timeout:30000});
  await page.evaluate(()=>{
    window.__navTrace=[];
    window.__navScalar=function(){const f=document.getElementById('fScout'),d=f&&f.contentDocument;return {section:window.__psTeamSection&&__psTeamSection(),app:document.body.dataset.psApp,request:f&&f.__psTeamViewRequest,pending:f&&f.__psTeamViewPending,target:f&&f.__psTeamViewTarget,childViews:d?[...d.querySelectorAll('.view.on')].map(x=>x.id):[],scoutingOn:document.querySelector('#teamBottom [data-tb="scouting"]').classList.contains('on')};};
    addEventListener('message',e=>{if(!e.data||e.data.source!=='scout'||e.data.type!=='teamViewNow')return;const record=phase=>{__navTrace.push({phase,at:performance.now(),view:e.data.view,probe:e.data.fixtureProbe,...__navScalar()});if(__navTrace.length>64)__navTrace.shift();};record('before-message');queueMicrotask(()=>record('after-message'));},true);
  });
  const nav=key=>page.locator('#appSeg '+key);
  const team=page.locator('#appSeg [data-team-hub]'),more=nav('#psMoreBtn');
  for(const width of [320,390,430,767]){
    await page.setViewportSize({width,height:844});
    await team.click();
    await page.waitForFunction(()=>document.body.classList.contains('ps-team-open'));
    await verifyBar(page,'team-'+width);
    const row=await page.locator('#teamBottom').evaluate(e=>({y:e.getBoundingClientRect().y,height:e.getBoundingClientRect().height,position:getComputedStyle(e).position}));
    assert.equal(row.position,'static','team destinations sit above content');
    assert.ok(row.y<180&&row.height>=44,'team row remains near top '+JSON.stringify(row));
    await page.locator('#teamBottom [data-tb="players"]').click();
    await verifyBar(page,'players-'+width);
    const teamButtons=await page.locator('#teamBottom>button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect(),label=e.querySelector('span');return{key:e.dataset.tb,width:r.width,height:r.height,y:r.y,labelFits:label.scrollWidth<=label.clientWidth+1};}));
    assert.deepEqual(teamButtons.map(b=>b.key),['today','match','training','players','scouting','idp','more']);
    assert.ok(teamButtons.every(b=>b.width>=43.5&&b.height>=44&&b.labelFits),'seven complete labels and touch targets at '+width+' '+JSON.stringify(teamButtons));
    assert.equal(new Set(teamButtons.map(b=>Math.round(b.y))).size,1,'all team shortcuts stay on one row');
    await page.locator('#teamBottom [data-tb="scouting"]').click();
    const scoutFrame=await (await page.locator('#fScout').elementHandle()).contentFrame();
    await scoutFrame.locator('#pwScout .pw-depth-pitch').waitFor();
    const scoutingOn=await page.locator('#teamBottom [data-tb="scouting"]').evaluate(e=>e.classList.contains('on'));
    if(!scoutingOn){const observed=await page.evaluate(()=>({state:__navScalar(),trace:__navTrace})).catch(e=>({observationError:e.name}));fs.writeFileSync(path.join(OUT,'navigation-failure-'+width+'.json'),JSON.stringify({engine,width,scoutingOn,observed},null,2));}
    assert.equal(scoutingOn,true,'scouting shortcut follows active view');
    assert.equal(await page.locator('#teamBottom [data-tb="more"]').evaluate(e=>e.classList.contains('on')),false,'More does not select with scouting');
    assert.equal(await page.locator('#teamMoreSheet').isVisible(),false,'shortcut does not require the More sheet');
    // A notification queued by an older child view must not roll back the
    // current shortcut, even after the latest parent request has been sent.
    await scoutFrame.evaluate(probe=>parent.postMessage({source:'scout',type:'teamViewNow',view:'team',fixtureProbe:probe},'*'),width);
    await page.waitForFunction(probe=>__navTrace.at(-1).phase==='after-message'&&__navTrace.at(-1).probe===probe,width);
    assert.equal(await page.locator('#teamBottom [data-tb="scouting"]').evaluate(e=>e.classList.contains('on')),true,'late team notification preserves current scouting selection');
    if(width===320||width===390)await page.screenshot({path:path.join(SHOTS,'team-scout-'+width+'.png')});

    await nav('[data-app="community"]').click();
    await page.waitForFunction(()=>document.body.dataset.psApp==='community'&&!document.body.classList.contains('ps-team-open'));
    await verifyBar(page,'community-'+width);
    if(width===390){await page.waitForTimeout(1000);await page.screenshot({path:path.join(SHOTS,'community.png')});}
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('[data-app="learning"],[data-tb-app="learning"]').count(),0,'no Learning entry point in the shell');
  // An old deep link or resume record still lands on the board without an error.
  await page.evaluate(()=>window.__psShowApp('learning'));
  await page.waitForFunction(()=>document.body.dataset.psApp==='board');
  await page.locator('#studioRibbon button').first().click();
  const widths=(await bar(page)).map(b=>Math.round(b.width));
  assert.ok(Math.max(...widths)-Math.min(...widths)<=1,'five equal columns '+JSON.stringify(widths));
  for(const [selector,appName] of [['#psTrainBtn','design'],['[data-app="board"]:not([data-train])','board']]){
    await nav(selector).click();
    await page.waitForFunction(name=>document.body.dataset.psApp===name,appName);
    assert.equal(await nav(selector).getAttribute('aria-current'),'page',appName+' selection');
    if(appName==='board'){
      await page.locator('#studioRibbon button[aria-label="뒤로가기"]').click();
      await page.locator('#appSeg').waitFor({state:'visible'});
    }
    await verifyBar(page,appName);
  }
  await team.click();
  await page.locator('#teamBottom [data-tb="more"]').click();
  assert.equal(await page.locator('#teamMoreSheet').isVisible(),true);
  await more.click();
  assert.equal(await page.locator('#teamMoreSheet').isVisible(),false,'only one menu is open');
  assert.equal(await page.locator('#appMoreSheet').isVisible(),true,'global more works inside team');
  await page.locator('#teamBottom [data-tb="training"]').click();
  assert.equal(await page.locator('#appMoreSheet').isVisible(),false,'team navigation closes global more');
  await more.click();
  assert.equal(await page.locator('#appMoreSheet [data-am-nav="idp"]').isVisible(),false);
  await more.click();
  await page.locator('#teamBottom [data-tb="idp"]').click();
  await page.waitForFunction(()=>document.body.dataset.psApp==='idp');
  assert.equal(await page.evaluate(()=>document.body.classList.contains('ps-team-open')),true,'coach IDP retains the team route');
  assert.equal(await team.getAttribute('aria-current'),'page');
  await verifyBar(page,'team-idp');
  await team.click();
  await page.waitForTimeout(1000);
  await page.screenshot({path:path.join(SHOTS,'team.png')});

  // Breakpoint changes restore original desktop order, without the team coach IDP shortcut.
  await page.setViewportSize({width:1100,height:820});
  await page.waitForFunction(()=>!document.body.classList.contains('ps-mobile-six'));
  assert.deepEqual((await bar(page)).map(b=>b.label),['홈','보드','훈련 설계','보관함','팀 운영','커뮤니티']);
  assert.equal(await page.locator('#teamBottom').isVisible(),false);
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.body.classList.contains('ps-mobile-six'));
  await verifyBar(page,'return-to-phone');

  // Change the synthetic role, not just the CSS class: the live role refresh
  // legitimately removes a manually added player class from an executive.
  const permissions=fx.db.get(WT+'|cs_perms_v1'),originalPermissions=permissions.v;
  const originalWorkspaces=await page.evaluate(()=>localStorage.getItem('ps_ws_list'));
  const playerPermissions=JSON.parse(originalPermissions);playerPermissions.members[A].role='player';
  async function setRole(raw,player=false){
    permissions.v=raw;
    await page.evaluate(({raw,player,originalWorkspaces,wid})=>{
      const workspaces=JSON.parse(originalWorkspaces);
      if(player)workspaces.find(w=>w.id===wid).role='member';
      localStorage.setItem('ps_ws_list',JSON.stringify(workspaces));
      localStorage.setItem('cs_perms_v1',raw);dispatchEvent(new CustomEvent('ps-sync-state'));
    },{raw,player,originalWorkspaces,wid:WT});
  }
  await setRole(JSON.stringify(playerPermissions),true);
  await page.locator('body.ps-player-idp-only').waitFor();
  await page.waitForFunction(()=>!document.body.classList.contains('ps-mobile-six'));
  assert.equal(await page.locator('#appSeg').isVisible(),false);
  await setRole(originalPermissions);
  await page.waitForFunction(()=>!document.body.classList.contains('ps-player-idp-only'));
  await page.waitForFunction(()=>document.body.classList.contains('ps-mobile-six'));
  await verifyBar(page,'return-from-player-shell');

  // Personal IDP is represented by More; team IDP above must not be bypassed.
  await page.evaluate(wid=>localStorage.setItem('ps_active_ws',wid),WP);
  await page.reload();
  await page.waitForFunction(wid=>window.PSSync&&PSSync.activeWs()===wid&&!document.body.classList.contains('ps-booting'),WP);
  await more.click();await page.locator('#appMoreSheet [data-am-nav="idp"]').click();
  await page.waitForFunction(()=>document.body.dataset.psApp==='idp'&&!document.body.classList.contains('ps-team-open'));
  assert.equal(await more.getAttribute('aria-current'),'page');
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[],'no runtime errors');

  const guest=await openApp(fx,'phone',{browsers,guest:true,phoneStart:true});
  await guest.page.locator('#appSeg [data-app="community"]').click();
  await guest.page.waitForFunction(()=>document.body.dataset.psApp==='community');
  await verifyBar(guest.page,'guest-community');
  assert.equal(await guest.page.evaluate(()=>window.PSSync.session()),null,'community remains available without signing in');
  fs.writeFileSync(path.join(OUT,'mobile-navigation.json'),JSON.stringify({engine,passed:true,results},null,2));
  console.log(JSON.stringify({engine,passed:true,checks:results.length}));
}catch(error){
  if(app){await app.page.screenshot({path:path.join(SHOTS,'failure.png')}).catch(()=>{});const geometry=await app.page.evaluate(()=>({innerWidth,innerHeight,viewport:visualViewport&&{width:visualViewport.width,height:visualViewport.height,scale:visualViewport.scale},overflow:[...document.body.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth}).slice(0,15).map(e=>({tag:e.tagName,id:e.id,class:e.className,width:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right}))}));const readiness=await app.page.evaluate(()=>{const w=document.getElementById('fScout')?.contentWindow,s=window.PSSync,c=w?.scStore?.();let check;try{c?.check();check={ok:true};}catch(e){check={ok:false,code:e.psCode,message:e.message};}return {timeOrigin:performance.timeOrigin,section:window.__psTeamSection?.(),booting:document.body.classList.contains('ps-booting'),unlocked:s?.dataUnlocked(),sync:s?.state(),pending:s?.pending(),targetReady:s?.keyReady('cs_scout_targets_v1',s?.activeWs()),scoutPreparing:!!w?.scPreparing,client:c?{verified:c.state.verified,hasDoc:!!c.state.doc,rawMatches:c.state.raw===w.localStorage.getItem('cs_scout_targets_v1'),check}:null,trace:window.__navTrace||[]};}).catch(e=>({observationError:e.message}));fs.writeFileSync(path.join(OUT,'failure.json'),JSON.stringify({error:String(error),geometry,readiness,logs:app.logs,results},null,2));}
  throw error;
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
