import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
try{
 for(const mode of ['train','board']){
  const training=mode==='train';
  const {page,logs,context}=await openApp(fx,'desktop',{browsers,oneWindow:true});
  page.setDefaultTimeout(12000);
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.locator('#psWorkTabs .workDoc').waitFor();
  await page.setViewportSize({width:1512,height:856});
  if(training){
    await page.locator('#appSeg [data-app=home]').click();
    await page.locator('#coachHome [data-kind=train]').click();
  }
  const f=await (await page.locator(training?'iframe[data-work-slot]:visible':'#fBoard').elementHandle()).contentFrame();
  if(training){
    await f.locator('#epNameTop').fill('네 팀 훈련');
    await f.locator('#lk-tabs [data-tab=tools]').click();
  }
  const viewportPanel=f.locator(training?'#editorPanel':'#boardTools');
  const panel=viewportPanel.locator('#lk-tools');
  const rows=panel.locator('.lk-team-row');
  const teams=['blue','red','yellow','green'];
  const pick=(team,role)=>panel.locator('[data-team="'+team+'"][data-pick="'+role+'"]');
  await rows.nth(3).waitFor();
  assert.equal(await panel.locator('select').count(),0);
  assert.deepEqual(await rows.locator('strong').allTextContents(),['팀 1','팀 2','팀 3','팀 4']);
  assert.equal(await rows.locator('button').count(),20);
  const shot=name=>page.screenshot({path:SHOTS+'/'+engine+'-'+mode+'-'+name+'.png'});
  await shot('rows');
  const players=()=>f.evaluate(()=>state.players.map(p=>[p.team,p.coach?'C':p.pos||String(p.num)]));
  const field=f.locator('#boardStage > svg.board');
  const box=await field.boundingBox();
  async function add(team,role,x,y,drag=false){
    const button=pick(team,role);
    const before=await players();
    const target={x:box.x+box.width*x,y:box.y+box.height*y};
    if(drag){
      await button.scrollIntoViewIfNeeded();
      const a=await button.boundingBox();
      await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
      await page.mouse.down();await page.mouse.move(target.x,target.y,{steps:12});await page.mouse.up();
    }else{
      await button.click();await page.mouse.click(target.x,target.y);
    }
    const after=await players();
    assert.equal(after.length,before.length+1,team+' '+role);
    assert.equal(after.at(-1)[0],team);
    assert.equal(await rows.locator('button[aria-pressed=true]').count(),1);
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    return after.at(-1)[1];
  }
  for(const [i,t] of teams.entries()){
    assert.equal(await add(t,'player',.25+i*.16,.34,i%2===1),'2');
    assert.equal(await pick(t,'player').locator('b').textContent(),'3');
  }
  await shot('placed');
  assert.equal(await add('blue','GK',.23,.65,true),'GK');
  assert.equal(await add('red','N',.4,.65),'N');
  assert.equal(await add('yellow','T',.56,.65,true),'T');
  assert.equal(await add('green','C',.72,.65),'C');
  assert.equal(await add('red','player',.45,.49),'3');
  const snapshot=await players();
  await panel.locator('[data-dock=undoBtn]').click();
  assert.equal((await players()).length,snapshot.length-1);
  await panel.locator('[data-dock=redoBtn]').click();
  assert.deepEqual(await players(),snapshot);
  for(const [width,height] of [[1280,720],[1024,768]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(250);
    if(!training&&!await viewportPanel.isVisible())await f.locator('#boardToolsToggle').click();
    await viewportPanel.waitFor();
    await viewportPanel.evaluate(p=>p.scrollTop=0);
    await shot('rows-'+width);
    const last=await rows.nth(3).boundingBox();
    const viewport=await viewportPanel.boundingBox();
    assert.ok(last.y+last.height<=viewport.y+viewport.height,'four rows fit at '+width);
    const bounds=await rows.evaluateAll(rs=>rs.map(r=>[r.offsetTop,r.scrollWidth-r.clientWidth,...new Set([...r.querySelectorAll('button')].map(b=>b.offsetTop))]));
    assert.equal(new Set(bounds.map(b=>b[0])).size,4);
    assert.ok(bounds.every(b=>b[1]<=1&&b.length===3),JSON.stringify(bounds));
  }
  if(training){
    await f.locator('#lk-tabs [data-tab=details]').click();
    await f.locator('#editorDone').click();
    await f.waitForFunction(async()=>(await libGet()).some(d=>d.name==='네 팀 훈련'));
    await f.evaluate(async()=>openLibDrawEditor((await libGet()).find(d=>d.name==='네 팀 훈련').libId,false));
    await f.locator('#editorModal.on').waitFor();
    assert.deepEqual(await players(),snapshot);
  }else{
    // Saving the personal board is explicit. boardSaveLive only schedules a device draft.
    assert.equal(await f.evaluate(()=>__boardSaveExplicit({quiet:true,noLink:true})),true);
    await page.reload();
    const restored=await (await page.locator('#fBoard').elementHandle()).contentFrame();
    await restored.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(window._boardPrivateOwner));
    assert.deepEqual(await restored.evaluate(()=>state.players.map(p=>[p.team,p.coach?'C':p.pos||String(p.num)])),snapshot);
  }
  assert.deepEqual(logs.filter(x=>x.type==='pageerror').map(x=>x.text?.slice(0,125)),[]);
  console.log(engine,mode,'4 team rows, 20 tokens, click/drag, numbering, undo/redo, save/reopen passed');
  await context.close();
 }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
