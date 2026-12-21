import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startFixture,openApp,WT,A,COACH,SIZES} from '../fixtures/team-app.mjs';

// Use a real download from the owner. A staff member later fills selected empty
// cells on the same team, with both clients looking at the newer roster.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',browsers={};
SIZES.noteImport={...SIZES.desktop,engine};
const fx=await startFixture({secondCoach:true,members:[
  {user_id:A,name:'가상 팀장',email:'a@example.invalid',role:'owner'},
  {user_id:COACH,name:'가상 코치',email:'coach@example.invalid',role:'member'}
]});
const row=k=>fx.db.get(WT+'|'+k),doc=k=>JSON.parse(row(k).v);
const roster=doc('scout_tool_v1'),[one,two,three,four]=roster.players;
const notes1={strengths:'원래 장점',develop:'첫 터치\n시야 확보',dob:'2004. 3. 2.',height:'178',weight:'70'};
const notes2={strengths:'왼발 패스',develop:'선택하지 않는 글',dob:'2003-05-15',height:'181',weight:'75'};
const recent1={height:'180'},recent2={dob:'2003-05-16',weight:'77'};
const protectedNote='다른 코치가 저장한 글';
function seed(){
  row('scout_tool_v1').v=JSON.stringify(roster);
  for(const p of roster.players)row('sq:'+p.id).v=JSON.stringify(p);
}
function snapshot(){
  return [...fx.db.values()].filter(r=>r.workspace_id===WT&&r.k.startsWith('sq:'))
    .map(r=>JSON.parse(r.v)).sort((a,b)=>a.id.localeCompare(b.id));
}
async function exportTeam(){
  const {page,context}=await openApp(fx,'noteImport',{browsers});
  const [file]=await Promise.all([
    page.waitForEvent('download',{predicate:async d=>(await readFile(await d.path(),'utf8')).startsWith('{')}),
    page.evaluate(()=>PSTeamFiles.exportAll())
  ]);
  const buffer=await readFile(await file.path()),pkg=JSON.parse(buffer.toString());
  assert.equal(pkg.type,'process-studio-team-export');
  assert.equal(pkg.workspace.id,WT);
  const exported=JSON.parse(pkg.keys.scout_tool_v1).players;
  for(const [p,fields] of [[one,notes1],[two,notes2]]){
    const profile=exported.find(row=>row.id===p.id).profile;
    for(const [field,value] of Object.entries(fields))assert.equal(profile[field],value);
  }
  await context.close();
  return {name:'team.json',mimeType:'application/json',buffer};
}
async function view(secondCoach){
  const client=await openApp(fx,'noteImport',{browsers,secondCoach});
  const {page}=client;
  await page.locator('[data-team-hub="1"]:visible').click();
  await page.locator('[data-team-key="players"][data-tn-grp="squad"]:visible').click();
  const frame=client.frame=await (await page.waitForSelector('#fScout')).contentFrame();
  await frame.waitForFunction(()=>!scoutBootPending&&player('vp01')&&player('vp02'));
  await page.waitForFunction(()=>PSSync.state().kind==='ok'&&!PSSync.pending().count);
  assert.equal(await page.evaluate(()=>PSPerms.canEdit('team')),true);
  assert.equal(await page.evaluate(()=>PSSync.session().uid),secondCoach?COACH:A);
  await frame.evaluate(()=>openPlayer('vp01'));
  assert.equal(await frame.locator('#plStrengths').inputValue(),protectedNote);
  assert.equal(await frame.locator('#plDevelop').inputValue(),'');
  if(secondCoach)await frame.evaluate(()=>closePlayer());
  return client;
}
async function state(page,expected){
  await page.waitForFunction(want=>[want,'error','pending','empty'].includes(document.getElementById('psNoteState')?.dataset.state),expected);
  const status=page.locator('#psNoteState');
  assert.equal(await status.getAttribute('data-state'),expected,await status.innerText());
}
async function preview(page,file){
  if(!await page.locator('#gearPop.on').isVisible())await page.locator('#gearBtn').click();
  await page.locator('#gearPop [data-gp-go="data"]').click();
  if(!await page.locator('#gearPop.gp-adv-open').count())await page.locator('#gearPop .gp-grp-adv').click();
  await page.locator('#bkNotes').click();
  await page.locator('#psNoteImport').waitFor();
  await page.locator('#psNoteFile').setInputFiles(file);
  await state(page,'ready');
  const choices=page.locator('#psNoteImport input[type=checkbox][data-player]:enabled');
  assert.deepEqual(await choices.evaluateAll(all=>all.map(c=>c.dataset.player+'.'+c.dataset.field).sort()),
    ['vp01.develop','vp01.dob','vp01.weight','vp02.develop','vp02.height','vp02.strengths','vp04.weight'],
    '기존 값과 이름이 바뀐 선수는 선택할 수 없다');
  assert.equal(await page.locator('#psNoteImport input[type=checkbox]:checked').count(),0);
  assert.equal(await page.locator('#psNoteApply').isDisabled(),true);
  await page.locator('#psNoteSelectAll').click();
  assert.equal(await page.locator('#psNoteImport input[data-player]:checked').count(),7);
}
async function sync({page}){
  await page.waitForFunction(()=>PSSync.state().kind!=='busy');
  await page.evaluate(()=>PSSync.syncNow('synthetic-player-note-import'));
}
try{
  const perms=doc('cs_perms_v1');
  perms.members[COACH]={role:'staff',scopes:['board','schedule','team','scout','gamemodel','terms']};
  row('cs_perms_v1').v=JSON.stringify(perms);
  one.profile={...notes1};two.profile={...notes2};
  three.profile={strengths:'이름이 바뀐 선수의 예전 글',dob:'2001-04-05',height:'177',weight:'71'};
  four.profile={weight:'69'};
  seed();
  const file=await exportTeam();

  one.profile={strengths:protectedNote,develop:'',career:'최근 이력',dob:'',...recent1};one.num='81';
  two.profile={...recent2};two.status='injury';two.memo='최근 메모';
  three.name='변경된 이름';three.profile={};four.profile={};
  seed();
  const owner=await view(false),coach=await view(true),{page}=coach;
  const before=snapshot();
  await preview(page,file);
  await page.locator('#psNoteClose').click();
  await page.locator('#psNoteImport').waitFor({state:'hidden'});
  await sync(coach);
  assert.deepEqual(snapshot(),before,'미리보기와 취소는 선수 정보를 바꾸지 않는다');

  await preview(page,file);
  await page.locator('#psNoteImport input[data-player="vp02"][data-field="develop"]').uncheck();
  await page.locator('#psNoteImport input[data-player="vp04"][data-field="weight"]').uncheck();
  await page.locator('#psNoteApply').click();
  await state(page,'saved');
  await page.locator('#psNoteClose').click();
  const expected=structuredClone(before);
  Object.assign(expected.find(p=>p.id===one.id).profile,{develop:notes1.develop,dob:notes1.dob,weight:notes1.weight});
  Object.assign(expected.find(p=>p.id===two.id).profile,{strengths:notes2.strengths,height:notes2.height});
  assert.deepEqual(snapshot(),expected,'선택한 다섯 칸 외에는 기존 값과 선택하지 않은 빈칸 모두 그대로다');
  for(const client of [coach,owner]){
    await sync(client);
    const {frame}=client;
    await frame.waitForFunction(([a,b])=>player('vp01').profile.develop===a&&player('vp02').profile.strengths===b,[notes1.develop,notes2.strengths]);
    if(client===coach)await frame.evaluate(()=>openPlayer('vp01'));
    assert.equal(await frame.locator('#plStrengths').inputValue(),protectedNote);
    assert.equal(await frame.locator('#plDevelop').inputValue(),notes1.develop);
    assert.equal(await frame.locator('#plDob').inputValue(),notes1.dob);
    assert.equal(await frame.locator('#plHt').inputValue(),recent1.height);
    assert.equal(await frame.locator('#plWt').inputValue(),notes1.weight);
    await frame.evaluate(()=>openPlayer('vp02'));
    assert.equal(await frame.locator('#plStrengths').inputValue(),notes2.strengths);
    assert.equal(await frame.locator('#plDevelop').inputValue(),'');
    assert.equal(await frame.locator('#plDob').inputValue(),recent2.dob);
    assert.equal(await frame.locator('#plHt').inputValue(),notes2.height);
    assert.equal(await frame.locator('#plWt').inputValue(),recent2.weight);
    assert.deepEqual(client.logs.filter(x=>x.type==='pageerror'&&!/ResizeObserver loop/.test(x.text)),[]);
  }
  assert.deepEqual(snapshot(),expected,'두 코치가 다시 동기화해도 선택한 글과 선수 정보가 유지된다');
  console.log(JSON.stringify({test:'player-note-import',engine,ok:true,clients:2,selected:5}));
}finally{
  for(const browser of Object.values(browsers))await browser.close();
  await fx.close();
}
