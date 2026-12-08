import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
try{
  const {page}=await openApp(fx,engine==='webkit'?'ipad':'desktop',{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&typeof window.makeToken==='function');
  await f.evaluate(()=>{boardShowDefault();const s=captureSnap();s.players=[{id:'color-perf-a',team:'blue',num:8,x:350,y:300},{id:'color-perf-b',team:'blue',num:9,x:480,y:300}];s.equipment=[];s.drawings=[];loadSnap(s);});
  const instrument=()=>f.evaluate(()=>{
    const c=window.__colorPerf={buildPitch:0,renderTokens:0,boardSaveLive:0,suppressedSaves:0,tokenMake:0};
    const b=buildPitch,r=renderTokens,s=boardSaveLive,m=makeToken;
    buildPitch=function(){c.buildPitch++;return b.apply(this,arguments);};
    renderTokens=function(){c.renderTokens++;return r.apply(this,arguments);};
    boardSaveLive=function(){if(window.__psBoardColorPreview)c.suppressedSaves++;else c.boardSaveLive++;return s.apply(this,arguments);};
    makeToken=function(){c.tokenMake++;return m.apply(this,arguments);};
  });
  const counts=()=>f.evaluate(()=>({...window.__colorPerf}));
  const reset=()=>f.evaluate(()=>Object.keys(window.__colorPerf).forEach(k=>window.__colorPerf[k]=0));
  const dragInput=async(locator,values)=>{
    await locator.evaluate((el,values)=>{for(const value of values){el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));}},values);
    await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  };
  const dragInputAcrossFrames=async(locator,values)=>locator.evaluate(async(el,values)=>{
    for(const value of values){el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(requestAnimationFrame);}
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  },values);

  // Player color drag: update the selected SVG token directly, with no full-board render or save loop.
  await f.evaluate(()=>{sel={type:'player',ref:state.players[0]};multiSel=[];renderTokens();updateDelUI();});
  const equip=f.locator('#equipColCustom');assert.equal(await equip.count(),1);
  await instrument();
  const tokenBefore=await f.locator('#tokenLayer [data-id="color-perf-a"]').elementHandle();
  const jerseyBefore=await f.locator('#tokenLayer [data-id="color-perf-a"] .ps-jersey').elementHandle();
  const jerseyMarkupBefore=await f.locator('#tokenLayer [data-id="color-perf-a"] .ps-jersey').evaluate(el=>el.innerHTML);
  await dragInputAcrossFrames(equip,['#112233','#223344','#334455','#445566','#556677','#667788','#778899','#8899aa']);
  assert.deepEqual(await counts(),{buildPitch:0,renderTokens:0,boardSaveLive:0,suppressedSaves:0,tokenMake:0},'continuous RGB drag updates the existing token without rebuilding or saving');
  assert.equal(await f.evaluate(token=>tokenLayer.querySelector('[data-id="color-perf-a"]')===token,tokenBefore),true,'RGB preview keeps the existing token node');
  assert.equal(await f.evaluate(jersey=>tokenLayer.querySelector('[data-id="color-perf-a"] .ps-jersey')===jersey,jerseyBefore),true,'RGB preview keeps the existing jersey nodes');
  assert.notEqual(await f.locator('#tokenLayer [data-id="color-perf-a"] .ps-jersey').evaluate(el=>el.innerHTML),jerseyMarkupBefore,'RGB preview recolors the visible jersey overlay');
  assert.equal(await f.evaluate(()=>tokenLayer.querySelector('[data-id="color-perf-a"] .tok-c').getAttribute('fill')),'#8899aa','RGB preview paints the latest selected color');
  await equip.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
  assert.deepEqual(await counts(),{buildPitch:0,renderTokens:0,boardSaveLive:1,suppressedSaves:0,tokenMake:0},'commit schedules one board save without rebuilding the token');
  assert.equal(await f.evaluate(()=>state.players[0].color),'#8899aa');

  // Team color drag updates only affected player tokens; the whole SVG and draft saver stay idle.
  await f.evaluate(()=>{delete state.players[0].color;renderTokens();});
  await reset();
  const team=f.locator('input[type="color"][data-team="blue"]').first();assert.equal(await team.count(),1);
  await dragInput(team,['#1762a0','#2873b1','#3984c2','#4a95d3']);
  assert.deepEqual(await counts(),{buildPitch:0,renderTokens:0,boardSaveLive:0,suppressedSaves:0,tokenMake:2},'only the two affected players are repainted during team color preview');
  await team.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
  assert.equal((await counts()).boardSaveLive,1,'team color commit schedules one board save');

  // Field and goalkeeper kit colors must not call the full renderer on each native color event.
  await reset();const kit=f.locator('#teamStyleMain');assert.equal(await kit.count(),1);
  await dragInput(kit,['#224466','#335577','#446688']);
  assert.deepEqual(await counts(),{buildPitch:0,renderTokens:0,boardSaveLive:0,suppressedSaves:1,tokenMake:2},'field kit preview paints its two field players only');
  await kit.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
  assert.equal((await counts()).renderTokens,1,'field kit does one full render on release');
  assert.equal((await counts()).boardSaveLive,1,'field kit saves once on release');
  await f.evaluate(()=>{state.players[1].num=1;renderTokens();document.querySelector('#teamStyleSeg [data-ts="gk"]').click();});await reset();
  await dragInput(kit,['#225588','#336699','#4477aa']);
  assert.deepEqual(await counts(),{buildPitch:0,renderTokens:0,boardSaveLive:0,suppressedSaves:1,tokenMake:1},'goalkeeper kit preview paints only its goalkeeper');
  await kit.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
  assert.equal((await counts()).renderTokens,1,'goalkeeper kit does one full render on release');
  assert.equal((await counts()).boardSaveLive,1,'goalkeeper kit saves once on release');

  // Pitch preview changes existing SVG paint only; buildPitch/renderTokens run once after release.
  await f.evaluate(()=>{window.__psToggleBoardSettings('open');document.getElementById('cmd-board-settings-pop').__psSelectTab('pitch');});
  const pitch=f.locator('#pitchColPick');await pitch.waitFor({state:'attached',timeout:10000});
  await reset();
  await dragInput(pitch,['#135724','#246835','#357946','#468a57']);
  assert.deepEqual(await counts(),{buildPitch:0,renderTokens:0,boardSaveLive:0,suppressedSaves:0,tokenMake:0},'pitch preview must not rebuild the pitch or tokens');
  assert.equal(await f.evaluate(()=>getComputedStyle(document.querySelector('#world>rect:first-child')).fill),'rgb(70, 138, 87)','the current pitch surface previews the latest color');
  await pitch.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
  const pitchCommit=await counts();assert.deepEqual([pitchCommit.buildPitch,pitchCommit.renderTokens,pitchCommit.boardSaveLive,pitchCommit.tokenMake],[1,1,1,2],'pitch release performs one full render and one effective save');assert.ok(pitchCommit.suppressedSaves>=1,'render-time saves are suppressed during the commit render');
  console.log(JSON.stringify({engine,test:'board-color-preview-performance',passed:true,player:'targeted-token',team:'targeted-tokens',pitch:'one-rebuild-on-commit'}));
}finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
