import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,WT} from './fixtures/team-app.mjs';
const fx=await startFixture(),browsers={};
let p;
try{
 const app=await openApp(fx,'desktop',{browsers});
 p=app.page;p.setDefaultTimeout(6800);
 const shot=async name=>{await p.waitForTimeout(240);await p.screenshot({path:SHOTS+'/'+name+'.png'})};
 const nav=p.locator('#appSeg'),scout=p.frameLocator('#fScout'),cal=p.frameLocator('#fProcess'),idp=p.frameLocator('#fIdp');
 p.on('pageerror',e=>console.log(e.message));
 await p.waitForFunction(()=>document.getElementById('fBoard')?.contentWindow?.__boardRestoreDone);
 const f=p.frames().find(a=>a.url().includes('/board.html'));
 await f.evaluate(async()=>{
   const snap=captureSnap();
   snap.players=[{team:'red',num:1,id:10,x:240,y:260},{team:'blue',num:2,id:11,x:334,y:185}];
   const make=(id,name,shared=false)=>({name,type:'train',libId:id,createdBy:'11111111-1111-4111-8111-111111111111',createdByEmail:'a@example.invalid',
     createdByName:'가상 코치',thumb:window.__snapToThumb(snap),savedAt:Date.now(),minutes:5,sets:2,snap,...(shared?{_teamSource:'team'}:{})});
   const rows=[make('fake-mine','개인 패스'),make('fake-team','팀 패스',true)];
   await boardStore.set(LIB_KEY,rows);
   return await libGet();
 });
 await nav.locator('.pc-link').first().click();
 await p.locator('.pc-recent button').first().waitFor();await shot('home');
 assert.equal(await p.locator('body').getAttribute('data-ps-app'),'home');
 assert.equal(await p.locator('dialog.pc-home,.pc-home [aria-modal],.pc-home header button').count(),0);
 assert.ok(await p.locator('.frames > main.pc-home').isVisible());
 assert.ok(await p.locator('#appSeg [data-app=home][aria-current=page]').isVisible());
 assert.equal(await p.locator('.frames > iframe:visible').count(),0);
 assert.equal(await p.locator('.pc-recent button').count(),2);
 await p.locator('.pc-choices button').first().click();
 await p.locator('#fBoard').waitFor();
 assert.ok(await p.locator('.pc-home').isHidden());
 await nav.locator('[data-app=home]').click();
 await p.locator('.pc-recent button').first().waitFor();
 await nav.locator('[data-team-hub]').click();
 await scout.locator('.pc-head').waitFor();
 assert.ok(await p.locator('.pc-home').isHidden());await shot('today');
 await scout.locator('.pc-head > button').click();
 await scout.locator('.pc-dialog select').first().selectOption('2');
 await shot('layout');
 await scout.locator('.pc-dialog footer button').last().click();
 await scout.locator('.pc-dialog').waitFor({state:'detached'});
 const box=await scout.locator('#ckHome').evaluate(el=>['.psrt','.sess'].map(s=>el.querySelector(s).getBoundingClientRect().top));
 assert.equal(box[0],box[1]);
 const active=await scout.locator('.sess').innerText();
 if(!active.includes('경기')&&active.includes('팀 훈련')){
 await scout.locator('.pc-actions button').first().click();
 await cal.locator('#psSessionRoster').waitFor();
 await cal.locator('.wf-x').click();
 console.log('today to session');
 }
 console.log('home, layout');
 await nav.locator('[data-app=idp]').click();
 await idp.getByRole('button',{name:'선수',exact:true}).first().click();
 await idp.locator('[data-sqe-p]:visible').first().click();
 await idp.locator('.pc-profile').waitFor();await shot('idp');
 assert.equal(await idp.locator('.pc-profile section').count(),4);
 await nav.locator('[data-app=community]').click();await p.waitForTimeout(800);await shot('community');
 await p.evaluate(()=>window.__psShowApp('process'));
 await cal.locator('.ps-plan-link:visible').first().click();
 const planner=p.locator('#ps-drill-week');
 await planner.locator('[data-day="1"]').click();
 const shelf=async(scope,name)=>{
   await planner.locator('[data-scope='+scope+']').click();
   await planner.locator('.pw-card').filter({hasText:name}).waitFor();
   assert.equal(await planner.locator('.pw-card').count(),1);
 };
 await shelf('team','팀 패스');await shelf('personal','개인 패스');
 const lib=await f.evaluate(()=>libGet());
 assert.equal(lib.length,2);
 await planner.locator('.pw-card').dragTo(planner.locator('.pw-group[data-p="1"] .pw-drop'));
 const board=p.frameLocator('#fBoard');
 await board.locator('#lk-panel').waitFor();
 const added=await f.evaluate(()=>{addPlayers('red',1);return state.players.at(-1).id});
 const addedToken=board.locator('#tokenLayer .token[data-id="'+added+'"]');
 await addedToken.waitFor();
 await board.locator('#lk-panel [data-person="3"]').dragTo(addedToken);
 await board.locator('#lk-panel [data-clear="2"]').waitFor();
 await board.locator('#lk-panel [data-cmd=fill]').click();
 await board.locator('#editorDone').click();
 await planner.waitFor();
 await p.waitForFunction(()=>window.PSSync?.pending().count===0);
 assert.deepEqual(await f.evaluate(()=>libGet()),lib);
 const entry=()=>JSON.parse(fx.db.get(WT+'|process_coach_v1').v).weeks[0][1].board.trainData?.find(row=>row?.fromLib==='fake-mine');
 for(let i=0;i<60&&!entry()?.trainingPlan?.lineup;i++)await p.waitForTimeout(200);
 assert.equal(entry().trainingPlan.lineup.codes.length,3);
 assert.equal(entry().trainingPlan.lineup.sets[0][2],3);
 assert.equal(entry().sets,2);
 assert.deepEqual(await f.evaluate(()=>libGet()),lib);
 assert.equal(app.logs.filter(l=>l.type==='pageerror').length,0);
 console.log('profile and separate team/personal vault copies, originals intact');
}catch(e){
 console.log(e.stack?.slice(0,710));process.exitCode=1;
 if(p){await p.screenshot({path:SHOTS+'/coach-error.png'}).catch(()=>{});console.log(await p.evaluate(()=>[document.body.dataset.psApp,document.querySelector('#pw-toast')?.innerText]));}
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
