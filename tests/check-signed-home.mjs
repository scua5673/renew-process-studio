// Full Studio shell, synthetic account and loopback data only.
import assert from 'node:assert/strict';
import {startFixture,openApp,A,WT,SHOTS} from './fixtures/team-app.mjs';
import {seoulWeek} from './fixtures/seoul-week.mjs';
const browsers={};
async function run(role,size){
 const player=role==='player',fx=await startFixture(player?{teamRole:'member'}:{});
 const put=(k,doc)=>fx.db.set(WT+'|'+k,{workspace_id:WT,k,v:JSON.stringify(doc),cupd:1000,updated_by:A});
 try{
   if(player){
     put('cs_perms_v1',{members:{[A]:{role:'player',playerId:'vp01'}},defaultRole:'player'});
     put('cs_idp_v1_'+A,{v:1,profile:{},log:{},vision:{statement:'주변 확인',behaviors:[{id:'scan',text:'공 받기 전에 어깨 너머 확인하기'}],focusId:'scan',revision:'a'}});
   }
   const schedule=JSON.parse(fx.db.get(WT+'|process_coach_v1').v);
   const day=schedule.weeks[0][seoulWeek().dayIndex];
   day.rest=false;day.trainings=[{slot:'S2',time:'17:00',place:'1구장',aims:'전진 패스',sessionPlan:{title:'팀 훈련',status:{vp04:'injury',vp10:'rehab',vp15:'rest'}},blocks:[],grp:[]}];
   day.board={sched:'훈련',trains:['워밍업','4v4+3','6v6 게임'],trainSlot:['S2','S2','S2'],trainData:[{minutes:15},{minutes:25},{minutes:40}]};
   put('process_coach_v1',schedule);
   const {page}=await openApp(fx,size,{browsers,homeStart:true,phoneStart:true,csp:true});
   const home=page.locator('#signedHome');
   const action=k=>home.locator('[data-action="'+k+'"]').click();
   await home.getByText(/17:00/).waitFor();
   await page.locator('#signedMenu button').first().waitFor();
   assert.equal(await home.evaluate(h=>h.scrollWidth<=h.clientWidth+1),true);
   await page.screenshot({path:SHOTS+'/signed-'+role+'-'+size+'.png'});
   if(player){
     assert.equal(await home.locator('.tokens,.create-tools').count(),0);
     await action('record');await action('try1');
     await home.getByText('기록한 1일 중 1일 시도').waitFor();
     await page.reload({waitUntil:'domcontentloaded'});
     await home.getByText('기록한 1일 중 1일 시도').waitFor();
     await page.locator('#signedMenu [data-action=team]').click();
     await page.locator('#fProcess:visible').waitFor();
   }else{
     assert.equal(await home.locator('.tokens span').count(),18);
     assert.equal(await home.locator('.tokens .out').count(),3);
     const tools=home.locator('.create-tools button');
     assert.deepEqual(await tools.locator('span').allTextContents(),['작전판','훈련디자인']);
     assert.ok((await tools.first().boundingBox()).y<(await home.locator('h1').boundingBox()).y);
     for(const key of ['board','design']){
       await action(key);
       if(size==='desktop'){
         await page.getByRole('button',{name:key==='board'?'새 보드 만들기':'새 훈련 만들기',exact:true}).waitFor();
       }else if(key==='board')await page.frameLocator('#fBoard').locator('#psPhoneBoard').waitFor();
       else await page.locator('#ps-drill-week:visible').waitFor();
       console.log('opened',size,key);
       await page.reload({waitUntil:'domcontentloaded'});
       await home.getByText(/17:00/).waitFor();
     }
     await action('plan');
     await page.frameLocator('#fProcess').locator('#wfNote').waitFor({state:'attached'});
   }
   assert.equal(await home.count(),0);
   console.log(role,size,'OK');
   await page.context().close();
 }finally{await fx.close()}
}
try{for(const role of ['coach','player'])for(const size of ['desktop','phone'])await run(role,size)}
finally{for(const b of Object.values(browsers))await b.close()}
