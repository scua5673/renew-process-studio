// Independent browser contexts, one synthetic team. No external services.
import assert from 'node:assert/strict';
import {startFixture,openApp,A,COACH,WT,SIZES} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium', browsers={};
SIZES.teamEmblem={...SIZES.desktop,engine};
const fx=await startFixture({secondCoach:true,members:[
  {user_id:A,name:'가상 팀장',email:'a@example.invalid',role:'owner'},
  {user_id:COACH,name:'가상 코치',email:'coach@example.invalid',role:'member'}
]});
const row=k=>fx.db.get(WT+'|'+k);
const roster=()=>JSON.parse(row('scout_tool_v1').v);
const original='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const playerRows=()=>[...fx.db.values()].filter(r=>r.workspace_id===WT&&r.k.startsWith('sq:')).map(r=>JSON.parse(r.v));
let step='boot';
async function client(secondCoach){
  const local=secondCoach?'private-coach':'private-owner';
  const c=await openApp(fx,'teamEmblem',{secondCoach,browsers,tilt3d:false,
    init:{fn:value=>{if(top===window&&location.protocol==='http:')localStorage.setItem('cs_emblem',value);},arg:local}});
  const {page}=c;
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const board=await (await page.waitForSelector('#fBoard')).contentFrame();
  await board.waitForFunction(()=>window.__boardRestoreDone&&typeof window.__psToggleBoardSettings==='function'&&window.PSTeamLibrary);
  assert.equal(await page.evaluate(()=>PSSync.session().uid),secondCoach?COACH:A);
  assert.equal(await page.evaluate(()=>PSPerms.canEdit('team')),true);
  return {...c,board,local};
}
async function sync({page}){
  await page.waitForFunction(()=>PSSync.state().kind!=='busy');
  await page.evaluate(()=>PSSync.syncNow('synthetic-team-emblem'));
  await page.waitForFunction(()=>PSSync.state().kind==='ok'&&!PSSync.pending().count);
}
async function displayed({page,board,local},want){
  await page.waitForFunction(target=>{
    const img=document.querySelector('#teamNavName .tn-emblem');
    return img && (target ? img.getAttribute('src')===target : img.classList.contains('tn-emblem-add'));
  },want);
  await board.waitForFunction(target=>{
    const image=document.querySelector('#ps-emblem image'), thumb=document.getElementById('emblemThumb');
    return thumb && (target ? image?.getAttribute('href')===target && thumb.getAttribute('src')===target :
      !image && thumb.hidden && !thumb.hasAttribute('src'));
  },want);
  assert.equal(await page.evaluate(()=>localStorage.getItem('cs_emblem')),local);
}

try{
  const permissions=JSON.parse(row('cs_perms_v1').v);
  permissions.members[COACH]={role:'staff',scopes:['board','schedule','team','scout','gamemodel','terms']};
  row('cs_perms_v1').v=JSON.stringify(permissions);
  const r=roster();
  Object.assign(r.meta,{emblem:original,color:'#155566',headline:'공유 테스트'});
  row('scout_tool_v1').v=JSON.stringify(r);
  const owner=await client(false), staff=await client(true);
  const baseline=playerRows();
  step='initial shared header and pitch';
  for(const c of [owner,staff])await displayed(c,original);

  step='private team registration';
  const logo=await owner.board.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=8;
    const g=canvas.getContext('2d');g.fillStyle='#cf2824';g.fillRect(1,1,6,6);
    const emblem=canvas.toDataURL();
    await psSaveSharedAsync(PSTeamLibrary.key,JSON.stringify([{id:'saved',name:'저장한 구단',emblem,kit:{main:'#500b21',pattern:'v',gkMain:'#e5b020'},players:[{id:'personal-player',name:'보관함 선수'}]}]));
    await openAnalysisTeamLibrary();
    return emblem;
  });
  await owner.board.click('#alManage');
  const library=await (await owner.page.waitForSelector('#fAnalysis[src]',{state:'attached'})).contentFrame();
  await library.locator('#teamList button.team',{hasText:'저장한 구단'}).click();
  await library.fill('#teamName','아직 저장 전');
  await library.click('#shareEmblem');
  assert.match(await library.locator('#shareEmblemStatus').innerText(),/저장/);
  assert.equal(roster().meta.emblem,original);
  await library.evaluate(()=>{window.confirm=()=>true;});
  await library.click('#cancelEdit');
  await library.locator('#teamList button.team',{hasText:'저장한 구단'}).click();
  await library.evaluate(()=>{window.confirm=()=>false;});
  await library.click('#shareEmblem');
  assert.equal(await owner.page.evaluate(()=>JSON.parse(localStorage.getItem('scout_tool_v1')).meta.emblem),original);

  step='explicitly apply only the saved emblem';
  await library.evaluate(()=>{window.confirm=message=>message.includes('저장한 구단')&&message.includes('가상 테스트 FC');});
  await library.click('#shareEmblem');
  await library.waitForFunction(()=>!!document.querySelector('#shareEmblemStatus').textContent);
  assert.match(await library.locator('#shareEmblemStatus').innerText(),/팀 엠블럼을 저장했습니다/);
  await sync(owner);
  assert.ok(roster().meta.emblem===logo||roster().meta.emblemRef);
  assert.equal(row('scout_tool_v1').v.includes('personal-player'),false);
  step='staff receives update without refreshing either window';
  await sync(staff);
  for(const c of [owner,staff])await displayed(c,logo);

  step='share only the kit from the saved team';
  await library.evaluate(()=>{window.confirm=message=>message.includes('GK');});
  await library.click('#shareKit');
  await library.waitForFunction(()=>!!document.querySelector('#shareKitStatus').textContent);
  assert.match(await library.locator('#shareKitStatus').innerText(),/공유했습니다/);
  assert.equal(roster().meta.kit.uniformV1.field.pat,'v');
  assert.equal(roster().meta.kit.gk,'#e5b020');
  assert.equal(row('scout_tool_v1').v.includes('personal-player'),false);
  await sync(staff);
  for(const c of [owner,staff])await displayed(c,logo);
  step='staff edits shared emblem from pitch settings';
  await staff.board.evaluate(()=>window.__psToggleBoardSettings('open'));
  await staff.board.waitForFunction(()=>!!document.getElementById('cmd-board-settings-pop')?.__psSelectTab);
  await staff.board.evaluate(()=>document.getElementById('cmd-board-settings-pop').__psSelectTab('pitch'));
  await staff.board.locator('#pitchExtra .pe-btn',{hasText:'팀 설정'}).click();
  const scout=await (await staff.page.waitForSelector('#fScout')).contentFrame();
  await scout.click('#teamEmblemPop #tepClear');
  await scout.waitForFunction(()=>!JSON.parse(localStorage.getItem('scout_tool_v1')).meta.emblem);
  await sync(staff);
  await sync(owner);
  for(const c of [owner,staff]){
    await displayed(c,'');
    assert.deepEqual(c.logs.filter(x=>x.type==='pageerror'&&!/ResizeObserver loop/.test(x.text)),[]);
  }
  assert.equal(roster().meta.emblem,undefined);
  assert.equal(roster().meta.emblemRef,undefined);
  assert.equal(roster().meta.kit.main,'#500b21');
  assert.equal(roster().meta.color,'#155566');
  assert.equal(roster().meta.headline,'공유 테스트');
  assert.deepEqual(playerRows(),baseline);
  console.log(JSON.stringify({test:'team-emblem',engine,ok:true,clients:2}));
}catch(e){
  console.error('team-emblem:',step);
  throw e;
}finally{
  for(const browser of Object.values(browsers))await browser.close();
  await fx.close();
}
