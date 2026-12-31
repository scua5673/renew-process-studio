import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:1440,height:960},deviceScaleFactor:1};
try{
  const {page,context,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true});
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>console.log(e.stack?.slice(0,270)));
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.locator('#psWorkTabs .workDoc').waitFor();
  const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
  await f.evaluate(()=>{
    applyFormationTo('blue','433');applyFormationTo('red','442');
    const team=state.players.filter(p=>p.team==='blue');
    const [keeper,passer,outlet]=team;
    Object.assign(keeper,{num:1,pos:'GK',x:75,y:370,motion3d:{clip:'diveHigh'}});
    Object.assign(passer,{num:2,pos:'CB',x:208,y:419});
    Object.assign(outlet,{num:3,pos:'RB',x:270,y:185});
    const snap=player=>({...captureSnap(),ball:{x:player.x+4,y:player.y}});
    anim.frames=[passer,keeper,outlet].map(p=>({snap:snap(p),dur:1.5,curves:{}}));
    animActive=0;state.ball={...anim.frames[0].snap.ball};
    document.getElementById('animBar').classList.add('on');
    renderTokens();
  });
  await f.evaluate(()=>{
    const pages=[{}];
    for(const dir of [-1,1]){
      const players=[{id:70,num:9,team:'blue',x:555+dir*355,y:370,pos:'ST'},
        {id:71,num:1,team:'red',x:555+dir*499,y:370,pos:'GK'}];
      const frames=[{x:players[0].x,y:370},{x:555+dir*528,y:389}].map(ball=>({
        snap:{players,ball,pitchSpec:'fifa'},dur:1.3
      }));
      pages.push({name:'<b>test</b>',anim:{frames}})
    }
    window.__psPages.pg=()=>pages;
  });
  const snapshot=()=>f.evaluate(()=>JSON.stringify([anim.frames,state.players,state.ball,animActive]));
  await page.waitForTimeout(1000);
  const before=await snapshot();
  const open=async()=>{
    await f.locator('#motionBroadcast').click();
    const replay=await (await f.locator('#psBoardReplay iframe').elementHandle()).contentFrame();
    await replay.waitForFunction(()=>typeof plan==='object'&&!!plan||document.querySelector('#status')?.textContent.includes('없습니다'),null,{timeout:30000});
    return replay
  };
  const r=await open();
  console.log(engine,await r.locator('#status').textContent());
  assert.equal(await r.locator('#status').isVisible(),false);
  const check=await r.evaluate(()=>{
    const k=plan.keys[1],f=stage.tick(k.time),p=stage.actors[k.player];
    const feet=p.legs.map(l=>l.foot.localToWorld(V(0,-.04,.15)).distanceTo(f.ball));
    return {players:plan.rows.length,backpass:k.backpass,launch:k.launch,saves:plan.saves.length,feet,hip:p.hip.getWorldPosition(V()).y}
  });
  console.log(engine,check);
  assert.equal(check.players,22);assert.ok(check.backpass&&check.launch);
  assert.equal(check.saves,0);assert.ok(check.hip>.65&&Math.min(...check.feet)<.28);
  await r.locator('#receive').click();
  await r.locator('[data-view=study]').click();
  await page.screenshot({path:SHOTS+'/replay-'+engine+'.png'});
  for(const view of ['wide','tactic','all','close','eye','live'])await r.locator('[data-view='+view+']').click();
  await r.locator('[data-clock="0"]').click();
  assert.equal(await r.evaluate(()=>plan.keys[1].time),1.5);
  await r.locator('[data-clock="1"]').click();
  await r.locator('#restart').click();
  await r.locator('[data-speed=".25"]').click();
  await r.locator('#play').click();
  await r.waitForFunction(()=>now>0&&speed===.25);
  for(const i of [1,2]){
    await r.locator('[data-page="'+i+'"]').click();
    assert.equal(await r.locator('#pageName').textContent(),'<b>test</b>');
    assert.equal(await r.locator('#pageName b').count(),0);
    await r.locator('#receive').click();
    const z=await r.evaluate(()=>{
      const save=plan.saves[0],gk=stage.actors[save.k];
      return gk.hip.getWorldPosition(V()).z-plan.sample(save.time).body[save.k].z
    });
    assert.ok(z>0,'Reach towards ball on both sides')
  }
  await r.locator('[data-page="0"]').click();
  assert.equal(await r.evaluate(()=>plan.rows.length),22);
  await r.locator('#exit').click();
  await f.locator('#psBoardReplay').waitFor({state:'detached'});
  const after=await snapshot();
  if(before!==after){
    let i=0;while(before[i]===after[i])i++;
    throw Error('Board changed at '+i+' '+before.slice(i-40,i+65)+' / '+after.slice(i-40,i+65))
  }
  await f.evaluate(()=>{state.ball=null;for(const f of anim.frames)f.snap.ball=null;anim.frames[1].snap.players.pop()});
  const second=await open();
  await second.locator('[data-index="1"]').click();
  assert.equal(await second.evaluate(()=>plan.sample(now).hasBall),false);
  assert.equal(await second.evaluate(()=>plan.sample(now).present.filter(Boolean).length),21);
  await f.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'ps_active_ws'})));
  await f.locator('#psBoardReplay').waitFor({state:'detached'});
  assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,125)),[]);
  await context.close();
  SIZES.phone.engine=engine;
  const phone=await openApp(fx,'phone',{browsers,phoneStart:true,tilt3d:true});
  const mobile=phone.page,board=await (await mobile.locator('#fBoard').elementHandle()).contentFrame();
  await board.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone);
  await mobile.locator('#coachHome [data-kind=board]').first().tap();
  const tools=mobile.locator('#studioFab');
  await tools.waitFor();
  await board.waitForFunction(()=>window._boardPrivateLoaded&&window.PSHand?.gridContext()&&window.__getBoardOrient()==='v');
  await board.evaluate(()=>{
    applyFormationTo('blue','433');applyFormationTo('red','442');
    anim.frames=[state.players[1],state.players[0]].map(p=>({
      snap:{...captureSnap(),ball:{x:p.x+3,y:p.y}},dur:1.4
    }));
    state.ball={...anim.frames[0].snap.ball};animActive=0;
    document.querySelector('#animBar').classList.add('on');renderTokens()
  });
  await board.waitForFunction(()=>document.querySelector('#animBar .anim-frame, #animBar .anim-thumb, #animBar.on')&&state.players.length===22);
  await mobile.waitForTimeout(700);
  await board.locator('#motionBroadcast').tap();
  const screen=await (await board.locator('#psBoardReplay iframe').elementHandle()).contentFrame();
  await screen.waitForFunction(()=>typeof plan!=='undefined'&&!!plan,null,{timeout:15000});
  await tools.waitFor({state:'hidden'});
  assert.ok(await screen.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await mobile.screenshot({path:SHOTS+'/phone-replay-'+engine+'.png'});
  await screen.locator('#receive').tap();
  await screen.locator('#exit').tap();
  await tools.waitFor();
  await phone.context.close();
  console.log(engine,'desktop and phone board replay passed')
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
