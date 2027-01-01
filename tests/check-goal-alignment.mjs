import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,SHOTS} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:1704,height:908},deviceScaleFactor:1};
try{
  const {page,context,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true,tilt3d:true});
  page.setDefaultTimeout(12000);
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.locator('#psWorkTabs .workDoc').waitFor();
  const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
  await f.evaluate(()=>{
    applyFormationTo('blue','433');applyFormationTo('red','442');
    state.ball={x:181,y:305};
    setTokShape('person');
    renderTokens();window.__setTilt(true,{quiet:true});window.__setTilt3dOpt('cam','mid');
  });
  await f.locator('#psFieldPeople[data-count="22"]').waitFor();
  await f.locator('#motionCamera').selectOption('wide');
  const zoom=f.locator('#motionControls .fieldZoom button');
  const samples=[];
  const measure=async(label,scale)=>{
    await f.waitForFunction(s=>{
      const stage=document.getElementById('boardStage');
      return stage.classList.contains('field-zoomed')===(s!==1)&&Math.abs(+(stage.style.getPropertyValue('--field-zoom')||1)-s)<.001;
    },scale);
    const read=await f.evaluate(async()=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      window.tiltGoalsSync();
      const {goals,flags}=window.__tiltGoalsGeo();
      const posts=[...document.querySelectorAll('#tiltGoals .goal-front')];
      const poles=[...document.querySelectorAll('#tiltGoals .corner-pole')];
      // Compare actual browser projections at the ground plane, including
      // perspective and SVG letterboxing, rather than comparing source values.
      function offset(node,side,[x,y]){
        const marker=document.createElement('span');
        const cs=getComputedStyle(node);
        const left=side==='center'?'50%':side==='left'?'-'+cs.borderLeftWidth:'calc(100% + '+cs.borderRightWidth+')';
        marker.style.cssText='position:absolute;left:'+left+';bottom:0;width:0;height:0';
        const probe=document.createElementNS('http://www.w3.org/2000/svg','rect');
        for(const [k,v] of Object.entries({x:x-.01,y:y-.01,width:.02,height:.02,fill:'none'}))probe.setAttribute(k,v);
        node.append(marker);svg.append(probe);
        const p=marker.getBoundingClientRect(),q=probe.getBoundingClientRect();
        marker.remove();probe.remove();
        return Math.hypot(p.x-(q.left+q.right)/2,p.y-(q.top+q.bottom)/2)
      }
      const distances=goals.flatMap(({a,b},i)=>[offset(posts[i],'left',a),offset(posts[i],'right',b)]);
      const corners=flags.map(({c},i)=>offset(poles[i],'center',c));
      return {posts:distances.length,goal:Math.max(...distances),corner:Math.max(0,...corners),
        ground:Math.abs(document.querySelector('#tiltSurface').getBoundingClientRect().width-svg.getBoundingClientRect().width)}
    });
    samples.push({label,...read});
    console.log(engine,label,read.posts,...[read.goal,read.corner,read.ground].map(x=>x.toFixed(3)));
  };
  await page.waitForFunction(()=>!document.body.classList.contains('ps-booting'));
  await zoom.nth(1).click();
  await measure('initial',1);
  await f.locator('#board').dispatchEvent('wheel',{deltaY:-Math.log(1.08)/.0024,cancelable:true});
  await measure('wheel',1.08);
  await page.screenshot({path:SHOTS+'/goal-'+engine+'.png'});
  await zoom.nth(1).click();await measure('reset',1);
  await zoom.first().click();await measure('smaller',.8);
  await zoom.nth(1).click();await zoom.last().click();await measure('larger',1.25);
  await page.setViewportSize({width:1194,height:854});
  await measure('resize',1.25);
  await f.evaluate(()=>window.__setBoardOrient('v'));
  await measure('portrait',1.25);
  await zoom.nth(1).click();await measure('portrait reset',1);
  for(const r of samples){
    assert.equal(r.posts,4,r.label);
    assert.ok(r.goal<1&&r.corner<1&&r.ground<1,JSON.stringify(r));
  }
  assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,125)),[]);
  await context.close()
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
